import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { GoogleGenAI, LiveServerMessage, Modality } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const API_KEY = process.env.GEMINI_API_KEY || '';

// Standard client for text translation & structured call summaries
const ai = new GoogleGenAI({
  apiKey: API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

// Dedicated v1beta client for Live API (BidiGenerateContent)
const liveAi = new GoogleGenAI({
  apiKey: API_KEY,
  apiVersion: 'v1beta',
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

interface PeerRecord {
  peerId: string;
  uid?: string;
  name: string;
  language: string;
  muted: boolean;
  videoEnabled: boolean;
  joinedAt: number;
  ws: WebSocket;
}

interface TranscriptRecord {
  id: string;
  speakerId: string;
  speakerName: string;
  sourceLang: string;
  targetLang: string;
  originalText: string;
  translatedText: string;
  timestamp: number;
  isFinal: boolean;
}

interface ChatRecord {
  id: string;
  senderId: string;
  senderName: string;
  sourceLang: string;
  text: string;
  translations: Record<string, string>;
  timestamp: number;
}

interface RoomRecord {
  id: string;
  mode: 'video' | 'audio';
  peers: Map<string, PeerRecord>;
  messages: ChatRecord[];
  transcripts: TranscriptRecord[];
  createdAt: number;
}

const rooms = new Map<string, RoomRecord>();

function getOrCreateRoom(roomId: string, mode: 'video' | 'audio' = 'video'): RoomRecord {
  let room = rooms.get(roomId);
  if (!room) {
    room = {
      id: roomId,
      mode,
      peers: new Map(),
      messages: [],
      transcripts: [],
      createdAt: Date.now(),
    };
    rooms.set(roomId, room);
  }
  return room;
}

function safeSend(ws: WebSocket | undefined, payload: unknown): void {
  if (ws && ws.readyState === WebSocket.OPEN) {
    try {
      ws.send(JSON.stringify(payload));
    } catch {
      // Socket closed during send
    }
  }
}

function broadcastRoom(room: RoomRecord, payload: unknown, excludePeerId?: string): void {
  for (const peer of room.peers.values()) {
    if (peer.peerId !== excludePeerId) {
      safeSend(peer.ws, payload);
    }
  }
}

function publicPeer(peer: PeerRecord) {
  return {
    peerId: peer.peerId,
    uid: peer.uid,
    name: peer.name,
    language: peer.language,
    muted: peer.muted,
    videoEnabled: peer.videoEnabled,
    joinedAt: peer.joinedAt,
  };
}

const LANG_NAMES: Record<string, string> = {
  ar: 'Arabic',
  en: 'English',
  es: 'Spanish',
  fr: 'French',
  de: 'German',
  it: 'Italian',
  pt: 'Portuguese',
  tr: 'Turkish',
  ru: 'Russian',
  uk: 'Ukrainian',
  hi: 'Hindi',
  bn: 'Bengali',
  ta: 'Tamil',
  te: 'Telugu',
  ml: 'Malayalam',
  ja: 'Japanese',
  ko: 'Korean',
  zh: 'Chinese (Simplified)',
  'zh-tw': 'Chinese (Traditional)',
  nl: 'Dutch',
  pl: 'Polish',
  sv: 'Swedish',
  no: 'Norwegian',
  da: 'Danish',
  fi: 'Finnish',
  el: 'Greek',
  cs: 'Czech',
  ro: 'Romanian',
  hu: 'Hungarian',
  bg: 'Bulgarian',
  sr: 'Serbian',
  hr: 'Croatian',
  sk: 'Slovak',
  fa: 'Persian',
  ur: 'Urdu',
  he: 'Hebrew',
  ku: 'Kurdish',
  ps: 'Pashto',
  th: 'Thai',
  vi: 'Vietnamese',
  id: 'Indonesian',
  ms: 'Malay',
  tl: 'Filipino / Tagalog',
  sw: 'Swahili',
  am: 'Amharic',
  ha: 'Hausa',
  yo: 'Yoruba',
  zu: 'Zulu',
  az: 'Azerbaijani',
  ka: 'Georgian',
  hy: 'Armenian',
  kk: 'Kazakh',
  uz: 'Uzbek',
  sq: 'Albanian',
  ca: 'Catalan',
};

function sanitizeRoomId(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 16);
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

const TRANSLATION_CACHE_MAX = 200;
const TRANSLATION_CACHE_TTL_MS = 10 * 60 * 1000;
const translationCache = new Map<string, { value: string; expiresAt: number }>();

function getCachedTranslation(key: string): string | null {
  const entry = translationCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    translationCache.delete(key);
    return null;
  }
  // Refresh LRU order
  translationCache.delete(key);
  translationCache.set(key, entry);
  return entry.value;
}

function setCachedTranslation(key: string, value: string): void {
  if (!value) return;
  if (translationCache.size >= TRANSLATION_CACHE_MAX) {
    const oldestKey = translationCache.keys().next().value;
    if (oldestKey !== undefined) translationCache.delete(oldestKey);
  }
  translationCache.set(key, { value, expiresAt: Date.now() + TRANSLATION_CACHE_TTL_MS });
}

async function translateTextServer(text: string, sourceLang: string, targetLang: string): Promise<string> {
  if (!API_KEY) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  const normalizedText = text.trim().slice(0, 2000);
  const cacheKey = `${sourceLang}->${targetLang}::${normalizedText}`;
  const cached = getCachedTranslation(cacheKey);
  if (cached !== null) return cached;

  const sourceName = LANG_NAMES[sourceLang] || sourceLang;
  const targetName = LANG_NAMES[targetLang] || targetLang;
  const dialectGuidance =
    sourceLang === 'ar' || targetLang === 'ar'
      ? ' Recognize and naturally translate Egyptian Arabic (عامية مصرية), Levantine/Gulf colloquial idioms, slang, and Modern Standard Arabic accurately (e.g., "ازيك/عامل ايه", "عايز", "مش", "بتاع", "النهاردة", "كده").'
      : '';

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    input: normalizedText,
    system_instruction: `You are strictly a real-time translation engine, NOT a conversational assistant. Translate the input text from ${sourceName} to ${targetName}.${dialectGuidance} Preserve tone, intent, and emojis. NEVER answer questions, NEVER add greetings, commentary, quotes, explanations, or markdown — output ONLY the translated text itself.`,
    generation_config: { thinking_level: 'minimal' },
    store: false,
  });
  const translated = (interaction.output_text ?? '').trim();
  setCachedTranslation(cacheKey, translated);
  return translated;
}

const app = express();
app.use(express.json({ limit: '2mb' }));

// Health check (never leaks secrets)
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    liveTranslateConfigured: Boolean(API_KEY),
    activeRooms: rooms.size,
  });
});

