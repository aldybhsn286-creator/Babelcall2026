import { NetworkSettings, SignalingProviderKind } from '../shared/types';
import { DEFAULT_RTC_CONFIG, DEFAULT_STUN_URLS } from '../config/rtcConfig';

const NETWORK_KEY = 'babelcall.network.v1';

export { DEFAULT_STUN_URLS };
export const DEFAULT_NETWORK_SETTINGS: NetworkSettings = { ...DEFAULT_RTC_CONFIG };

function normalizeSignalingMode(raw: unknown, demoFlag?: boolean): SignalingProviderKind {
  if (raw === 'local' || demoFlag === true) return 'local';
  if (raw === 'websocket') return 'websocket';
  if (raw === 'firebase' || raw === 'firestore' || raw === 'auto') return 'firebase';
  return DEFAULT_RTC_CONFIG.signalingMode;
}

export function loadNetworkSettings(): NetworkSettings {
  try {
    const raw = localStorage.getItem(NETWORK_KEY);
    if (!raw) return { ...DEFAULT_RTC_CONFIG };
    const parsed = JSON.parse(raw) as Partial<NetworkSettings>;
    const signalingMode = normalizeSignalingMode(parsed.signalingMode, parsed.demoMode);
    return {
      signalingMode,
      customWsUrl:
        typeof parsed.customWsUrl === 'string'
          ? parsed.customWsUrl.trim()
          : DEFAULT_RTC_CONFIG.customWsUrl,
      stunUrls:
        typeof parsed.stunUrls === 'string' && parsed.stunUrls.trim()
          ? parsed.stunUrls
          : DEFAULT_STUN_URLS,
      turnUrls:
        typeof parsed.turnUrls === 'string' ? parsed.turnUrls : DEFAULT_RTC_CONFIG.turnUrls,
      turnUsername:
        typeof parsed.turnUsername === 'string'
          ? parsed.turnUsername
          : DEFAULT_RTC_CONFIG.turnUsername,
      turnCredential:
        typeof parsed.turnCredential === 'string'
          ? parsed.turnCredential
          : DEFAULT_RTC_CONFIG.turnCredential,
      demoMode: signalingMode === 'local',
    };
  } catch {
    return { ...DEFAULT_RTC_CONFIG };
  }
}

export function saveNetworkSettings(settings: NetworkSettings): void {
  try {
    const normalized: NetworkSettings = {
      ...settings,
      demoMode: settings.signalingMode === 'local',
    };
    localStorage.setItem(NETWORK_KEY, JSON.stringify(normalized));
  } catch {
    // Ignore storage quota errors
  }
}

function parseIceUrlList(raw: string): string[] {
  return raw
    .split(/[\n,]+/)
    .map((line) => line.trim())
    .filter((line) => /^(stuns?|turns?):/i.test(line));
}

export function buildRtcConfiguration(settings: NetworkSettings): RTCConfiguration {
  const iceServers: RTCIceServer[] = [];

  const stunList = parseIceUrlList(settings.stunUrls || DEFAULT_STUN_URLS);
  if (stunList.length > 0) {
    iceServers.push({ urls: stunList });
  } else {
    iceServers.push({
      urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'],
    });
  }

  const turnList = parseIceUrlList(settings.turnUrls);
  if (turnList.length > 0) {
    const turnServer: RTCIceServer = { urls: turnList };
    if (settings.turnUsername.trim()) {
      turnServer.username = settings.turnUsername.trim();
    }
    if (settings.turnCredential.trim()) {
      turnServer.credential = settings.turnCredential.trim();
    }
    iceServers.push(turnServer);
  }

  return {
    iceServers,
    iceCandidatePoolSize: 6,
  };
}

export function hasTurnConfigured(settings: NetworkSettings): boolean {
  return parseIceUrlList(settings.turnUrls).length > 0;
}
