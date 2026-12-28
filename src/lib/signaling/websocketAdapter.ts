import { PeerState, ServerSignalMessage } from '../../shared/types';
import {
  SignalingAdapter,
  SignalingEvents,
  SignalingJoinParams,
  SignalingPeerPatch,
} from './types';

function resolveWebSocketEndpoint(customWsUrl: string): string {
  const trimmed = customWsUrl.trim();
  if (trimmed && /^wss?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws/signal`;
}

export class WebSocketSignalingAdapter implements SignalingAdapter {
  readonly kind = 'websocket' as const;

  private ws: WebSocket | null = null;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectAttempts = 0;
  private disposed = false;
  private currentState: SignalingJoinParams;

  constructor(
    private readonly joinParams: SignalingJoinParams,
    private readonly customWsUrl: string,
    private readonly events: SignalingEvents
  ) {
    this.currentState = { ...joinParams };
  }

  async connect(): Promise<void> {
    if (this.disposed) return;
    this.openSocket();
  }

  private openSocket(): void {
    if (this.disposed) return;
    this.clearTimers();

    const endpoint = resolveWebSocketEndpoint(this.customWsUrl);
    this.events.onStatus('connecting');

    let ws: WebSocket;
    try {
      ws = new WebSocket(endpoint);
    } catch (err) {
      this.events.onStatus('error', err instanceof Error ? err.message : 'Invalid WebSocket URL.');
      this.events.onError('Could not open signaling WebSocket.');
      return;
    }

    this.ws = ws;

    ws.onopen = () => {
      if (this.disposed || this.ws !== ws) return;
      this.reconnectAttempts = 0;
      this.events.onStatus('connected');
      this.sendRaw({
        type: 'room:join',
        roomId: this.currentState.roomId,
        peerId: this.currentState.peerId,
        uid: this.currentState.uid,
        name: this.currentState.name,
        language: this.currentState.language,
        mode: this.currentState.mode,
        muted: this.currentState.muted,
        videoEnabled: this.currentState.videoEnabled,
      });

      this.pingTimer = setInterval(() => {
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
          this.sendRaw({ type: 'ping' });
        }
      }, 20000);
    };

    ws.onmessage = (event) => {
      if (this.disposed || this.ws !== ws) return;
      let msg: ServerSignalMessage;
      try {
        msg = JSON.parse(event.data) as ServerSignalMessage;
      } catch {
        return;
      }

      if (msg.type === 'pong') return;
      if (msg.type === 'room:state') {
        this.events.onRoomState({
          peers: msg.peers,
          messages: msg.messages,
          transcripts: msg.transcripts,
        });
      } else if (msg.type === 'peer:joined') {
        this.events.onPeerJoined(msg.peer);
      } else if (msg.type === 'peer:updated') {
        this.events.onPeerUpdated(msg.peer);
      } else if (msg.type === 'peer:left') {
        this.events.onPeerLeft(msg.peerId);
      } else if (msg.type === 'rtc:offer') {
        this.events.onOffer(msg.fromPeerId, msg.sdp);
      } else if (msg.type === 'rtc:answer') {
        this.events.onAnswer(msg.fromPeerId, msg.sdp);
      } else if (msg.type === 'rtc:ice') {
        this.events.onIceCandidate(msg.fromPeerId, msg.candidate);
      } else if (msg.type === 'chat:message') {
        this.events.onChatMessage(msg.message);
      } else if (msg.type === 'chat:translation') {
        this.events.onChatTranslation(msg.messageId, msg.lang, msg.text);
      } else if (msg.type === 'transcript:entry') {
        this.events.onTranscriptEntry(msg.entry);
      } else if (msg.type === 'translated:audio') {
        this.events.onTranslatedAudio(msg.audio, msg.fromPeerId);
      } else if (msg.type === 'call:ended') {
        this.events.onCallEnded(msg.byPeerId, msg.byName);
      } else if (msg.type === 'error') {
        this.events.onError(msg.message);
      }
    };

    ws.onerror = () => {
      if (this.disposed || this.ws !== ws) return;
      this.events.onStatus('error', `WebSocket error reaching ${endpoint}`);
    };

    ws.onclose = () => {
      if (this.disposed || this.ws !== ws) return;
      this.clearTimers();
      this.ws = null;

      if (this.reconnectAttempts < 4) {
        const delayMs = Math.min(4000, 750 * Math.pow(2, this.reconnectAttempts));
        this.reconnectAttempts += 1;
        this.events.onStatus('connecting', `Reconnecting signaling (${this.reconnectAttempts}/4)…`);
        this.reconnectTimer = setTimeout(() => this.openSocket(), delayMs);
      } else {
        this.events.onStatus('disconnected', 'Signaling WebSocket closed.');
        this.events.onError(
          'Signaling server disconnected. Switch to Firestore signaling in Settings or rejoin the room.'
        );
      }
    };
  }

  private clearTimers(): void {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private sendRaw(payload: Record<string, unknown>): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify(payload));
      } catch {
        // Ignore transient send failures
      }
    }
  }

  updatePeer(patch: SignalingPeerPatch): void {
    this.currentState = { ...this.currentState, ...patch };
    this.sendRaw({ type: 'peer:update', ...patch });
  }

  sendOffer(targetPeer: PeerState, sdp: RTCSessionDescriptionInit): void {
    this.sendRaw({ type: 'rtc:offer', targetPeerId: targetPeer.peerId, sdp });
  }

  sendAnswer(targetPeer: PeerState, sdp: RTCSessionDescriptionInit): void {
    this.sendRaw({ type: 'rtc:answer', targetPeerId: targetPeer.peerId, sdp });
  }

  sendIceCandidate(targetPeer: PeerState, candidate: RTCIceCandidateInit): void {
    this.sendRaw({ type: 'rtc:ice', targetPeerId: targetPeer.peerId, candidate });
  }

  sendChat(text: string): void {
    this.sendRaw({ type: 'chat:send', text });
  }

  sendCallEnd(): void {
    this.sendRaw({ type: 'call:end' });
  }

  disconnect(): void {
    this.disposed = true;
    this.clearTimers();
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // Ignore
      }
      this.ws = null;
    }
  }
}