// App version endpoint for seamless auto-update checks
app.get('/api/version', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  try {
    const verPath = path.resolve(__dirname, 'public', 'version.json');
    const distVerPath = path.resolve(__dirname, 'dist', 'version.json');
    const filePath = fs.existsSync(distVerPath) ? distVerPath : verPath;
    if (fs.existsSync(filePath)) {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as Record<string, unknown>;
      res.json(parsed);
      return;
    }
  } catch {
    // Fallback below
  }
  res.json({ version: '9.3.0', build: '2026.12.29.1', name: 'HUMMi' });
});

// Active room occupancy lookup for lobby join feedback
app.get('/api/rooms/:roomId', (req, res) => {
  const roomId = sanitizeRoomId(req.params.roomId || '');
  const room = rooms.get(roomId);
  if (!room) {
    res.json({ exists: false, roomId, peerCount: 0 });
    return;
  }
  res.json({
    exists: true,
    roomId: room.id,
    mode: room.mode,
    peerCount: room.peers.size,
    peers: Array.from(room.peers.values()).map(publicPeer),
  });
});

// REST text translation endpoint
app.post('/api/translate/text', async (req, res) => {
  try {
    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    const sourceLang = typeof req.body?.sourceLang === 'string' ? req.body.sourceLang : 'en';
    const targetLang = typeof req.body?.targetLang === 'string' ? req.body.targetLang : 'ar';

    if (!text) {
      res.status(400).json({ error: 'Text is required.' });
      return;
    }
    if (sourceLang === targetLang) {
      res.json({ translation: text });
      return;
    }
    const translation = await translateTextServer(text.slice(0, 2000), sourceLang, targetLang);
    res.json({ translation });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Translation failed.';
    console.error('[translate/text]', message);
    res.status(502).json({ error: message });
  }
});

