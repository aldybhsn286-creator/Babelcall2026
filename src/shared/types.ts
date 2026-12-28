export type CallMode = 'video' | 'audio';

export type DuckMode = 'duck' | 'mute_original' | 'mix';

export type PresetVoice = 'mirror' | 'Zephyr' | 'Kore' | 'Puck' | 'Charon' | 'Fenrir';

export type SignalingProviderKind = 'local' | 'firebase' | 'websocket';

export type ActiveSignalingKind = 'firebase' | 'websocket' | 'local' | 'none';

export type CallPhase = 'idle' | 'waiting' | 'negotiating' | 'connected' | 'failed' | 'demo';

export type TranslatePipelineStatus =
  | 'off'
  | 'idle'
  | 'connecting'
  | 'listening'
  | 'translating'
  | 'speaking'
  | 'error';

export type MediaPermissionState =
  | 'idle'
  | 'requesting'
  | 'granted'
  | 'denied'
  | 'missing'
  | 'busy'
  | 'unsupported';

export type BeautyFilterPreset = 'off' | 'natural' | 'glow';

export type TranslatorMode = 'off' | 'voice' | 'text';

export interface NetworkSettings {
  signalingMode: SignalingProviderKind;
  customWsUrl: string;
  stunUrls: string;
  turnUrls: string;
  turnUsername: string;
  turnCredential: string;
  demoMode: boolean;
}

export interface RoomDocument {
  roomId: string;
  mode: CallMode;
  createdBy: string;
  active: boolean;
}

export interface RoomPeerDocument {
  peerId: string;
  roomId: string;
  uid: string;
  name: string;
  language: string;
  muted: boolean;
  videoEnabled: boolean;
  joinedAt: number;
}

export type RoomSignalType = 'rtc:offer' | 'rtc:answer' | 'rtc:ice' | 'call:end';

export interface RoomSignalDocument {
  id: string;
  roomId: string;
  type: RoomSignalType;
  fromPeerId: string;
  fromUid: string;
  fromName: string;
  targetPeerId: string;
  targetUid: string;
  sdpType: string;
  sdp: string;
  candidate: string;
  sdpMid: string;
  sdpMLineIndex: number;
}

export interface RoomMessageDocument {
  id: string;
  roomId: string;
  senderId: string;
  senderUid: string;
  senderName: string;
  sourceLang: string;
  text: string;
  timestamp: number;
}

export interface TrackStatus {
  present: boolean;
  enabled: boolean;
  readyState: string;
  muted: boolean;
}

export interface RtcDiagnostics {
  providerActive: ActiveSignalingKind;
  socketState: 'disconnected' | 'connecting' | 'connected' | 'error';
  signalingState: RTCSignalingState | 'closed' | 'none';
  iceGatheringState: RTCIceGatheringState | 'none';
  iceConnectionState: RTCIceConnectionState | 'none';
  peerConnectionState: RTCPeerConnectionState | 'none';
  dataChannelState: RTCDataChannelState | 'none';
  localAudio: TrackStatus;
  localVideo: TrackStatus;
  remoteAudio: TrackStatus;
  remoteVideo: TrackStatus;
  candidateTypes: string[];
  iceCandidateCount: number;
  selectedPairType: string;
  roomPeerCount: number;
  iceTimedOut: boolean;
  autoplayBlocked: boolean;
  translateStatus: TranslatePipelineStatus;
  translateDetail: string | null;
  lastError: string | null;
}

