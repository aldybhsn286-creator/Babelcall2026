import { AboutAudience, DirectChatSummary, DirectMessageRecord, VideoFilterSettings } from '../shared/types';

const DB_NAME = 'babelcall.media.v1';
const BLOB_STORE = 'blobs';

const DIRECT_CHATS_KEY = 'babelcall.directChats.v1';
const DIRECT_MESSAGES_PREFIX = 'babelcall.directMsgs.v1.';
const CLEARED_AT_KEY = 'babelcall.directClearedAt.v1';
const UNREAD_MAP_KEY = 'babelcall.directUnread.v1';
const PROFILE_EXTRAS_KEY = 'babelcall.profileExtras.v1';
const VIDEO_FILTER_KEY = 'babelcall.videoFilters.v1';
const DELETED_MSGS_PREFIX = 'babelcall.deletedMsgs.v1.';
const CHAT_WALLPAPER_PREFIX = 'babelcall.chatWallpaper.v1.';
const CHAT_TRANSLATE_PREF_PREFIX = 'babelcall.chatTranslatePref.v1.';

export interface LocalProfileExtras {
  bio: string;
  aboutDuration: string;
  aboutAudience: AboutAudience;
  links: string;
  phone: string;
  photoURL: string;
  coverURL?: string;
  username: string;
  readReceipts: boolean;
  hideLastSeen: boolean;
}

export interface ChatTranslatePref {
  autoTranslateOutgoing: boolean;
  targetLang: string;
}

export const DEFAULT_VIDEO_FILTER_SETTINGS: VideoFilterSettings = {
  preset: 'off',
  arOverlay: 'none',
  zoom: 1,
  maxFpsMode: false,
};

export function loadVideoFilterSettings(): VideoFilterSettings {
  try {
    const raw = localStorage.getItem(VIDEO_FILTER_KEY);
    if (!raw) return DEFAULT_VIDEO_FILTER_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<VideoFilterSettings>;
    return {
      preset: parsed.preset ?? 'off',
      arOverlay: parsed.arOverlay ?? 'none',
      zoom: typeof parsed.zoom === 'number' ? Math.min(1.45, Math.max(1, parsed.zoom)) : 1,
      maxFpsMode: Boolean(parsed.maxFpsMode),
    };
  } catch {
    return DEFAULT_VIDEO_FILTER_SETTINGS;
  }
}