// Dedicated LRU cache for UI localization strings (24h TTL, keeps chat cache separate)
const UI_CACHE_MAX = 3000;
const uiTranslationCache = new Map<string, string>();

function getUiCached(key: string): string | undefined {
  const val = uiTranslationCache.get(key);
  if (val === undefined) return undefined;
  uiTranslationCache.delete(key);
  uiTranslationCache.set(key, val);
  return val;
}

function setUiCached(key: string, val: string): void {
  if (!val) return;
  if (uiTranslationCache.size >= UI_CACHE_MAX) {
    const oldest = uiTranslationCache.keys().next().value;
    if (oldest !== undefined) uiTranslationCache.delete(oldest);
  }
  uiTranslationCache.set(key, val);
}

// REST batch UI translation endpoint (translates the entire app UI into ANY language)
app.post('/api/translate/ui', async (req, res) => {
  try {
    const targetLangRaw = typeof req.body?.targetLang === 'string' ? req.body.targetLang.trim().toLowerCase() : '';
    const targetNameRaw = typeof req.body?.targetName === 'string' ? req.body.targetName.trim() : '';
    const rawStrings = Array.isArray(req.body?.strings) ? req.body.strings : [];

    if (!targetLangRaw || targetLangRaw === 'ar') {
      res.json({ translations: rawStrings.map((s: unknown) => (typeof s === 'string' ? s : '')) });
      return;
    }

    const strings: string[] = rawStrings
      .slice(0, 60)
      .map((s: unknown) => (typeof s === 'string' ? s.trim().slice(0, 260) : ''));

    if (strings.length === 0) {
      res.json({ translations: [] });
      return;
    }

    const results: string[] = new Array(strings.length).fill('');
    const missingIndexes: number[] = [];
    const missingTexts: string[] = [];

    for (let i = 0; i < strings.length; i += 1) {
      const s = strings[i];
      if (!s) continue;
      const cacheKey = `${targetLangRaw}::${s}`;
      const hit = getUiCached(cacheKey);
      if (hit !== undefined) {
        results[i] = hit;
      } else {
        missingIndexes.push(i);
        missingTexts.push(s);
      }
    }

    if (missingTexts.length === 0) {
      res.json({ translations: results });
      return;
    }

    if (!API_KEY) {
      res.status(503).json({ error: 'GEMINI_API_KEY is not configured on the server.', translations: results });
      return;
    }

    const targetLanguageLabel = (LANG_NAMES[targetLangRaw] || targetNameRaw || targetLangRaw).slice(0, 50);

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: JSON.stringify(missingTexts),
      system_instruction: `You are a mobile app UI localization engine for the messaging & live-translation app "HUMMi". Translate each Arabic UI string in the input JSON array into natural, concise, idiomatic ${targetLanguageLabel} suitable for buttons, labels, settings rows, menus, and status messages. Rules: Keep "HUMMi", "@username", "WebRTC", "STUN / TURN", "APK", "PWA", "AI", "Admin", emojis, and numbers intact. Return a JSON object with key "translations" containing an array of strings with the EXACT SAME LENGTH and order as the input array. Do NOT add explanations.`,
      generation_config: { thinking_level: 'minimal' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            translations: {
              type: 'array',
              items: { type: 'string' },
              description: 'Translated UI strings in the exact same order and count as the input array.',
            },
          },
          required: ['translations'],
        },
      },
    });

    let parsedTranslations: string[] = [];
    try {
      const parsed = JSON.parse((interaction.output_text ?? '{}').trim()) as { translations?: unknown };
      if (Array.isArray(parsed?.translations)) {
        parsedTranslations = parsed.translations.map((x) => (typeof x === 'string' ? x.trim() : ''));
      }
    } catch {
      parsedTranslations = [];
    }

    missingIndexes.forEach((origIdx, k) => {
      const src = missingTexts[k];
      const translated = parsedTranslations[k] || '';
      if (translated) {
        results[origIdx] = translated;
        setUiCached(`${targetLangRaw}::${src}`, translated);
      }
    });

    res.json({ translations: results });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'UI translation failed.';
    console.error('[translate/ui]', message);
    res.status(502).json({ error: message });
  }
});

