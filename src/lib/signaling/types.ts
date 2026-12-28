import { CallMode, ChatMessage, PeerState, TranscriptEntry } from '../../shared/types';

export interface SignalingJoinParams {
  roomId: string;
  peerId: string;
  uid?: string;
  name: string;
  language: string;
  mode: CallMode;
  muted: boolean;
  videoEnabled: boolean;
}

export interface SignalingPeerPatch {
  name?: string;
  language?: string;
  muted?: boolean;
  videoEnabled?: boolean;
}

export interface SignalingEvents {
  onStatus: (state: 'connecting' | 'connected' | 'disconnected' | 'error', detail?: string) => void;
  onRoomState: (payload: {
    peers: PeerState[];
    messages: ChatMessage[];
    transcripts: TranscriptEntry[];
  }) => void;
  onPeerJoined: (peer: PeerState) => void;
  onPeerUpdated: (peer: PeerState) => void;
  onPeerLeft: (peerId: string) => void;
  onOffer: (fromPeerId: string, sdp: RTCSessionDescriptionInit) => void;
  onAnswer: (fromPeerId: string, sdp: RTCSessionDescriptionInit) => void;
  onIceCandidate: (fromPeerId: string, candidate: RTCIceCandidateInit) => void;
  onChatMessage: (message: ChatMessage) => void;
  onChatTranslation: (messageId: string, lang: string, text: string) => void;
  onTranscriptEntry: (entry: TranscriptEntry) => void;
  onTranslatedAudio: (audioBase64: string, fromPeerId: string) => void;
  onCallEnded: (byPeerId: string, byName: string) => void;
  onError: (message: string) => void;
}

export interface SignalingAdapter {
  readonly kind: 'firebase' | 'websocket';
  connect: () => Promise<void>;
  updatePeer: (patch: SignalingPeerPatch) => void;
  sendOffer: (targetPeer: PeerState, sdp: RTCSessionDescriptionInit) => void;
  sendAnswer: (targetPeer: PeerState, sdp: RTCSessionDescriptionInit) => void;
  sendIceCandidate: (targetPeer: PeerState, candidate: RTCIceCandidateInit) => void;
  sendChat: (text: string) => void;
  sendCallEnd: (remotePeer?: PeerState | null) => void;
  disconnect: () => void;
}