export function saveVideoFilterSettings(settings: VideoFilterSettings): void {
  try {
    localStorage.setItem(VIDEO_FILTER_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadLocalProfileExtras(): LocalProfileExtras {
  try {
    const raw = localStorage.getItem(PROFILE_EXTRAS_KEY);
    if (!raw) {
      return {
        bio: 'متاح للمكالمات والترجمة الفورية',
        aboutDuration: '24 ساعة',
        aboutAudience: 'contacts',
        links: '',
        phone: '',
        photoURL: '',
        coverURL: '',
        username: '',
        readReceipts: true,
        hideLastSeen: false,
      };
    }
    const parsed = JSON.parse(raw) as Partial<LocalProfileExtras>;
    return {
      bio: typeof parsed.bio === 'string' ? parsed.bio : '',
      aboutDuration: typeof parsed.aboutDuration === 'string' ? parsed.aboutDuration : '24 ساعة',
      aboutAudience: parsed.aboutAudience === 'everyone' ? 'everyone' : 'contacts',
      links: typeof parsed.links === 'string' ? parsed.links : '',
      phone: typeof parsed.phone === 'string' ? parsed.phone : '',
      photoURL: typeof parsed.photoURL === 'string' ? parsed.photoURL : '',
      coverURL: typeof parsed.coverURL === 'string' ? parsed.coverURL : '',
      username: typeof parsed.username === 'string' ? parsed.username : '',
      readReceipts: parsed.readReceipts !== false,
      hideLastSeen: Boolean(parsed.hideLastSeen),
    };
  } catch {
    return {
      bio: '',
      aboutDuration: '24 ساعة',
      aboutAudience: 'contacts',
      links: '',
      phone: '',
      photoURL: '',
      coverURL: '',
      username: '',
      readReceipts: true,
      hideLastSeen: false,
    };
  }
}

export function saveLocalProfileExtras(extras: Partial<LocalProfileExtras>): LocalProfileExtras {
  const merged = { ...loadLocalProfileExtras(), ...extras };
  try {
    localStorage.setItem(PROFILE_EXTRAS_KEY, JSON.stringify(merged));
  } catch {
    // Ignore storage quota errors
  }
  return merged;
}

function openBlobDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(BLOB_STORE)) {
          db.createObjectStore(BLOB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function putMediaBlob(key: string, blob: Blob): Promise<boolean> {
  const db = await openBlobDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(BLOB_STORE, 'readwrite');
      tx.objectStore(BLOB_STORE).put(blob, key);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function getMediaBlob(key: string): Promise<Blob | null> {
  const db = await openBlobDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(BLOB_STORE, 'readonly');
      const req = tx.objectStore(BLOB_STORE).get(key);
      req.onsuccess = () => resolve((req.result as Blob) || null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export function loadLocalDirectChats(): DirectChatSummary[] {
  try {
    const raw = localStorage.getItem(DIRECT_CHATS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function upsertLocalDirectChat(summary: DirectChatSummary): void {
  try {
    const current = loadLocalDirectChats();
    const next = [summary, ...current.filter((c) => c.chatId !== summary.chatId)].slice(0, 60);
    localStorage.setItem(DIRECT_CHATS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadLocalDirectMessages(chatId: string): DirectMessageRecord[] {
  try {
    const raw = localStorage.getItem(`${DIRECT_MESSAGES_PREFIX}${chatId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalDirectMessages(chatId: string, messages: DirectMessageRecord[]): void {
  try {
    const trimmed = messages.slice(-120).map((m) => ({
      ...m,
      // Avoid blowing up localStorage quota with giant inline data URLs
      mediaDataUrl: m.mediaDataUrl.length <= 90000 ? m.mediaDataUrl : '',
    }));
    localStorage.setItem(`${DIRECT_MESSAGES_PREFIX}${chatId}`, JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota errors
  }
}

export function getChatClearedAt(chatId: string): number {
  try {
    const raw = localStorage.getItem(CLEARED_AT_KEY);
    if (!raw) return 0;
    const map = JSON.parse(raw) as Record<string, number>;
    return typeof map[chatId] === 'number' ? map[chatId] : 0;
  } catch {
    return 0;
  }
}

export function setChatClearedAt(chatId: string, timestamp: number): void {
  try {
    const raw = localStorage.getItem(CLEARED_AT_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, number>) : {};
    map[chatId] = timestamp;
    localStorage.setItem(CLEARED_AT_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

export function getChatLastReadAt(chatId: string): number {
  try {
    const raw = localStorage.getItem(UNREAD_MAP_KEY);
    if (!raw) return 0;
    const map = JSON.parse(raw) as Record<string, number>;
    return typeof map[chatId] === 'number' ? map[chatId] : 0;
  } catch {
    return 0;
  }
}

export function setChatLastReadAt(chatId: string, timestamp: number): void {
  try {
    const raw = localStorage.getItem(UNREAD_MAP_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, number>) : {};
    map[chatId] = timestamp;
    localStorage.setItem(UNREAD_MAP_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

export async function fileToCompactDataUrl(file: File, maxBytes = 140000): Promise<string> {
  if (file.type.startsWith('image/')) {
    const rawUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Could not read the image.'));
      reader.readAsDataURL(file);
    });
    if (rawUrl.length <= maxBytes) return rawUrl;

    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not load the image.'));
      el.src = rawUrl;
    });

    const maxDim = 900;
    const ratio = Math.min(1, maxDim / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * ratio));
    canvas.height = Math.max(1, Math.round(img.height * ratio));
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      for (const q of [0.8, 0.65, 0.5, 0.35]) {
        const compressed = canvas.toDataURL('image/jpeg', q);
        if (compressed.length <= maxBytes) return compressed;
      }
    }
    return '';
  }

  if (file.size <= 95000) {
    const rawUrl = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => resolve('');
      reader.readAsDataURL(file);
    });
    return rawUrl.length <= maxBytes ? rawUrl : '';
  }

  return '';
}

function deletedMsgsKey(chatId: string, uid?: string): string {
  return `${DELETED_MSGS_PREFIX}${uid ? `${uid}.` : ''}${chatId}`;
}

export function loadDeletedMessageIds(chatId: string, uid?: string): Set<string> {
  try {
    const raw = localStorage.getItem(deletedMsgsKey(chatId, uid));
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr.filter((id): id is string => typeof id === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

export function addDeletedMessageId(chatId: string, messageId: string, uid?: string): Set<string> {
  const next = loadDeletedMessageIds(chatId, uid);
  next.add(messageId);
  const trimmed = Array.from(next).slice(-500);
  try {
    localStorage.setItem(deletedMsgsKey(chatId, uid), JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota errors
  }
  return new Set(trimmed);
}

export function loadChatWallpaper(chatId: string): string {
  try {
    return localStorage.getItem(`${CHAT_WALLPAPER_PREFIX}${chatId}`) || '';
  } catch {
    return '';
  }
}

export function saveChatWallpaper(chatId: string, dataUrl: string): void {
  try {
    if (!dataUrl) {
      localStorage.removeItem(`${CHAT_WALLPAPER_PREFIX}${chatId}`);
    } else {
      localStorage.setItem(`${CHAT_WALLPAPER_PREFIX}${chatId}`, dataUrl);
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function loadChatTranslatePref(chatId: string, fallbackTargetLang = 'en'): ChatTranslatePref {
  try {
    const raw = localStorage.getItem(`${CHAT_TRANSLATE_PREF_PREFIX}${chatId}`);
    if (!raw) return { autoTranslateOutgoing: false, targetLang: fallbackTargetLang };
    const parsed = JSON.parse(raw) as Partial<ChatTranslatePref>;
    // Always keep autoTranslateOutgoing OFF on load so messages send verbatim unless manually enabled
    return {
      autoTranslateOutgoing: false,
      targetLang: typeof parsed.targetLang === 'string' && parsed.targetLang ? parsed.targetLang : fallbackTargetLang,
    };
  } catch {
    return { autoTranslateOutgoing: false, targetLang: fallbackTargetLang };
  }
}

export function saveChatTranslatePref(chatId: string, pref: ChatTranslatePref): void {
  try {
    // Only persist targetLang; never silently keep outgoing auto-translation stuck ON
    localStorage.setItem(
      `${CHAT_TRANSLATE_PREF_PREFIX}${chatId}`,
      JSON.stringify({ autoTranslateOutgoing: false, targetLang: pref.targetLang })
    );
  } catch {
    // Ignore storage quota errors
  }
}