// REST call summary endpoint using structured JSON schema
app.post('/api/summary', async (req, res) => {
  try {
    if (!API_KEY) {
      res.status(500).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
      return;
    }
    const entries = Array.isArray(req.body?.transcripts) ? req.body.transcripts : [];
    const outputLang = typeof req.body?.outputLang === 'string' ? req.body.outputLang : 'en';
    const outputLangName = LANG_NAMES[outputLang] || 'English';

    if (entries.length === 0) {
      res.status(400).json({ error: 'No transcript lines available to summarize.' });
      return;
    }

    const formatted = entries
      .slice(-120)
      .map((entry: TranscriptRecord) => {
        const line = entry.originalText || entry.translatedText || '';
        const trans = entry.translatedText && entry.translatedText !== entry.originalText
          ? ` (Translated: ${entry.translatedText})`
          : '';
        return `${entry.speakerName} [${entry.sourceLang}]: ${line}${trans}`;
      })
      .join('\n');

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: `Call transcript:\n${formatted}`,
      system_instruction: `Summarize this cross-lingual voice/video call clearly in ${outputLangName}. Be concise, accurate, and stick strictly to what was discussed.`,
      generation_config: { thinking_level: 'low' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            title: { type: 'string', description: 'Short 3-6 word call title.' },
            summary: { type: 'string', description: '2-3 sentence executive summary.' },
            keyPoints: {
              type: 'array',
              items: { type: 'string' },
              description: '3-5 concise bullet points from the conversation.',
            },
            actionItems: {
              type: 'array',
              items: { type: 'string' },
              description: 'Concrete next steps mentioned, or empty array if none.',
            },
          },
          required: ['title', 'summary', 'keyPoints', 'actionItems'],
        },
      },
    });

    const jsonText = interaction.output_text?.trim() || '{}';
    const parsed = JSON.parse(jsonText);
    res.json({ summary: parsed });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Summary generation failed.';
    console.error('[summary]', message);
    res.status(502).json({ error: message });
  }
});

// Create shared HTTP server for Express + WebSockets
const server = http.createServer(app);
const signalWss = new WebSocketServer({ noServer: true });
const translateWss = new WebSocketServer({ noServer: true });

