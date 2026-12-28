// server.ts
import "dotenv/config";
import express from "express";
import http from "http";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import { WebSocketServer, WebSocket } from "ws";
import { GoogleGenAI, Modality } from "@google/genai";
var __filename = fileURLToPath(import.meta.url);
var __dirname = path.dirname(__filename);
var PORT = Number(process.env.PORT || 3e3);
var API_KEY = process.env.GEMINI_API_KEY || "";
var ai = new GoogleGenAI({
  apiKey: API_KEY,
  httpOptions: { headers: { "User-Agent": "aistudio-build" } }
});
var liveAi = new GoogleGenAI({
  apiKey: API_KEY,
  apiVersion: "v1beta",
  httpOptions: { headers: { "User-Agent": "aistudio-build" } }
});
var rooms = /* @__PURE__ */ new Map();
function getOrCreateRoom(roomId, mode = "video") {
  let room = rooms.get(roomId);
  if (!room) {
    room = {
      id: roomId,
      mode,
      peers: /* @__PURE__ */ new Map(),
      messages: [],
      transcripts: [],
      createdAt: Date.now()
    };
    rooms.set(roomId, room);
  }
  return room;
}
function safeSend(ws, payload) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    try {
      ws.send(JSON.stringify(payload));
    } catch {
    }
  }
}
function broadcastRoom(room, payload, excludePeerId) {
  for (const peer of room.peers.values()) {
    if (peer.peerId !== excludePeerId) {
      safeSend(peer.ws, payload);
    }
  }
}
function publicPeer(peer) {
  return {
    peerId: peer.peerId,
    uid: peer.uid,
    name: peer.name,
    language: peer.language,
    muted: peer.muted,
    videoEnabled: peer.videoEnabled,
    joinedAt: peer.joinedAt
  };
}
var LANG_NAMES = {
  ar: "Arabic",
  en: "English",
  es: "Spanish",
  fr: "French",
  de: "German",
  it: "Italian",
  pt: "Portuguese",
  tr: "Turkish",
  ru: "Russian",
  hi: "Hindi",
  ja: "Japanese",
  ko: "Korean",
  zh: "Chinese",
  nl: "Dutch",
  pl: "Polish",
  ur: "Urdu"
};
function sanitizeRoomId(raw) {
  return raw.toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 16);
}
function makeId(prefix) {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}
async function translateTextServer(text, sourceLang, targetLang) {
  if (!API_KEY) {
    throw new Error("GEMINI_API_KEY is not configured on the server.");
  }
  const sourceName = LANG_NAMES[sourceLang] || sourceLang;
  const targetName = LANG_NAMES[targetLang] || targetLang;
  const interaction = await ai.interactions.create({
    model: "gemini-helium",
    input: text,
    system_instruction: `You are a real-time conversational translator. Translate the user's message from ${sourceName} to ${targetName}. Return ONLY the natural, idiomatic translation with no quotes, explanations, or markdown.`,
    generation_config: { thinking_level: "minimal" },
    store: false
  });
  return (interaction.output_text ?? "").trim();
}
var app = express();
app.use(express.json({ limit: "2mb" }));
app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    liveTranslateConfigured: Boolean(API_KEY),
    activeRooms: rooms.size
  });
});
app.get("/api/rooms/:roomId", (req, res) => {
  const roomId = sanitizeRoomId(req.params.roomId || "");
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
    peers: Array.from(room.peers.values()).map(publicPeer)
  });
});
app.post("/api/translate/text", async (req, res) => {
  try {
    const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
    const sourceLang = typeof req.body?.sourceLang === "string" ? req.body.sourceLang : "en";
    const targetLang = typeof req.body?.targetLang === "string" ? req.body.targetLang : "ar";
    if (!text) {
      res.status(400).json({ error: "Text is required." });
      return;
    }
    if (sourceLang === targetLang) {
      res.json({ translation: text });
      return;
    }
    const translation = await translateTextServer(text.slice(0, 2e3), sourceLang, targetLang);
    res.json({ translation });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Translation failed.";
    console.error("[translate/text]", message);
    res.status(502).json({ error: message });
  }
});
app.post("/api/summary", async (req, res) => {
  try {
    if (!API_KEY) {
      res.status(500).json({ error: "GEMINI_API_KEY is not configured on the server." });
      return;
    }
    const entries = Array.isArray(req.body?.transcripts) ? req.body.transcripts : [];
    const outputLang = typeof req.body?.outputLang === "string" ? req.body.outputLang : "en";
    const outputLangName = LANG_NAMES[outputLang] || "English";
    if (entries.length === 0) {
      res.status(400).json({ error: "No transcript lines available to summarize." });
      return;
    }
    const formatted = entries.slice(-120).map((entry) => {
      const line = entry.originalText || entry.translatedText || "";
      const trans = entry.translatedText && entry.translatedText !== entry.originalText ? ` (Translated: ${entry.translatedText})` : "";
      return `${entry.speakerName} [${entry.sourceLang}]: ${line}${trans}`;
    }).join("\n");
    const interaction = await ai.interactions.create({
      model: "gemini-helium",
      input: `Call transcript:
${formatted}`,
      system_instruction: `Summarize this cross-lingual voice/video call clearly in ${outputLangName}. Be concise, accurate, and stick strictly to what was discussed.`,
      generation_config: { thinking_level: "low" },
      store: false,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            title: { type: "string", description: "Short 3-6 word call title." },
            summary: { type: "string", description: "2-3 sentence executive summary." },
            keyPoints: {
              type: "array",
              items: { type: "string" },
              description: "3-5 concise bullet points from the conversation."
            },
            actionItems: {
              type: "array",
              items: { type: "string" },
              description: "Concrete next steps mentioned, or empty array if none."
            }
          },
          required: ["title", "summary", "keyPoints", "actionItems"]
        }
      }
    });
    const jsonText = interaction.output_text?.trim() || "{}";
    const parsed = JSON.parse(jsonText);
    res.json({ summary: parsed });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Summary generation failed.";
    console.error("[summary]", message);
    res.status(502).json({ error: message });
  }
});
var server = http.createServer(app);
var signalWss = new WebSocketServer({ noServer: true });
var translateWss = new WebSocketServer({ noServer: true });
signalWss.on("connection", (ws) => {
  let activeRoomId = "";
  let activePeerId = "";
  ws.on("message", (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return;
    }
    const type = String(msg.type || "");
    if (type === "ping") {
      safeSend(ws, { type: "pong" });
      return;
    }
    if (type === "room:join") {
      const roomId = sanitizeRoomId(String(msg.roomId || ""));
      const peerId = String(msg.peerId || makeId("peer"));
      if (!roomId) {
        safeSend(ws, { type: "error", message: "Invalid room code." });
        return;
      }
      if (activeRoomId && activePeerId) {
        const oldRoom = rooms.get(activeRoomId);
        if (oldRoom) {
          oldRoom.peers.delete(activePeerId);
          broadcastRoom(oldRoom, { type: "peer:left", peerId: activePeerId });
          if (oldRoom.peers.size === 0) rooms.delete(activeRoomId);
        }
      }
      const mode = msg.mode === "audio" ? "audio" : "video";
      const room2 = getOrCreateRoom(roomId, mode);
      activeRoomId = roomId;
      activePeerId = peerId;
      const peer = {
        peerId,
        uid: typeof msg.uid === "string" && msg.uid.trim() ? msg.uid.trim().slice(0, 128) : void 0,
        name: String(msg.name || "Caller").slice(0, 48),
        language: String(msg.language || "en").slice(0, 8),
        muted: Boolean(msg.muted),
        videoEnabled: mode === "video" ? msg.videoEnabled !== false : false,
        joinedAt: Date.now(),
        ws
      };
      room2.peers.set(peerId, peer);
      safeSend(ws, {
        type: "room:state",
        roomId: room2.id,
        mode: room2.mode,
        peers: Array.from(room2.peers.values()).map(publicPeer),
        messages: room2.messages.slice(-100),
        transcripts: room2.transcripts.slice(-120)
      });
      broadcastRoom(room2, { type: "peer:joined", peer: publicPeer(peer) }, peerId);
      return;
    }
    if (!activeRoomId || !activePeerId) return;
    const room = rooms.get(activeRoomId);
    if (!room) return;
    const sender = room.peers.get(activePeerId);
    if (!sender) return;
    if (type === "peer:update") {
      if (typeof msg.name === "string") sender.name = msg.name.slice(0, 48);
      if (typeof msg.language === "string") sender.language = msg.language.slice(0, 8);
      if (typeof msg.muted === "boolean") sender.muted = msg.muted;
      if (typeof msg.videoEnabled === "boolean") sender.videoEnabled = msg.videoEnabled;
      broadcastRoom(room, { type: "peer:updated", peer: publicPeer(sender) });
      return;
    }
    if (type === "rtc:offer" || type === "rtc:answer" || type === "rtc:ice") {
      const targetPeerId = String(msg.targetPeerId || "");
      const target = room.peers.get(targetPeerId);
      if (target) {
        safeSend(target.ws, {
          ...msg,
          fromPeerId: activePeerId
        });
      }
      return;
    }
    if (type === "chat:send") {
      const text = typeof msg.text === "string" ? msg.text.trim().slice(0, 1500) : "";
      if (!text) return;
      const message = {
        id: makeId("msg"),
        senderId: sender.peerId,
        senderName: sender.name,
        sourceLang: sender.language,
        text,
        translations: {},
        timestamp: Date.now()
      };
      room.messages.push(message);
      if (room.messages.length > 200) room.messages.shift();
      broadcastRoom(room, { type: "chat:message", message });
      const targetLangs = /* @__PURE__ */ new Set();
      for (const peer of room.peers.values()) {
        if (peer.language && peer.language !== sender.language) {
          targetLangs.add(peer.language);
        }
      }
      for (const targetLang of targetLangs) {
        translateTextServer(text, sender.language, targetLang).then((translated) => {
          if (!translated) return;
          message.translations[targetLang] = translated;
          broadcastRoom(room, {
            type: "chat:translation",
            messageId: message.id,
            lang: targetLang,
            text: translated
          });
        }).catch((err) => {
          console.error("[chat auto-translate]", err instanceof Error ? err.message : err);
        });
      }
      return;
    }
    if (type === "call:end") {
      broadcastRoom(room, {
        type: "call:ended",
        byPeerId: sender.peerId,
        byName: sender.name
      }, sender.peerId);
    }
  });
  ws.on("close", () => {
    if (!activeRoomId || !activePeerId) return;
    const room = rooms.get(activeRoomId);
    if (!room) return;
    const current = room.peers.get(activePeerId);
    if (current && current.ws === ws) {
      room.peers.delete(activePeerId);
      broadcastRoom(room, { type: "peer:left", peerId: activePeerId });
      if (room.peers.size === 0) {
        rooms.delete(activeRoomId);
      }
    }
  });
});
translateWss.on("connection", async (clientWs, req) => {
  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
  const mode = url.searchParams.get("mode") === "solo" ? "solo" : "room";
  const roomId = sanitizeRoomId(url.searchParams.get("roomId") || "");
  const peerId = url.searchParams.get("peerId") || "";
  const speakerName = (url.searchParams.get("name") || "Speaker").slice(0, 48);
  const sourceLang = (url.searchParams.get("sourceLang") || "ar").slice(0, 8);
  const targetLang = (url.searchParams.get("targetLang") || "en").slice(0, 8);
  const voice = url.searchParams.get("voice") || "mirror";
  if (!API_KEY) {
    safeSend(clientWs, {
      type: "error",
      message: "GEMINI_API_KEY is not configured. Check your Secrets configuration."
    });
    clientWs.close();
    return;
  }
  let closed = false;
  let activeTranscriptId = makeId("tr");
  let inputBuffer = "";
  let outputBuffer = "";
  let flushTimer = null;
  const commitTranscript = (isFinal) => {
    const cleanIn = inputBuffer.trim();
    const cleanOut = outputBuffer.trim();
    if (!cleanIn && !cleanOut) return;
    const entry = {
      id: activeTranscriptId,
      speakerId: peerId || "solo",
      speakerName,
      sourceLang,
      targetLang,
      originalText: cleanIn,
      translatedText: cleanOut,
      timestamp: Date.now(),
      isFinal
    };
    if (mode === "room" && roomId) {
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
        broadcastRoom(room, { type: "transcript:entry", entry });
      }
    } else {
      safeSend(clientWs, { type: "transcript", entry });
    }
    if (isFinal) {
      activeTranscriptId = makeId("tr");
      inputBuffer = "";
      outputBuffer = "";
    }
  };
  const scheduleFlush = () => {
    if (flushTimer) clearTimeout(flushTimer);
    flushTimer = setTimeout(() => {
      if (!closed && (inputBuffer.trim() || outputBuffer.trim())) {
        commitTranscript(true);
      }
    }, 1800);
  };
  const config = {
    responseModalities: [Modality.AUDIO],
    inputAudioTranscription: {},
    outputAudioTranscription: {},
    translationConfig: {
      targetLanguageCode: targetLang,
      echoTargetLanguage: false
    }
  };
  if (voice && voice !== "mirror") {
    config.speechConfig = {
      voiceConfig: {
        prebuiltVoiceConfig: { voiceName: voice }
      }
    };
  }
  let session = null;
  try {
    session = await liveAi.live.connect({
      model: "gemini-4-live-translate",
      config,
      callbacks: {
        onopen: () => {
          safeSend(clientWs, {
            type: "ready",
            sourceLang,
            targetLang,
            voice,
            model: "gemini-4-live-translate"
          });
        },
        onmessage: (message) => {
          if (closed) return;
          const content = message.serverContent;
          if (!content) return;
          if (content.inputTranscription?.text) {
            inputBuffer += content.inputTranscription.text;
            commitTranscript(false);
            scheduleFlush();
          }
          if (content.outputTranscription?.text) {
            outputBuffer += content.outputTranscription.text;
            commitTranscript(false);
            scheduleFlush();
          }
          for (const part of content.modelTurn?.parts ?? []) {
            if (part.inlineData?.data) {
              if (mode === "room" && roomId) {
                const room = rooms.get(roomId);
                if (room) {
                  broadcastRoom(
                    room,
                    {
                      type: "translated:audio",
                      fromPeerId: peerId,
                      fromName: speakerName,
                      sourceLang,
                      targetLang,
                      audio: part.inlineData.data
                    },
                    peerId
                  );
                }
              } else {
                safeSend(clientWs, {
                  type: "audio",
                  audio: part.inlineData.data
                });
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
            safeSend(clientWs, { type: "interrupted" });
          }
        },
        onerror: (err) => {
          const msg = err instanceof Error ? err.message : "Live translation stream error.";
          console.error("[gemini-4-live-translate]", msg);
          safeSend(clientWs, { type: "error", message: msg });
        },
        onclose: () => {
          if (!closed) {
            closed = true;
            safeSend(clientWs, { type: "closed" });
          }
        }
      }
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to connect to live translation service.";
    console.error("[live.connect failed]", msg);
    safeSend(clientWs, { type: "error", message: msg });
    clientWs.close();
    return;
  }
  clientWs.on("message", (raw) => {
    if (closed || !session) return;
    try {
      const data = JSON.parse(raw.toString());
      if (data.audio && typeof data.audio === "string") {
        session.sendRealtimeInput({
          audio: {
            data: data.audio,
            mimeType: "audio/pcm;rate=16000"
          }
        });
      } else if (data.type === "ping") {
        safeSend(clientWs, { type: "pong" });
      }
    } catch {
    }
  });
  clientWs.on("close", () => {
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
    }
  });
});
server.on("upgrade", (request, socket, head) => {
  const pathname = new URL(request.url || "/", `http://${request.headers.host || "localhost"}`).pathname;
  if (pathname === "/ws/signal") {
    signalWss.handleUpgrade(request, socket, head, (ws) => {
      signalWss.emit("connection", ws, request);
    });
  } else if (pathname === "/ws/translate") {
    translateWss.handleUpgrade(request, socket, head, (ws) => {
      translateWss.emit("connection", ws, request);
    });
  } else {
    socket.destroy();
  }
});
async function startServer() {
  const distDir = path.resolve(__dirname, "dist");
  const isProd = process.env.NODE_ENV === "production" && fs.existsSync(distDir);
  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "API endpoint not found." });
  });
  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
    app.get("*", async (req, res, next) => {
      if (req.path.startsWith("/ws") || req.path.startsWith("/api")) {
        next();
        return;
      }
      try {
        const indexPath = path.resolve(__dirname, "index.html");
        const template = fs.readFileSync(indexPath, "utf-8");
        const html = await vite.transformIndexHtml(req.originalUrl, template);
        res.status(200).set({ "Content-Type": "text/html" }).end(html);
      } catch (err) {
        next(err);
      }
    });
  } else {
    app.use(express.static(distDir, { index: false }));
    app.get("*", (req, res, next) => {
      if (req.path.startsWith("/ws") || req.path.startsWith("/api")) {
        next();
        return;
      }
      res.status(200).sendFile(path.join(distDir, "index.html"));
    });
  }
  server.listen(PORT, "0.0.0.0", () => {
    console.log(`BabelCall server running on http://localhost:${PORT}`);
  });
}
startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
