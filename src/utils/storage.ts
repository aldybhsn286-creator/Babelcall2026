import { CallHistoryRecord, UserProfile } from '../shared/types';
import { getPublicAppUrl } from '../config/appConfig';

const PROFILE_KEY = 'babelcall.profile.v1';
const HISTORY_KEY = 'babelcall.history.v1';
const CALLS_LAST_SEEN_KEY = 'babelcall.calls_last_seen.v1';

export const DEFAULT_PROFILE: UserProfile = {
  name: 'مستخدم HUMMi',
  language: 'ar',
  targetLanguage: 'en',
  voice: 'mirror',
  duckMode: 'duck',
};

export function loadProfile(): UserProfile {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) {
      return {
        ...DEFAULT_PROFILE,
        language: 'ar',
        targetLanguage: 'en',
      };
    }
    const parsed = JSON.parse(raw) as Partial<UserProfile>;
    return {
      name: typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name.trim().slice(0, 48) : DEFAULT_PROFILE.name,
      language: typeof parsed.language === 'string' ? parsed.language : DEFAULT_PROFILE.language,
      targetLanguage: typeof parsed.targetLanguage === 'string' ? parsed.targetLanguage : DEFAULT_PROFILE.targetLanguage,
      voice: parsed.voice ?? DEFAULT_PROFILE.voice,
      duckMode: parsed.duckMode ?? DEFAULT_PROFILE.duckMode,
    };
  } catch {
    return DEFAULT_PROFILE;
  }
}

export function saveProfile(profile: UserProfile): void {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadCallHistory(): CallHistoryRecord[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCallHistory(records: CallHistoryRecord[]): void {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(records.slice(0, 50)));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadCallsLastSeenAt(): number {
  try {
    const raw = localStorage.getItem(CALLS_LAST_SEEN_KEY);
    return raw ? Number(raw) || 0 : 0;
  } catch {
    return 0;
  }
}

export function saveCallsLastSeenAt(ts: number): void {
  try {
    localStorage.setItem(CALLS_LAST_SEEN_KEY, String(ts));
  } catch {}
}

export function isCallRecordMissed(record: CallHistoryRecord): boolean {
  if (record.outcome === 'missed') return true;
  if (record.outcome === 'completed') return false;
  return record.durationSec === 0 && record.transcripts.length === 0;
}

export function resolveAvatarUrl(url?: string): string {
  if (!url) return '';
  return url;
}

export function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let partA = '';
  let partB = '';
  for (let i = 0; i < 3; i++) {
    partA += chars[Math.floor(Math.random() * chars.length)];
    partB += chars[Math.floor(Math.random() * chars.length)];
  }
  return `${partA}-${partB}`;
}

export function formatDuration(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  const pad = (n: number) => n.toString().padStart(2, '0');
  if (hrs > 0) return `${hrs}:${pad(mins)}:${pad(secs)}`;
  return `${pad(mins)}:${pad(secs)}`;
}

export function formatClockTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatCallDate(timestamp: number): string {
  const date = new Date(timestamp);
  const now = new Date();
  const sameDay = date.toDateString() === now.toDateString();
  if (sameDay) {
    return `اليوم · ${formatClockTime(timestamp)}`;
  }
  return `${date.toLocaleDateString('ar-EG', { month: 'short', day: 'numeric' })} · ${formatClockTime(timestamp)}`;
}

export function formatArabicCallTime(timestamp: number): string {
  const d = new Date(timestamp);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  const timeStr = d.toLocaleTimeString('ar-EG', { hour: 'numeric', minute: '2-digit' });
  if (sameDay) {
    return `اليوم، ${timeStr}`;
  }
  const yesterday = new Date(now.getTime() - 86400000);
  if (d.toDateString() === yesterday.toDateString()) {
    return `أمس، ${timeStr}`;
  }
  return `${d.toLocaleDateString('ar-EG', { month: 'short', day: 'numeric' })}، ${timeStr}`;
}

export function getInviteUrl(roomId: string, mode: 'video' | 'audio' = 'video'): string {
  const cleanRoom = roomId.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 16);
  return `${getPublicAppUrl()}/room/${encodeURIComponent(cleanRoom)}?mode=${mode}`;
}