// ---------------------------------------------------------------------------
// 1. WebRTC Signaling, Room Presence & Cross-Lingual Chat (/ws/signal)
// ---------------------------------------------------------------------------
signalWss.on('connection', (ws: WebSocket) => {
  let activeRoomId = '';
  let activePeerId = '';

  ws.on('message', (raw) => {
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return;
    }

    const type = String(msg.type || '');

    if (type === 'ping') {
      safeSend(ws, { type: 'pong' });
      return;
    }

    if (type === 'room:join') {
      const roomId = sanitizeRoomId(String(msg.roomId || ''));
      const peerId = String(msg.peerId || makeId('peer'));
      if (!roomId) {
        safeSend(ws, { type: 'error', message: 'Invalid room code.' });
        return;
      }

      // Clean up prior room if switching
      if (activeRoomId && activePeerId) {
        const oldRoom = rooms.get(activeRoomId);
        if (oldRoom) {
          oldRoom.peers.delete(activePeerId);
          broadcastRoom(oldRoom, { type: 'peer:left', peerId: activePeerId });
          if (oldRoom.peers.size === 0) rooms.delete(activeRoomId);
        }
      }

      const mode = msg.mode === 'audio' ? 'audio' : 'video';
      const room = getOrCreateRoom(roomId, mode);
      activeRoomId = roomId;
      activePeerId = peerId;

      const peer: PeerRecord = {
        peerId,
        uid: typeof msg.uid === 'string' && msg.uid.trim() ? msg.uid.trim().slice(0, 128) : undefined,
        name: String(msg.name || 'Caller').slice(0, 48),
        language: String(msg.language || 'en').slice(0, 8),
        muted: Boolean(msg.muted),
        videoEnabled: mode === 'video' ? msg.videoEnabled !== false : false,
        joinedAt: Date.now(),
        ws,
      };
      room.peers.set(peerId, peer);

      // Send authoritative room state to joiner
      safeSend(ws, {
        type: 'room:state',
        roomId: room.id,
        mode: room.mode,
        peers: Array.from(room.peers.values()).map(publicPeer),
        messages: room.messages.slice(-100),
        transcripts: room.transcripts.slice(-120),
      });

      // Broadcast join to other peers
      broadcastRoom(room, { type: 'peer:joined', peer: publicPeer(peer) }, peerId);
      return;
    }

    if (!activeRoomId || !activePeerId) return;
    const room = rooms.get(activeRoomId);
    if (!room) return;
    const sender = room.peers.get(activePeerId);
    if (!sender) return;

    if (type === 'peer:update') {
      if (typeof msg.name === 'string') sender.name = msg.name.slice(0, 48);
      if (typeof msg.language === 'string') sender.language = msg.language.slice(0, 8);
      if (typeof msg.muted === 'boolean') sender.muted = msg.muted;
      if (typeof msg.videoEnabled === 'boolean') sender.videoEnabled = msg.videoEnabled;
      broadcastRoom(room, { type: 'peer:updated', peer: publicPeer(sender) });
      return;
    }

    if (type === 'rtc:offer' || type === 'rtc:answer' || type === 'rtc:ice') {
      const targetPeerId = String(msg.targetPeerId || '');
      const target = room.peers.get(targetPeerId);
      if (target) {
        safeSend(target.ws, {
          ...msg,
          fromPeerId: activePeerId,
        });
      }
      return;
    }

    if (type === 'chat:send') {
      const text = typeof msg.text === 'string' ? msg.text.trim().slice(0, 1500) : '';
      if (!text) return;
      const message: ChatRecord = {
        id: makeId('msg'),
        senderId: sender.peerId,
        senderName: sender.name,
        sourceLang: sender.language,
        text,
        translations: {},
        timestamp: Date.now(),
      };
      room.messages.push(message);
      if (room.messages.length > 200) room.messages.shift();
      broadcastRoom(room, { type: 'chat:message', message });

      // Automatically translate for peers speaking other languages
      const targetLangs = new Set<string>();
      for (const peer of room.peers.values()) {
        if (peer.language && peer.language !== sender.language) {
          targetLangs.add(peer.language);
        }
      }
      for (const targetLang of targetLangs) {
        translateTextServer(text, sender.language, targetLang)
          .then((translated) => {
            if (!translated) return;
            message.translations[targetLang] = translated;
            broadcastRoom(room, {
              type: 'chat:translation',
              messageId: message.id,
              lang: targetLang,
              text: translated,
            });
          })
          .catch((err) => {
            console.error('[chat auto-translate]', err instanceof Error ? err.message : err);
          });
      }
      return;
    }

    if (type === 'call:end' || type === 'call:cancelled' || type === 'call:cancel') {
      broadcastRoom(room, {
        type: type === 'call:end' ? 'call:ended' : 'call:cancelled',
        byPeerId: sender.peerId,
        byName: sender.name,
      }, sender.peerId);
    }
  });

  ws.on('close', () => {
    if (!activeRoomId || !activePeerId) return;
    const room = rooms.get(activeRoomId);
    if (!room) return;
    const current = room.peers.get(activePeerId);
    if (current && current.ws === ws) {
      room.peers.delete(activePeerId);
      broadcastRoom(room, { type: 'peer:left', peerId: activePeerId });
      if (room.peers.size === 0) {
        rooms.delete(activeRoomId);
      }
    }
  });
});

