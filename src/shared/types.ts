export type CallMode = 'video' | 'audio' | 'solo';
export type SignalingProviderKind = 'auto' | 'websocket' | 'firebase' | 'local';
export type ActiveSignalingKind = 'websocket' | 'firebase' | 'none' | 'local';
export type TranslatePipelineStatus = 'idle' | 'connecting' | 'connected' | 'translating' | 'degraded' | 'error' | 'off' | 'listening' | 'speaking';
export type PresetVoice = 'mirror' | 'Zephyr' | 'Kore' | 'Puck' | 'Aoede' | 'Charon' | 'Fenrir';
export type DuckMode = 'duck' | 'mute' | 'off' | 'mix' | 'mute_original';
export type AboutAudience = 'everyone' | 'contacts';
export type DirectMessageKind = 'text' | 'image' | 'audio' | 'file' | 'video';
export type DirectMessageStatus = 'sent' | 'delivered' | 'read';

export type BeautyFilterPreset = 'off' | 'subtle' | 'glow' | 'smooth' | 'natural' | 'glam' | string;
export type CallPhase = 'idle' | 'ringing' | 'connecting' | 'connected' | 'ended' | 'waiting' | 'negotiating' | 'failed' | 'demo';
export type MediaPermissionState = 'idle' | 'prompt' | 'granted' | 'denied' | 'error' | 'unsupported' | 'requesting' | 'missing' | 'busy';
export type TranslatorMode = 'simultaneous' | 'push-to-talk' | 'bilingual' | 'off' | 'voice' | 'text';
export type VideoArOverlay = 'none' | 'glasses' | 'sunglasses' | 'ears' | 'crown' | 'hearts' | 'blush' | 'sparkles' | string;

export interface VideoFilterSettings {
  preset: BeautyFilterPreset;
  arOverlay: VideoArOverlay;
  zoom: number;
  maxFpsMode: boolean;
  lowFpsMode?: boolean;
  beauty?: BeautyFilterPreset;
  brightness?: number;
  contrast?: number;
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

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  sourceLang: string;
  text: string;
  translation?: string;
  translations?: Record<string, string>;
  timestamp: number;
  audio?: string;
}

export interface TranscriptEntry {
  id: string;
  peerId: string;
  speakerName: string;
  sourceLang: string;
  targetLang: string;
  originalText: string;
  translatedText: string;
  isFinal?: boolean;
  timestamp: number;
}

export interface DirectMessageReplyRef {
  id: string;
  senderUid: string;
  senderName: string;
  kind: DirectMessageKind;
  text: string;
}

export interface DirectMessageRecord {
  id: string;
  chatId: string;
  senderUid: string;
  senderName: string;
  kind: DirectMessageKind;
  text: string;
  translation: string;
  mediaName: string;
  mediaMime: string;
  mediaSize: number;
  mediaDataUrl: string;
  status: DirectMessageStatus;
  timestamp: number;
  localBlobKey?: string;
  autoTranslated?: boolean;
  deletedForAll?: boolean;
  forwarded?: boolean;
  replyTo?: DirectMessageReplyRef;
  reactions?: Record<string, string>;
}

export interface DirectChatSummary {
  chatId: string;
  peerUid: string;
  peerUsername: string;
  peerDisplayName: string;
  peerPhotoURL: string;
  peerLanguage?: string;
  peerPersonalRoomId?: string;
  peerLastSeen?: number;
  peerHideLastSeen?: boolean;
  lastMessageText: string;
  lastMessageKind: DirectMessageKind;
  lastMessageAt: number;
  lastSenderUid: string;
  lastMessageStatus?: DirectMessageStatus;
  unreadCount?: number;
  participantA?: string;
  participantB?: string;
  participantUids?: string[];
  typingUid?: string;
  typingAt?: number;
}

export interface PeerProfileInfo {
  uid: string;
  username: string;
  displayName: string;
  bio?: string;
  aboutDuration?: string;
  aboutAudience?: AboutAudience;
  links?: string;
  photoURL?: string;
  coverURL?: string;
  language?: string;
  personalRoomId?: string;
  lastSeen?: number;
  hideLastSeen?: boolean;
}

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

export function getLanguage(code: string): LanguageOption {
  const found = SUPPORTED_LANGUAGES.find((l) => l.code === code.toLowerCase());
  return found || SUPPORTED_LANGUAGES[0];
}

export const PRESET_VOICES: { id: PresetVoice; label: string; detail: string }[] = [
  { id: 'mirror', label: 'Mirror Speaker', detail: 'Preserves vocal timbre' },
  { id: 'Zephyr', label: 'Zephyr', detail: 'Balanced, clear' },
  { id: 'Kore', label: 'Kore', detail: 'Warm, articulate' },
  { id: 'Puck', label: 'Puck', detail: 'Bright, natural' },
  { id: 'Aoede', label: 'Aoede', detail: 'Smooth, resonant' },
  { id: 'Charon', label: 'Charon', detail: 'Deep, steady' },
  { id: 'Fenrir', label: 'Fenrir', detail: 'Robust, bold' },
];

export interface CallSummary {
  title: string;
  summary: string;
  keyPoints: string[];
  actionItems: string[];
}

export type CallDirection = 'incoming' | 'outgoing' | 'solo';
export type CallOutcome = 'completed' | 'missed';

export interface CallHistoryRecord {
  id: string;
  roomId: string;
  mode: CallMode | 'solo';
  peerUid?: string;
  peerUsername?: string;
  peerPhotoURL?: string;
  peerName: string;
  direction?: CallDirection;
  outcome?: CallOutcome;
  sourceLang: string;
  targetLang: string;
  durationSec: number;
  startedAt: number;
  transcripts: TranscriptEntry[];
  messages: ChatMessage[];
  summary?: CallSummary;
}

export interface CallLogGroup {
  key: string;
  peerUid?: string;
  peerUsername?: string;
  peerPhotoURL?: string;
  peerName: string;
  calls: CallHistoryRecord[];
  latest: CallHistoryRecord;
  totalCount: number;
  missedCount: number;
  completedCount: number;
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