export interface LanguageOption {
  code: string;
  label: string;
  nativeLabel: string;
  dir: 'ltr' | 'rtl';
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: 'ar', label: 'Arabic', nativeLabel: 'العربية', dir: 'rtl' },
  { code: 'en', label: 'English', nativeLabel: 'English', dir: 'ltr' },
  { code: 'es', label: 'Spanish', nativeLabel: 'Español', dir: 'ltr' },
  { code: 'fr', label: 'French', nativeLabel: 'Français', dir: 'ltr' },
  { code: 'de', label: 'German', nativeLabel: 'Deutsch', dir: 'ltr' },
  { code: 'it', label: 'Italian', nativeLabel: 'Italiano', dir: 'ltr' },
  { code: 'pt', label: 'Portuguese', nativeLabel: 'Português', dir: 'ltr' },
  { code: 'tr', label: 'Turkish', nativeLabel: 'Türkçe', dir: 'ltr' },
  { code: 'ru', label: 'Russian', nativeLabel: 'Русский', dir: 'ltr' },
  { code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी', dir: 'ltr' },
  { code: 'ja', label: 'Japanese', nativeLabel: '日本語', dir: 'ltr' },
  { code: 'ko', label: 'Korean', nativeLabel: '한국어', dir: 'ltr' },
  { code: 'zh', label: 'Chinese', nativeLabel: '中文', dir: 'ltr' },
  { code: 'nl', label: 'Dutch', nativeLabel: 'Nederlands', dir: 'ltr' },
  { code: 'pl', label: 'Polish', nativeLabel: 'Polski', dir: 'ltr' },
  { code: 'ur', label: 'Urdu', nativeLabel: 'اردو', dir: 'rtl' },
];

export const PRESET_VOICES: { id: PresetVoice; label: string; detail: string }[] = [
  { id: 'mirror', label: 'Mirror Speaker', detail: 'Preserves vocal timbre' },
  { id: 'Zephyr', label: 'Zephyr', detail: 'Balanced, clear' },
  { id: 'Kore', label: 'Kore', detail: 'Warm, articulate' },
  { id: 'Puck', label: 'Puck', detail: 'Bright, natural' },
  { id: 'Charon', label: 'Charon', detail: 'Deep, calm' },
  { id: 'Fenrir', label: 'Fenrir', detail: 'Crisp, grounded' },
];

export function getLanguage(code: string): LanguageOption {
  return SUPPORTED_LANGUAGES.find((l) => l.code === code) ?? SUPPORTED_LANGUAGES[1];
}

export interface PeerState {
  peerId: string;
  uid?: string;
  name: string;
  language: string;
  muted: boolean;
  videoEnabled: boolean;
  joinedAt: number;
}

export interface TranscriptEntry {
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

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  sourceLang: string;
  text: string;
  translations: Record<string, string>;
  timestamp: number;
}

export interface CallSummary {
  title: string;
  summary: string;
  keyPoints: string[];
  actionItems: string[];
}

export interface CallHistoryRecord {
  id: string;
  roomId: string;
  mode: CallMode | 'solo';
  peerName: string;
  sourceLang: string;
  targetLang: string;
  durationSec: number;
  startedAt: number;
  transcripts: TranscriptEntry[];
  messages: ChatMessage[];
  summary?: CallSummary;
}

export interface UserProfile {
  name: string;
  language: string;
  targetLanguage: string;
  voice: PresetVoice;
  duckMode: DuckMode;
}

export type ServerSignalMessage =
  | {
      type: 'room:state';
      roomId: string;
      mode: CallMode;
      peers: PeerState[];
      messages: ChatMessage[];
      transcripts: TranscriptEntry[];
    }
  | { type: 'peer:joined'; peer: PeerState }
  | { type: 'peer:updated'; peer: PeerState }
  | { type: 'peer:left'; peerId: string }
  | { type: 'rtc:offer'; fromPeerId: string; sdp: RTCSessionDescriptionInit }
  | { type: 'rtc:answer'; fromPeerId: string; sdp: RTCSessionDescriptionInit }
  | { type: 'rtc:ice'; fromPeerId: string; candidate: RTCIceCandidateInit }
  | { type: 'chat:message'; message: ChatMessage }
  | { type: 'chat:translation'; messageId: string; lang: string; text: string }
  | { type: 'transcript:entry'; entry: TranscriptEntry }
  | {
      type: 'translated:audio';
      fromPeerId: string;
      fromName: string;
      sourceLang: string;
      targetLang: string;
      audio: string;
    }
  | { type: 'call:ended'; byPeerId: string; byName: string }
  | { type: 'pong' }
  | { type: 'error'; message: string };