// ---------------------------------------------------------------------------
// 2. Gemini Live Speech-to-Speech Translation Bridge (/ws/translate)
// ---------------------------------------------------------------------------
translateWss.on('connection', async (clientWs: WebSocket, req) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const mode = url.searchParams.get('mode') === 'solo' ? 'solo' : 'room';
  const roomId = sanitizeRoomId(url.searchParams.get('roomId') || '');
  const peerId = url.searchParams.get('peerId') || '';
  const speakerName = (url.searchParams.get('name') || 'Speaker').slice(0, 48);
  const sourceLang = (url.searchParams.get('sourceLang') || 'ar').slice(0, 8);
  const targetLang = (url.searchParams.get('targetLang') || 'en').slice(0, 8);
  const voice = url.searchParams.get('voice') || 'mirror';

  if (!API_KEY) {
    safeSend(clientWs, {
      type: 'error',
      message: 'GEMINI_API_KEY is not configured. Check your Secrets configuration.',
    });
    clientWs.close();
    return;
  }

  let closed = false;
  let activeTranscriptId = makeId('tr');
  let inputBuffer = '';
  let outputBuffer = '';
  let lastCommittedOutput = '';
  let lastCommittedAt = 0;
  let flushTimer: ReturnType<typeof setTimeout> | null = null;

  const mergeTranscriptChunk = (existing: string, incoming: string): string => {
    const prev = existing;
    const next = incoming;
    if (!next) return prev;
    const prevTrim = prev.trim();
    const nextTrim = next.trim();
    if (!nextTrim) return prev;
    if (!prevTrim) return next;
    // Ignore exact duplicate cumulative chunk emissions
    if (prevTrim === nextTrim || prevTrim.endsWith(nextTrim)) return prev;
    if (nextTrim.startsWith(prevTrim)) return next;
    // Avoid overlapping suffix/prefix duplication
    const maxOverlap = Math.min(prevTrim.length, nextTrim.length, 48);
    for (let len = maxOverlap; len >= 6; len--) {
      if (prevTrim.endsWith(nextTrim.slice(0, len))) {
        return prevTrim + nextTrim.slice(len);
      }
    }
    return prev + next;
  };

  const commitTranscript = (isFinal: boolean) => {
    const cleanIn = inputBuffer.trim();
    const cleanOut = outputBuffer.trim();
    if (!cleanIn && !cleanOut) return;

    // Drop duplicate rapid re-translations of the exact same sentence within 4s
    const now = Date.now();
    if (isFinal && cleanOut && cleanOut === lastCommittedOutput && now - lastCommittedAt < 4000) {
      activeTranscriptId = makeId('tr');
      inputBuffer = '';
      outputBuffer = '';
      return;
    }

    const entry: TranscriptRecord = {
      id: activeTranscriptId,
      speakerId: peerId || 'solo',
      speakerName,
      sourceLang,
      targetLang,
      originalText: cleanIn,
      translatedText: cleanOut,
      timestamp: now,
      isFinal,
    };

    // Always deliver directly to the connected translation socket so Firebase/DataChannel calls work identically to WS signaling.
    safeSend(clientWs, { type: 'transcript', entry });

    if (mode === 'room' && roomId) {
      const room = rooms.get(roomId);
      if (room) {
        if (isFinal) {
          const existingIdx = room.transcripts.findIndex((t) => t.id === entry.id);
          if (existingIdx >= 0) {
            room.transcripts[existingIdx] = entry;
          } else {
            room.transcripts.push(entry);
            if (room.transcripts.length > 250) room.transcripts.shift();
          }
        }
        // Only relay to other peers in the WS room (sender already got direct delivery above)
        broadcastRoom(room, { type: 'transcript:entry', entry }, peerId);
      }
    }

    if (isFinal) {
      if (cleanOut) {
        lastCommittedOutput = cleanOut;
        lastCommittedAt = now;
      }
      activeTranscriptId = makeId('tr');
      inputBuffer = '';
      outputBuffer = '';
    }
  };

  const scheduleFlush = () => {
    if (flushTimer) clearTimeout(flushTimer);
    flushTimer = setTimeout(() => {
      if (!closed && (inputBuffer.trim() || outputBuffer.trim())) {
        commitTranscript(true);
      }
    }, 950);
  };

  const sourceLangName = LANG_NAMES[sourceLang] || sourceLang;
  const targetLangName = LANG_NAMES[targetLang] || targetLang;
  const config: Record<string, unknown> = {
    responseModalities: [Modality.AUDIO],
    inputAudioTranscription: {},
    outputAudioTranscription: {},
    systemInstruction: {
      parts: [
        {
          text: `You are a fast, decisive, strictly ONE-SHOT simultaneous live speech interpreter from ${sourceLangName} to ${targetLangName}. Fully comprehend Egyptian Arabic (عامية مصرية), colloquial Arabic dialects, slang, and Modern Standard Arabic. Rules: (1) Speak the direct, concise ${targetLangName} translation EXACTLY ONCE per spoken phrase and STOP immediately. (2) NEVER repeat, echo, restate, rephrase, or summarize what was already translated. (3) NEVER answer questions, NEVER act as a chatbot, NEVER add greetings, filler words, or commentary. (4) Respond immediately with low latency and stay completely silent until the next new spoken phrase.`,
        },
      ],
    },
    translationConfig: {
      targetLanguageCode: targetLang,
      echoTargetLanguage: false,
    },
  };

  // Omit speechConfig when 'mirror' is selected so Gemini preserves speaker vocal timbre
  if (voice && voice !== 'mirror') {
    config.speechConfig = {
      voiceConfig: {
        prebuiltVoiceConfig: { voiceName: voice },
      },
    };
  }

  let session: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
  let audioSeq = 0;

  try {
    session = await liveAi.live.connect({
      model: 'gemini-4-live-translate',
      config,
      callbacks: {
        onopen: () => {
          safeSend(clientWs, {
            type: 'ready',
            sourceLang,
            targetLang,
            voice,
            model: 'gemini-4-live-translate',
          });
        },
        onmessage: (message: LiveServerMessage) => {
          if (closed) return;
          const content = message.serverContent;
          if (!content) return;

          if (content.inputTranscription?.text) {
            inputBuffer = mergeTranscriptChunk(inputBuffer, content.inputTranscription.text);
            commitTranscript(false);
            scheduleFlush();
          }

          if (content.outputTranscription?.text) {
            outputBuffer = mergeTranscriptChunk(outputBuffer, content.outputTranscription.text);
            commitTranscript(false);
            scheduleFlush();
          }

          for (const part of content.modelTurn?.parts ?? []) {
            if (part.inlineData?.data) {
              const chunkId = `${peerId || 'solo'}_${++audioSeq}`;
              // Always deliver synthesized 24kHz PCM audio to the client socket so it can play (solo)
              // or relay directly to the remote caller via the WebRTC DataChannel (Firebase or WS mode).
              safeSend(clientWs, {
                type: 'audio',
                chunkId,
                fromPeerId: peerId,
                fromName: speakerName,
                sourceLang,
                targetLang,
                audio: part.inlineData.data,
              });

              if (mode === 'room' && roomId) {
                const room = rooms.get(roomId);
                if (room && room.peers.size > 1) {
                  broadcastRoom(
                    room,
                    {
                      type: 'translated:audio',
                      fromPeerId: peerId,
                      fromName: speakerName,
                      sourceLang,
                      targetLang,
                      audio: part.inlineData.data,
                    },
                    peerId
                  );
                }
              }
            }
          }

          if (content.turnComplete || content.generationComplete) {
            if (flushTimer) {
              clearTimeout(flushTimer);
              flushTimer = null;
            }
            if (inputBuffer.trim() || outputBuffer.trim()) {
              commitTranscript(true);
            }
          }

          if (content.interrupted) {
            safeSend(clientWs, { type: 'interrupted' });
          }
        },
        onerror: (err: unknown) => {
          const msg = err instanceof Error ? err.message : 'Live translation stream error.';
          console.error('[gemini-4-live-translate]', msg);
          safeSend(clientWs, { type: 'error', message: msg });
        },
        onclose: (event?: { code?: number; reason?: string }) => {
          if (!closed) {
            closed = true;
            safeSend(clientWs, {
              type: 'closed',
              code: event?.code ?? 1000,
              reason: event?.reason || 'Live translation session closed.',
            });
          }
        },
      },
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to connect to live translation service.';
    console.error('[live.connect failed]', msg);
    safeSend(clientWs, { type: 'error', message: msg });
    clientWs.close();
    return;
  }

  clientWs.on('message', (raw) => {
    if (closed || !session) return;
    try {
      const data = JSON.parse(raw.toString());
      if (data.audio && typeof data.audio === 'string') {
        session.sendRealtimeInput({
          audio: {
            data: data.audio,
            mimeType: 'audio/pcm;rate=16000',
          },
        });
      } else if (data.type === 'ping') {
        safeSend(clientWs, { type: 'pong' });
      }
    } catch {
      // Ignore malformed frame
    }
  });

  clientWs.on('close', () => {
    closed = true;
    if (flushTimer) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }
    if (inputBuffer.trim() || outputBuffer.trim()) {
      commitTranscript(true);
    }
    try {
      session?.close();
    } catch {
      // Session already closed
    }
  });
});

// Route WebSocket upgrade requests to the right server
server.on('upgrade', (request, socket, head) => {
  const pathname = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`).pathname;

  if (pathname === '/ws/signal') {
    signalWss.handleUpgrade(request, socket, head, (ws) => {
      signalWss.emit('connection', ws, request);
    });
  } else if (pathname === '/ws/translate') {
    translateWss.handleUpgrade(request, socket, head, (ws) => {
      translateWss.emit('connection', ws, request);
    });
  } else {
    socket.destroy();
  }
});

// Attach Vite dev middleware in development, static files in production
async function startServer() {
  const distDir = path.resolve(__dirname, 'dist');
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(distDir);

  // Return JSON 404 for unmatched API routes rather than falling back to index.html
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
    // Explicit SPA deep-link fallback in dev mode
    app.get('*', async (req, res, next) => {
      if (req.path.startsWith('/ws') || req.path.startsWith('/api')) {
        next();
        return;
      }
      try {
        const indexPath = path.resolve(__dirname, 'index.html');
        const template = fs.readFileSync(indexPath, 'utf-8');
        const html = await vite.transformIndexHtml(req.originalUrl, template);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(html);
      } catch (err) {
        next(err);
      }
    });
  } else {
    app.use(express.static(distDir, { index: false }));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/ws') || req.path.startsWith('/api')) {
        next();
        return;
      }
      res.status(200).sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`HUMMi server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
