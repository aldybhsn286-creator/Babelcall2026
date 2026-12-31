import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActiveSignalingKind,
  BeautyFilterPreset,
  CallMode,
  CallPhase,
  CallSummary,
  ChatMessage,
  DuckMode,
  MediaPermissionState,
  NetworkSettings,
  PeerState,
  PresetVoice,
  RtcDiagnostics,
  TrackStatus,
  TranscriptEntry,
  TranslatePipelineStatus,
  TranslatorMode,
  VideoFilterSettings,
} from '../shared/types';
import {
  computeRmsLevel,
  downsampleToPcm16Base64,
  PcmPlaybackQueue,
} from '../utils/audio';
import {
  buildRtcConfiguration,
  hasTurnConfigured,
} from '../utils/networkConfig';
import { loadVideoFilterSettings, saveVideoFilterSettings } from '../utils/chatStorage';
import { OutgoingVideoFilterPipeline } from '../utils/videoFilters';
import { createSignalingAdapter, SignalingAdapter } from '../lib/signaling';

export type ActiveSessionMode = 'idle' | 'video' | 'audio' | 'solo';

export interface StartCallOptions {
  roomId: string;
  mode: CallMode | 'solo';
  name: string;
  uid?: string;
  sourceLang: string;
  targetLang: string;
  voice: PresetVoice;
  duckMode: DuckMode;
  networkSettings: NetworkSettings;
}

export interface CallSessionEndedPayload {
  roomId: string;
  mode: CallMode | 'solo';
  peerName: string;
  sourceLang: string;
  targetLang: string;
  durationSec: number;
  startedAt: number;
  transcripts: TranscriptEntry[];
  messages: ChatMessage[];
}

type TranslateDataMessage =
  | { kind: 'transcript'; entry: TranscriptEntry }
  | {
      kind: 'audio_chunk';
      chunkId: string;
      index: number;
      total: number;
      fromPeerId: string;
      fromName: string;
      sourceLang: string;
      targetLang: string;
      data: string;
    };

const ICE_TIMEOUT_MS = 10_000;
const DC_CHUNK_SIZE = 12_000;
const TRANSLATE_PING_MS = 20_000;

const EMPTY_TRACK: TrackStatus = {
  present: false,
  enabled: false,
  readyState: 'none',
  muted: false,
};

function createEmptyDiagnostics(providerActive: ActiveSignalingKind = 'none'): RtcDiagnostics {
  return {
    providerActive,
    socketState: 'disconnected',
    signalingState: 'none',
    iceGatheringState: 'none',
    iceConnectionState: 'none',
    peerConnectionState: 'none',
    dataChannelState: 'none',
    localAudio: { ...EMPTY_TRACK },
    localVideo: { ...EMPTY_TRACK },
    remoteAudio: { ...EMPTY_TRACK },
    remoteVideo: { ...EMPTY_TRACK },
    candidateTypes: [],
    iceCandidateCount: 0,
    selectedPairType: '—',
    roomPeerCount: 0,
    iceTimedOut: false,
    autoplayBlocked: false,
    translateStatus: 'off',
    translateDetail: null,
    lastError: null,
  };
}

function summarizeTrack(track?: MediaStreamTrack): TrackStatus {
  if (!track) return { ...EMPTY_TRACK };
  return {
    present: true,
    enabled: track.enabled,
    readyState: track.readyState,
    muted: track.muted,
  };
}

function makeClientPeerId(): string {
  return `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function wsUrl(path: string, params?: Record<string, string>): string {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const url = new URL(`${protocol}//${window.location.host}${path}`);
  if (params) {
    Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
  }
  return url.toString();
}

function classifyMediaError(
  err: unknown,
  kind: 'microphone' | 'camera' | 'microphone and camera'
): { state: MediaPermissionState; message: string } {
  const name = err instanceof DOMException || err instanceof Error ? err.name : '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return {
      state: 'denied',
      message: `${kind === 'camera' ? 'Camera' : 'Microphone'} permission denied (NotAllowedError). Allow access in your browser site settings or Android app permissions, then tap Retry Permissions.`,
    };
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return {
      state: 'missing',
      message: `No ${kind} device found (NotFoundError). Connect a ${kind} and tap Retry Permissions.`,
    };
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return {
      state: 'busy',
      message: `Your ${kind} is already in use by another app or tab (NotReadableError). Close other apps using it and tap Retry Permissions.`,
    };
  }
  if (name === 'SecurityError') {
    return {
      state: 'unsupported',
      message: `Browser blocked ${kind} access on this origin (SecurityError). Open HUMMi over HTTPS.`,
    };
  }
  const detail = err instanceof Error && err.message ? `: ${err.message}` : '.';
  return {
    state: 'denied',
    message: `Could not access ${kind}${detail}`,
  };
}

export function useCallSession(onCallEnded?: (payload: CallSessionEndedPayload) => void) {
  const [sessionMode, setSessionMode] = useState<ActiveSessionMode>('idle');
  const [callPhase, setCallPhase] = useState<CallPhase>('idle');
  const [roomId, setRoomId] = useState('');
  const [connectionState, setConnectionState] = useState<'disconnected' | 'connecting' | 'connected'>('disconnected');
  const [translateStatus, setTranslateStatus] = useState<TranslatePipelineStatus>('off');
  const [translateEnabled, setTranslateEnabled] = useState(true);
  const [translateError, setTranslateError] = useState<string | null>(null);
  const [mediaPermissionState, setMediaPermissionState] = useState<MediaPermissionState>('idle');
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [diagnostics, setDiagnostics] = useState<RtcDiagnostics>(() => createEmptyDiagnostics());

  const [muted, setMuted] = useState(false);
  const [videoEnabled, setVideoEnabled] = useState(true);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [videoFilterSettings, setVideoFilterSettingsState] = useState<VideoFilterSettings>(() =>
    loadVideoFilterSettings()
  );
  const [beautyFilter, setBeautyFilterState] = useState<BeautyFilterPreset>(
    () => loadVideoFilterSettings().preset
  );
  const [applyFilterToOutgoing, setApplyFilterToOutgoingState] = useState(true);
  const [audioOutputDevices, setAudioOutputDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedAudioOutputId, setSelectedAudioOutputId] = useState<string>('');
  const [bluetoothEnabled, setBluetoothEnabled] = useState(false);
  const [hasBluetoothDevice, setHasBluetoothDevice] = useState(false);
  const [audioRouteMode, setAudioRouteMode] = useState<'earpiece' | 'speaker' | 'bluetooth'>('speaker');
  const [translatorMode, setTranslatorModeState] = useState<TranslatorMode>('voice');
  const [sourceLang, setSourceLang] = useState('ar');
  const [targetLang, setTargetLang] = useState('en');
  const [voice, setVoice] = useState<PresetVoice>('mirror');
  const [duckMode, setDuckMode] = useState<DuckMode>('duck');
  const [displayName, setDisplayName] = useState('Caller');

  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [remoteVideoVersion, setRemoteVideoVersion] = useState(0);
  const [remotePeer, setRemotePeer] = useState<PeerState | null>(null);
  const [localMicLevel, setLocalMicLevel] = useState(0);
  const [isTranslatorSpeaking, setIsTranslatorSpeaking] = useState(false);
  const [durationSec, setDurationSec] = useState(0);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [transcripts, setTranscripts] = useState<TranscriptEntry[]>([]);
  const [liveCaption, setLiveCaption] = useState<TranscriptEntry | null>(null);
  const [summary, setSummary] = useState<CallSummary | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [callNotice, setCallNotice] = useState<string | null>(null);

  // Refs for race-free WebRTC & async callbacks
  const peerIdRef = useRef<string>(makeClientPeerId());
  const sessionModeRef = useRef<ActiveSessionMode>('idle');
  const roomIdRef = useRef('');
  const startedAtRef = useRef(0);
  const mutedRef = useRef(false);
  const facingModeRef = useRef<'user' | 'environment'>('user');
  const videoFilterSettingsRef = useRef<VideoFilterSettings>(loadVideoFilterSettings());
  const beautyFilterRef = useRef<BeautyFilterPreset>(videoFilterSettingsRef.current.preset);
  const applyFilterToOutgoingRef = useRef(true);
  const translatorModeRef = useRef<TranslatorMode>('voice');
  const translateEnabledRef = useRef(true);
  const translateStatusRef = useRef<TranslatePipelineStatus>('off');
  const sourceLangRef = useRef('ar');
  const targetLangRef = useRef('en');
  const userOverrodeTargetRef = useRef(false);
  const voiceRef = useRef<PresetVoice>('mirror');
  const displayNameRef = useRef('Caller');
  const remotePeerRef = useRef<PeerState | null>(null);
  const peersByIdRef = useRef<Map<string, PeerState>>(new Map());
  const transcriptsRef = useRef<TranscriptEntry[]>([]);
  const messagesRef = useRef<ChatMessage[]>([]);
  const durationRef = useRef(0);
  const onCallEndedRef = useRef(onCallEnded);
  const networkSettingsRef = useRef<NetworkSettings | null>(null);

  const signalingRef = useRef<SignalingAdapter | null>(null);
  const translateWsRef = useRef<WebSocket | null>(null);
  const translatePingRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const translatingRevertRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const dataChannelRef = useRef<RTCDataChannel | null>(null);
  const chunkAssembliesRef = useRef<Map<string, { parts: string[]; received: number; total: number }>>(new Map());
  const localStreamRef = useRef<MediaStream | null>(null);
  const rawVideoTrackRef = useRef<MediaStreamTrack | null>(null);
  const filterPipelineRef = useRef<OutgoingVideoFilterPipeline | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([]);
  const candidateTypesRef = useRef<Set<string>>(new Set());
  const iceCandidateCountRef = useRef(0);
  const makingOfferRef = useRef(false);
  const ignoreOfferRef = useRef(false);
  const isSettingRemoteAnswerPendingRef = useRef(false);
  const politeOfferTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const iceTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const statsIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const inputAudioCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const playbackRef = useRef<PcmPlaybackQueue | null>(null);
  const isSpeakingRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const levelTickRef = useRef(0);
  const demoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const remoteAudioBlockedRef = useRef(false);
  const playbackCtxBlockedRef = useRef(false);

  // Derived compatibility flag for existing UI pieces
  const translateState: 'off' | 'connecting' | 'ready' | 'error' =
    translateStatus === 'off' || translateStatus === 'idle'
      ? 'off'
      : translateStatus === 'connecting'
      ? 'connecting'
      : translateStatus === 'error'
      ? 'error'
      : 'ready';

  useEffect(() => {
    onCallEndedRef.current = onCallEnded;
  }, [onCallEnded]);

  useEffect(() => {
    transcriptsRef.current = transcripts;
  }, [transcripts]);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    durationRef.current = durationSec;
  }, [durationSec]);

  useEffect(() => {
    remotePeerRef.current = remotePeer;
  }, [remotePeer]);

  const patchDiagnostics = useCallback((partial: Partial<RtcDiagnostics>) => {
    setDiagnostics((prev) => ({ ...prev, ...partial }));
  }, []);

  const updateTranslatePipeline = useCallback(
    (status: TranslatePipelineStatus, detail: string | null = null) => {
      translateStatusRef.current = status;
      setTranslateStatus(status);
      if (status === 'error') {
        setTranslateError(detail);
      } else if (status !== 'off') {
        setTranslateError(null);
      }
      setDiagnostics((prev) => ({
        ...prev,
        translateStatus: status,
        translateDetail: detail,
      }));
    },
    []
  );

  const syncAutoplayFlag = useCallback(() => {
    const blocked = remoteAudioBlockedRef.current || playbackCtxBlockedRef.current;
    setDiagnostics((prev) => (prev.autoplayBlocked === blocked ? prev : { ...prev, autoplayBlocked: blocked }));
  }, []);

  const syncTrackDiagnostics = useCallback(() => {
    const local = localStreamRef.current;
    const remote = remoteStreamRef.current;
    const pc = pcRef.current;
    const dc = dataChannelRef.current;
    setDiagnostics((prev) => ({
      ...prev,
      signalingState: pc ? pc.signalingState : prev.signalingState === 'closed' ? 'closed' : 'none',
      iceGatheringState: pc ? pc.iceGatheringState : 'none',
      iceConnectionState: pc ? pc.iceConnectionState : 'none',
      peerConnectionState: pc ? pc.connectionState : 'none',
      dataChannelState: dc ? dc.readyState : 'none',
      localAudio: summarizeTrack(local?.getAudioTracks()[0]),
      localVideo: summarizeTrack(local?.getVideoTracks()[0]),
      remoteAudio: summarizeTrack(remote?.getAudioTracks()[0]),
      remoteVideo: summarizeTrack(remote?.getVideoTracks()[0]),
      candidateTypes: Array.from(candidateTypesRef.current),
      iceCandidateCount: iceCandidateCountRef.current,
    }));
  }, []);

  const clearIceTimeout = useCallback(() => {
    if (iceTimeoutRef.current) {
      clearTimeout(iceTimeoutRef.current);
      iceTimeoutRef.current = null;
    }
  }, []);

  const clearPoliteOfferTimer = useCallback(() => {
    if (politeOfferTimerRef.current) {
      clearTimeout(politeOfferTimerRef.current);
      politeOfferTimerRef.current = null;
    }
  }, []);

  const clearTranslatingRevert = useCallback(() => {
    if (translatingRevertRef.current) {
      clearTimeout(translatingRevertRef.current);
      translatingRevertRef.current = null;
    }
  }, []);

  const bumpTranslatingState = useCallback(() => {
    if (!translateEnabledRef.current) return;
    if (translateStatusRef.current === 'error' || translateStatusRef.current === 'off') return;
    if (!isSpeakingRef.current) {
      updateTranslatePipeline('translating', `${sourceLangRef.current.toUpperCase()} → ${targetLangRef.current.toUpperCase()}`);
    }
    clearTranslatingRevert();
    translatingRevertRef.current = setTimeout(() => {
      if (
        translateEnabledRef.current &&
        !isSpeakingRef.current &&
        translateWsRef.current?.readyState === WebSocket.OPEN &&
        translateStatusRef.current === 'translating'
      ) {
        updateTranslatePipeline(
          'listening',
          sourceLangRef.current === targetLangRef.current
            ? `Same language (${sourceLangRef.current.toUpperCase()}) — pick a different target language to translate`
            : `Listening (${sourceLangRef.current.toUpperCase()} → ${targetLangRef.current.toUpperCase()})`
        );
      }
    }, 2400);
  }, [clearTranslatingRevert, updateTranslatePipeline]);

  const buildIceFailureHint = useCallback(() => {
    const settings = networkSettingsRef.current;
    if (settings && hasTurnConfigured(settings)) {
      return 'ICE connection failed or timed out after 10 seconds. Verify your TURN URL, username, and credential in Network Settings, or check if a firewall blocks UDP/443.';
    }
    return 'ICE connection failed or timed out after 10 seconds. Direct peer-to-peer routing failed (likely symmetric NAT or mobile network). Open Network Settings and add TURN relay credentials.';
  }, []);

  const startIceTimeout = useCallback(() => {
    clearIceTimeout();
    iceTimeoutRef.current = setTimeout(() => {
      const pc = pcRef.current;
      if (!pc) return;
      const connected =
        pc.iceConnectionState === 'connected' ||
        pc.iceConnectionState === 'completed' ||
        pc.connectionState === 'connected';
      if (!connected) {
        const hint = buildIceFailureHint();
        setCallPhase('failed');
        setConnectionState('disconnected');
        patchDiagnostics({ iceTimedOut: true, lastError: hint });
        setCallNotice(hint);
      }
    }, ICE_TIMEOUT_MS);
  }, [buildIceFailureHint, clearIceTimeout, patchDiagnostics]);

  const stopStatsPolling = useCallback(() => {
    if (statsIntervalRef.current) {
      clearInterval(statsIntervalRef.current);
      statsIntervalRef.current = null;
    }
  }, []);

  const startStatsPolling = useCallback(() => {
    stopStatsPolling();
    statsIntervalRef.current = setInterval(async () => {
      const pc = pcRef.current;
      if (!pc || pc.signalingState === 'closed') return;
      try {
        const stats = await pc.getStats();
        let selectedType = '—';
        stats.forEach((report) => {
          if (report.type === 'candidate-pair' && report.state === 'succeeded' && report.nominated) {
            const localCand = stats.get(report.localCandidateId) as { candidateType?: string } | undefined;
            const remoteCand = stats.get(report.remoteCandidateId) as { candidateType?: string } | undefined;
            if (localCand?.candidateType || remoteCand?.candidateType) {
              selectedType = `${localCand?.candidateType || '?'} ↔ ${remoteCand?.candidateType || '?'}`;
            }
          }
        });
        const dc = dataChannelRef.current;
        setDiagnostics((prev) => ({
          ...prev,
          selectedPairType: selectedType,
          signalingState: pc.signalingState,
          iceGatheringState: pc.iceGatheringState,
          iceConnectionState: pc.iceConnectionState,
          peerConnectionState: pc.connectionState,
          dataChannelState: dc ? dc.readyState : 'none',
          localAudio: summarizeTrack(localStreamRef.current?.getAudioTracks()[0]),
          localVideo: summarizeTrack(localStreamRef.current?.getVideoTracks()[0]),
          remoteAudio: summarizeTrack(remoteStreamRef.current?.getAudioTracks()[0]),
          remoteVideo: summarizeTrack(remoteStreamRef.current?.getVideoTracks()[0]),
        }));
      } catch {
        // Ignore transient getStats errors
      }
    }, 1500);
  }, [stopStatsPolling]);

  const upsertTranscript = useCallback((entry: TranscriptEntry) => {
    if (!entry.isFinal) {
      setLiveCaption(entry);
    } else {
      setLiveCaption(null);
    }
    setTranscripts((prev) => {
      const idx = prev.findIndex((t) => t.id === entry.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = entry;
        return next;
      }
      return [...prev, entry].slice(-200);
    });
  }, []);

  const sendDataChannelJson = useCallback((payload: TranslateDataMessage): boolean => {
    const dc = dataChannelRef.current;
    if (!dc || dc.readyState !== 'open') return false;
    try {
      dc.send(JSON.stringify(payload));
      return true;
    } catch {
      return false;
    }
  }, []);

  const relayAudioOverDataChannel = useCallback(
    (
      chunkId: string,
      fromPeerId: string,
      fromName: string,
      sLang: string,
      tLang: string,
      base64Audio: string
    ) => {
      const dc = dataChannelRef.current;
      if (!dc || dc.readyState !== 'open' || !base64Audio) return;
      const total = Math.ceil(base64Audio.length / DC_CHUNK_SIZE);
      for (let i = 0; i < total; i++) {
        const slice = base64Audio.slice(i * DC_CHUNK_SIZE, (i + 1) * DC_CHUNK_SIZE);
        sendDataChannelJson({
          kind: 'audio_chunk',
          chunkId,
          index: i,
          total,
          fromPeerId,
          fromName,
          sourceLang: sLang,
          targetLang: tLang,
          data: slice,
        });
      }
    },
    [sendDataChannelJson]
  );

  const handleIncomingDataMessage = useCallback(
    (raw: string) => {
      let msg: TranslateDataMessage;
      try {
        msg = JSON.parse(raw) as TranslateDataMessage;
      } catch {
        return;
      }
      if (msg.kind === 'transcript' && msg.entry) {
        upsertTranscript(msg.entry);
        return;
      }
      if (msg.kind === 'audio_chunk' && msg.chunkId && typeof msg.data === 'string') {
        if (!translateEnabledRef.current || translatorModeRef.current !== 'voice') return;
        if (msg.total === 1) {
          playbackRef.current?.enqueueBase64Pcm(msg.data);
          return;
        }
        let assembly = chunkAssembliesRef.current.get(msg.chunkId);
        if (!assembly) {
          assembly = {
            parts: new Array<string>(msg.total),
            received: 0,
            total: msg.total,
          };
          chunkAssembliesRef.current.set(msg.chunkId, assembly);
          // Prevent unbounded memory growth if a packet drops
          if (chunkAssembliesRef.current.size > 40) {
            const oldestKey = chunkAssembliesRef.current.keys().next().value;
            if (oldestKey) chunkAssembliesRef.current.delete(oldestKey);
          }
        }
        if (assembly.parts[msg.index] === undefined) {
          assembly.parts[msg.index] = msg.data;
          assembly.received += 1;
        }
        if (assembly.received >= assembly.total) {
          const full = assembly.parts.join('');
          chunkAssembliesRef.current.delete(msg.chunkId);
          if (translatorModeRef.current === 'voice') {
            playbackRef.current?.enqueueBase64Pcm(full);
          }
        }
      }
    },
    [upsertTranscript]
  );

  const stopTranslatePing = useCallback(() => {
    if (translatePingRef.current) {
      clearInterval(translatePingRef.current);
      translatePingRef.current = null;
    }
  }, []);

  const closeTranslateSocket = useCallback(() => {
    stopTranslatePing();
    clearTranslatingRevert();
    if (translateWsRef.current) {
      try {
        translateWsRef.current.close();
      } catch {
        // Ignore
      }
      translateWsRef.current = null;
    }
    updateTranslatePipeline('off', null);
  }, [clearTranslatingRevert, stopTranslatePing, updateTranslatePipeline]);

  const openTranslateSocket = useCallback(
    (override?: { sourceLang?: string; targetLang?: string; voice?: PresetVoice }) => {
      if (!translateEnabledRef.current) {
        closeTranslateSocket();
        return;
      }
      if (sessionModeRef.current === 'idle') return;
      if (
        (networkSettingsRef.current?.signalingMode === 'local' ||
          networkSettingsRef.current?.demoMode) &&
        sessionModeRef.current !== 'solo'
      ) {
        updateTranslatePipeline('off', 'Disabled in Local/Demo mode');
        return;
      }

      const sLang = override?.sourceLang ?? sourceLangRef.current;
      const tLang = override?.targetLang ?? targetLangRef.current;
      const v = override?.voice ?? voiceRef.current;

      stopTranslatePing();
      clearTranslatingRevert();
      if (translateWsRef.current) {
        try {
          translateWsRef.current.close();
        } catch {
          // Ignore
        }
        translateWsRef.current = null;
      }

      // Guard 1: Wait for active microphone stream before opening Gemini Live
      if (!localStreamRef.current || localStreamRef.current.getAudioTracks().length === 0) {
        updateTranslatePipeline('idle', 'Waiting for microphone permission before translating.');
        return;
      }

      // Guard 2: Never open translation socket or show error when both languages match
      if (sLang === tLang) {
        updateTranslatePipeline(
          'idle',
          `Both languages are set to ${sLang.toUpperCase()} — pick a different "Translate to" language.`
        );
        return;
      }

      updateTranslatePipeline('connecting', `Connecting ${sLang.toUpperCase()} → ${tLang.toUpperCase()}…`);

      const mode = sessionModeRef.current === 'solo' ? 'solo' : 'room';
      let socket: WebSocket;
      try {
        socket = new WebSocket(
          wsUrl('/ws/translate', {
            mode,
            roomId: roomIdRef.current,
            peerId: peerIdRef.current,
            name: displayNameRef.current,
            sourceLang: sLang,
            targetLang: tLang,
            voice: v,
          })
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Live translation WebSocket failed to open.';
        updateTranslatePipeline('error', msg);
        return;
      }
      translateWsRef.current = socket;

      socket.onopen = () => {
        if (translateWsRef.current !== socket) return;
        stopTranslatePing();
        translatePingRef.current = setInterval(() => {
          if (socket.readyState === WebSocket.OPEN) {
            try {
              socket.send(JSON.stringify({ type: 'ping' }));
            } catch {
              // Ignore
            }
          }
        }, TRANSLATE_PING_MS);
      };

      socket.onmessage = (event) => {
        if (translateWsRef.current !== socket) return;
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(event.data);
        } catch {
          return;
        }
        if (msg.type === 'ready') {
          const sameLang = sLang === tLang;
          updateTranslatePipeline(
            'listening',
            sameLang
              ? `Same language (${sLang.toUpperCase()}) — pick a different target language`
              : `Listening (${sLang.toUpperCase()} → ${tLang.toUpperCase()})`
          );
        } else if (msg.type === 'audio' && typeof msg.audio === 'string') {
          if (!translateEnabledRef.current) return;
          if (sessionModeRef.current === 'solo') {
            if (translatorModeRef.current === 'voice') {
              playbackRef.current?.enqueueBase64Pcm(msg.audio);
            }
          } else {
            const chunkId =
              typeof msg.chunkId === 'string'
                ? msg.chunkId
                : `${peerIdRef.current}_${Date.now().toString(36)}`;
            relayAudioOverDataChannel(
              chunkId,
              peerIdRef.current,
              displayNameRef.current,
              sLang,
              tLang,
              msg.audio
            );
            bumpTranslatingState();
          }
        } else if (msg.type === 'transcript' && msg.entry) {
          const entry = msg.entry as TranscriptEntry;
          upsertTranscript(entry);
          if (sessionModeRef.current !== 'solo') {
            sendDataChannelJson({ kind: 'transcript', entry });
          }
          bumpTranslatingState();
        } else if (msg.type === 'interrupted') {
          if (sessionModeRef.current === 'solo') {
            playbackRef.current?.clear();
          }
        } else if (msg.type === 'error') {
          updateTranslatePipeline('error', String(msg.message || 'Live translation stream error.'));
        } else if (msg.type === 'closed') {
          const code = typeof msg.code === 'number' ? msg.code : 1000;
          const reason = typeof msg.reason === 'string' && msg.reason ? msg.reason : 'Translation session closed';
          if (code !== 1000 && translateEnabledRef.current) {
            updateTranslatePipeline('error', `${reason} (code ${code})`);
          } else {
            updateTranslatePipeline('off', reason);
          }
        }
      };

      socket.onerror = () => {
        if (translateWsRef.current !== socket) return;
        updateTranslatePipeline('error', 'Translation WebSocket error — WebRTC call continues normally.');
      };

      socket.onclose = (ev) => {
        if (translateWsRef.current !== socket) return;
        stopTranslatePing();
        translateWsRef.current = null;
        if (translateStatusRef.current === 'error') return;
        if (!translateEnabledRef.current || sessionModeRef.current === 'idle') {
          updateTranslatePipeline('off', null);
        } else {
          const detail = ev.reason
            ? `Disconnected: ${ev.reason}`
            : `Translator disconnected (code ${ev.code || 1006})`;
          updateTranslatePipeline('error', detail);
        }
      };
    },
    [
      bumpTranslatingState,
      clearTranslatingRevert,
      closeTranslateSocket,
      relayAudioOverDataChannel,
      sendDataChannelJson,
      stopTranslatePing,
      updateTranslatePipeline,
      upsertTranscript,
    ]
  );

  const closePeerConnection = useCallback(() => {
    clearIceTimeout();
    clearPoliteOfferTimer();
    stopStatsPolling();
    pendingIceRef.current = [];
    chunkAssembliesRef.current.clear();
    candidateTypesRef.current.clear();
    iceCandidateCountRef.current = 0;
    makingOfferRef.current = false;
    ignoreOfferRef.current = false;
    isSettingRemoteAnswerPendingRef.current = false;

    if (dataChannelRef.current) {
      try {
        dataChannelRef.current.onopen = null;
        dataChannelRef.current.onclose = null;
        dataChannelRef.current.onerror = null;
        dataChannelRef.current.onmessage = null;
        dataChannelRef.current.close();
      } catch {
        // Ignore
      }
      dataChannelRef.current = null;
    }

    if (pcRef.current) {
      try {
        pcRef.current.onicecandidate = null;
        pcRef.current.ontrack = null;
        pcRef.current.oniceconnectionstatechange = null;
        pcRef.current.onicegatheringstatechange = null;
        pcRef.current.onsignalingstatechange = null;
        pcRef.current.onconnectionstatechange = null;
        pcRef.current.onnegotiationneeded = null;
        pcRef.current.close();
      } catch {
        // Ignore
      }
      pcRef.current = null;
    }
    remoteStreamRef.current = null;
    setRemoteStream(null);
    setRemoteVideoVersion((v) => v + 1);
    setDiagnostics((prev) => ({
      ...prev,
      signalingState: 'none',
      iceGatheringState: 'none',
      iceConnectionState: 'none',
      peerConnectionState: 'none',
      dataChannelState: 'none',
      remoteAudio: { ...EMPTY_TRACK },
      remoteVideo: { ...EMPTY_TRACK },
      candidateTypes: [],
      iceCandidateCount: 0,
      selectedPairType: '—',
      iceTimedOut: false,
    }));
  }, [clearIceTimeout, clearPoliteOfferTimer, stopStatsPolling]);

  const flushPendingIce = useCallback(async (pc: RTCPeerConnection) => {
    if (!pc.remoteDescription) return;
    const queued = pendingIceRef.current.splice(0, pendingIceRef.current.length);
    for (const candidate of queued) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch {
        // Ignore stale or duplicate candidate
      }
    }
  }, []);

  const ensurePeerConnection = useCallback(
    (targetPeer: PeerState) => {
      if (pcRef.current && pcRef.current.signalingState !== 'closed') {
        return pcRef.current;
      }

      const settings = networkSettingsRef.current;
      const rtcConfig = settings
        ? buildRtcConfiguration(settings)
        : {
            iceServers: [
              { urls: 'stun:stun.l.google.com:19302' },
              { urls: 'stun:stun1.l.google.com:19302' },
            ],
            iceCandidatePoolSize: 6,
          };

      const pc = new RTCPeerConnection(rtcConfig);
      pcRef.current = pc;
      candidateTypesRef.current.clear();
      iceCandidateCountRef.current = 0;

      // Dedicated remote MediaStream container (never overwritten by local self-view)
      const remoteMedia = new MediaStream();
      remoteStreamRef.current = remoteMedia;
      setRemoteStream(remoteMedia);

      // Negotiated DataChannel (id: 0) guarantees both peers share the exact same low-latency
      // translation relay channel across Firebase AND WebSocket signaling modes without race conditions.
      try {
        const dc = pc.createDataChannel('babel-translate', {
          ordered: true,
          negotiated: true,
          id: 0,
        });
        dataChannelRef.current = dc;
        dc.onopen = () => syncTrackDiagnostics();
        dc.onclose = () => syncTrackDiagnostics();
        dc.onerror = () => syncTrackDiagnostics();
        dc.onmessage = (ev) => {
          if (typeof ev.data === 'string') {
            handleIncomingDataMessage(ev.data);
          }
        };
      } catch {
        // DataChannel creation fallback
      }

      // Explicitly add local audio & video tracks before negotiation begins
      const stream = localStreamRef.current;
      let hasLocalAudio = false;
      let hasLocalVideo = false;
      if (stream) {
        for (const track of stream.getTracks()) {
          const sender = pc.addTrack(track, stream);
          if (track.kind === 'audio') hasLocalAudio = true;
          if (track.kind === 'video') {
            hasLocalVideo = true;
            try {
              const params = sender.getParameters();
              if (params.encodings && params.encodings.length > 0) {
                params.encodings[0].maxBitrate = 900_000;
                params.encodings[0].maxFramerate = 24;
                params.degradationPreference = 'balanced';
                void sender.setParameters(params).catch(() => {});
              }
            } catch {
              // Ignore on browsers that don't expose setParameters before negotiation
            }
          }
        }
      }

      // Ensure receive-only transceivers exist so callers still receive peer video/audio even if local device access was denied
      try {
        if (!hasLocalAudio) {
          pc.addTransceiver('audio', { direction: 'recvonly' });
        }
        if (sessionModeRef.current === 'video' && !hasLocalVideo) {
          pc.addTransceiver('video', { direction: 'recvonly' });
        }
      } catch {
        // Older browsers may reject addTransceiver
      }

      // Note: Negotiation is intentionally driven via initiateNegotiation() (single-source)
      // instead of onnegotiationneeded to prevent startup SDP glare on both peers.
      pc.onicecandidate = (event) => {
        if (event.candidate) {
          iceCandidateCountRef.current += 1;
          if (event.candidate.type) {
            candidateTypesRef.current.add(event.candidate.type);
          }
          const activeTarget = remotePeerRef.current ?? targetPeer;
          signalingRef.current?.sendIceCandidate(activeTarget, event.candidate.toJSON());
          syncTrackDiagnostics();
        }
      };

      pc.onicegatheringstatechange = () => syncTrackDiagnostics();
      pc.onsignalingstatechange = () => syncTrackDiagnostics();

      pc.oniceconnectionstatechange = () => {
        const state = pc.iceConnectionState;
        syncTrackDiagnostics();
        if (state === 'connected' || state === 'completed') {
          clearIceTimeout();
          clearPoliteOfferTimer();
          setConnectionState('connected');
          setCallPhase('connected');
          setCallNotice(null);
          patchDiagnostics({ iceTimedOut: false, lastError: null });
        } else if (state === 'checking' || state === 'new') {
          if (remotePeerRef.current) {
            setCallPhase('negotiating');
          }
        } else if (state === 'disconnected') {
          setCallPhase('negotiating');
          startIceTimeout();
        } else if (state === 'failed') {
          const hint = buildIceFailureHint();
          setCallPhase('failed');
          setConnectionState('disconnected');
          patchDiagnostics({ lastError: hint });
          setCallNotice(hint);
        }
      };

      pc.onconnectionstatechange = () => {
        const state = pc.connectionState;
        syncTrackDiagnostics();
        if (state === 'connected') {
          clearIceTimeout();
          clearPoliteOfferTimer();
          setConnectionState('connected');
          setCallPhase('connected');
          patchDiagnostics({ iceTimedOut: false, lastError: null });
        } else if (state === 'failed') {
          const hint = buildIceFailureHint();
          setCallPhase('failed');
          setConnectionState('disconnected');
          patchDiagnostics({ lastError: hint });
          setCallNotice(hint);
        }
      };

      pc.ontrack = (event) => {
        const current = remoteStreamRef.current ?? new MediaStream();
        if (!current.getTracks().some((t) => t.id === event.track.id)) {
          current.addTrack(event.track);
        }

        // Also pull any sibling tracks attached to event.streams[0]
        const incomingStream = event.streams?.[0];
        if (incomingStream) {
          for (const t of incomingStream.getTracks()) {
            if (!current.getTracks().some((existing) => existing.id === t.id)) {
              current.addTrack(t);
            }
          }
        }

        const refreshRemoteStream = () => {
          const base = remoteStreamRef.current ?? current;
          const cloned = new MediaStream(base.getTracks());
          remoteStreamRef.current = cloned;
          setRemoteStream(cloned);
          setRemoteVideoVersion((v) => v + 1);
          syncTrackDiagnostics();
        };

        // Upgrade call layout cleanly to video when remote peer turns on camera during an audio call
        if (event.track.kind === 'video' && sessionModeRef.current === 'audio') {
          sessionModeRef.current = 'video';
          setSessionMode('video');
        }

        event.track.onmute = refreshRemoteStream;
        event.track.onunmute = refreshRemoteStream;
        event.track.onended = refreshRemoteStream;

        refreshRemoteStream();
      };

      startStatsPolling();
      startIceTimeout();
      syncTrackDiagnostics();

      return pc;
    },
    [
      buildIceFailureHint,
      clearIceTimeout,
      clearPoliteOfferTimer,
      handleIncomingDataMessage,
      patchDiagnostics,
      startIceTimeout,
      startStatsPolling,
      syncTrackDiagnostics,
    ]
  );

  const initiateNegotiation = useCallback(
    async (targetPeer: PeerState, iceRestart = false) => {
      const pc = ensurePeerConnection(targetPeer);
      if (!signalingRef.current) return;
      if (makingOfferRef.current) return;
      if (!iceRestart && pc.signalingState !== 'stable') return;
      try {
        makingOfferRef.current = true;
        const offer = await pc.createOffer(iceRestart ? { iceRestart: true } : undefined);
        // Re-check signaling state after async createOffer to avoid glare
        if (!iceRestart && pc.signalingState !== 'stable') return;
        await pc.setLocalDescription(offer);
        if (pc.localDescription) {
          signalingRef.current.sendOffer(targetPeer, pc.localDescription);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Offer creation failed.';
        patchDiagnostics({ lastError: msg });
        setCallNotice(msg);
      } finally {
        makingOfferRef.current = false;
      }
    },
    [ensurePeerConnection, patchDiagnostics]
  );

  const retryIce = useCallback(async () => {
    const target = remotePeerRef.current;
    if (!target) return;
    setCallNotice('Restarting ICE connection…');
    setCallPhase('negotiating');
    patchDiagnostics({ iceTimedOut: false, lastError: null });
    startIceTimeout();
    await initiateNegotiation(target, true);
  }, [initiateNegotiation, patchDiagnostics, startIceTimeout]);

  const stopAudioPipeline = useCallback(() => {
    if (processorRef.current) {
      try {
        processorRef.current.onaudioprocess = null;
        processorRef.current.disconnect();
      } catch {
        // Ignore
      }
      processorRef.current = null;
    }
    if (inputAudioCtxRef.current) {
      inputAudioCtxRef.current.close().catch(() => {});
      inputAudioCtxRef.current = null;
    }
    setLocalMicLevel(0);
  }, []);

  const startAudioCapturePipeline = useCallback(
    (stream: MediaStream) => {
      stopAudioPipeline();
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      inputAudioCtxRef.current = ctx;

      // Explicitly resume AudioContext so mobile Chrome/Safari actually run onaudioprocess
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {
          playbackCtxBlockedRef.current = true;
          syncAutoplayFlag();
        });
      }

      const source = ctx.createMediaStreamSource(stream);
      const processor = ctx.createScriptProcessor(4096, 1, 1);
      processorRef.current = processor;

      const zeroGain = ctx.createGain();
      zeroGain.gain.value = 0;

      source.connect(processor);
      processor.connect(zeroGain);
      zeroGain.connect(ctx.destination);

      processor.onaudioprocess = (event) => {
        const samples = event.inputBuffer.getChannelData(0);

        const now = performance.now();
        if (now - levelTickRef.current > 95) {
          levelTickRef.current = now;
          setLocalMicLevel(mutedRef.current ? 0 : computeRmsLevel(samples));
        }

        if (mutedRef.current || !translateEnabledRef.current) return;
        const ws = translateWsRef.current;
        if (!ws || ws.readyState !== WebSocket.OPEN) return;

        const base64 = downsampleToPcm16Base64(samples, ctx.sampleRate, 16000);
        ws.send(JSON.stringify({ audio: base64 }));
      };
    },
    [stopAudioPipeline, syncAutoplayFlag]
  );

  const cleanupAll = useCallback(() => {
    if (demoTimerRef.current) {
      clearTimeout(demoTimerRef.current);
      demoTimerRef.current = null;
    }
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    stopAudioPipeline();
    closeTranslateSocket();
    closePeerConnection();
    if (signalingRef.current) {
      signalingRef.current.disconnect();
      signalingRef.current = null;
    }
    peersByIdRef.current.clear();
    if (filterPipelineRef.current) {
      filterPipelineRef.current.dispose();
      filterPipelineRef.current = null;
    }
    rawVideoTrackRef.current = null;
    if (localStreamRef.current) {
      for (const track of localStreamRef.current.getTracks()) {
        track.stop();
      }
      localStreamRef.current = null;
    }
    playbackRef.current?.clear();
    isSpeakingRef.current = false;
    remoteAudioBlockedRef.current = false;
    playbackCtxBlockedRef.current = false;
    userOverrodeTargetRef.current = false;
    remotePeerRef.current = null;
    remoteStreamRef.current = null;
    pendingIceRef.current = [];
    makingOfferRef.current = false;
    ignoreOfferRef.current = false;
    isSettingRemoteAnswerPendingRef.current = false;
    setLocalStream(null);
    setRemoteStream(null);
    setRemotePeer(null);
    setIsTranslatorSpeaking(false);
    setConnectionState('disconnected');
    setCallPhase('idle');
    updateTranslatePipeline('off', null);
    setDiagnostics(createEmptyDiagnostics('none'));
  }, [closePeerConnection, closeTranslateSocket, stopAudioPipeline, updateTranslatePipeline]);

  const startCall = useCallback(
    async (opts: StartCallOptions) => {
      cleanupAll();
      setMediaError(null);
      setTranslateError(null);
      setCallNotice(null);
      setSummary(null);
      setMessages([]);
      setTranscripts([]);
      setLiveCaption(null);
      setDurationSec(0);

      networkSettingsRef.current = opts.networkSettings;
      sessionModeRef.current = opts.mode;
      roomIdRef.current = opts.roomId;
      sourceLangRef.current = opts.sourceLang;
      targetLangRef.current = opts.targetLang;
      userOverrodeTargetRef.current = false;
      voiceRef.current = opts.voice;
      displayNameRef.current = opts.name;
      mutedRef.current = false;
      facingModeRef.current = 'user';
      translatorModeRef.current = 'voice';
      translateEnabledRef.current = true;
      startedAtRef.current = Date.now();

      setSessionMode(opts.mode);
      setRoomId(opts.roomId);
      setSourceLang(opts.sourceLang);
      setTargetLang(opts.targetLang);
      setVoice(opts.voice);
      setDuckMode(opts.duckMode);
      setDisplayName(opts.name);
      setMuted(false);
      setFacingMode('user');
      setTranslatorModeState('voice');
      setTranslateEnabled(true);
      setVideoEnabled(opts.mode === 'video');
      setConnectionState('connecting');
      setCallPhase(opts.mode === 'solo' ? 'connected' : 'waiting');

      if (!playbackRef.current) {
        playbackRef.current = new PcmPlaybackQueue(
          (speaking) => {
            isSpeakingRef.current = speaking;
            setIsTranslatorSpeaking(speaking);
            if (speaking) {
              updateTranslatePipeline('speaking', 'Playing translated voice');
            } else if (
              translateEnabledRef.current &&
              translateWsRef.current?.readyState === WebSocket.OPEN
            ) {
              updateTranslatePipeline(
                'listening',
                sourceLangRef.current === targetLangRef.current
                  ? `Same language (${sourceLangRef.current.toUpperCase()}) — pick a different target language`
                  : `Listening (${sourceLangRef.current.toUpperCase()} → ${targetLangRef.current.toUpperCase()})`
              );
            }
          },
          (ctxState) => {
            playbackCtxBlockedRef.current = ctxState === 'suspended';
            syncAutoplayFlag();
          }
        );
      }
      void playbackRef.current.unlock().then((ok) => {
        if (!ok) {
          playbackCtxBlockedRef.current = true;
          syncAutoplayFlag();
        }
      });

      // Request camera/mic permissions gracefully
      let stream: MediaStream | null = null;
      const wantVideo = opts.mode === 'video';
      setMediaPermissionState('requesting');

      if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
        setMediaPermissionState('unsupported');
        setMediaError(
          'Camera and microphone API is unavailable in this browser context. Open HUMMi over HTTPS in Chrome, Safari, or Edge.'
        );
      } else {
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
            video: wantVideo
              ? {
                  width: { ideal: 640, max: 1280 },
                  height: { ideal: 480, max: 720 },
                  frameRate: { ideal: 24, max: 30 },
                  facingMode: 'user',
                }
              : false,
          });
          setMediaPermissionState('granted');
        } catch (err) {
          if (wantVideo) {
            try {
              stream = await navigator.mediaDevices.getUserMedia({
                audio: {
                  echoCancellation: true,
                  noiseSuppression: true,
                  autoGainControl: true,
                },
                video: false,
              });
              setVideoEnabled(false);
              setMediaPermissionState('granted');
              const camIssue = classifyMediaError(err, 'camera');
              setMediaError(`${camIssue.message.replace(/tap Retry Permissions\./i, 'toggle Camera on later.')} Continuing with audio only.`);
            } catch (audioErr) {
              const micIssue = classifyMediaError(audioErr, 'microphone and camera');
              setMediaPermissionState(micIssue.state);
              setMediaError(micIssue.message);
            }
          } else {
            const micIssue = classifyMediaError(err, 'microphone');
            setMediaPermissionState(micIssue.state);
            setMediaError(micIssue.message);
          }
        }
      }

      if (stream) {
        localStreamRef.current = stream;
        rawVideoTrackRef.current = stream.getVideoTracks()[0] ?? null;
        setLocalStream(stream);
        startAudioCapturePipeline(stream);
      } else {
        updateTranslatePipeline('idle', 'Waiting for microphone permission before translating.');
      }

      timerRef.current = setInterval(() => {
        setDurationSec((s) => s + 1);
      }, 1000);

      // Solo Interpreter Booth connects strictly to /ws/translate
      if (opts.mode === 'solo') {
        setConnectionState('connected');
        setCallPhase('connected');
        setDiagnostics({
          ...createEmptyDiagnostics('websocket'),
          socketState: 'connected',
          localAudio: summarizeTrack(stream?.getAudioTracks()[0]),
          localVideo: summarizeTrack(stream?.getVideoTracks()[0]),
        });
        if (stream) {
          openTranslateSocket({
            sourceLang: opts.sourceLang,
            targetLang: opts.targetLang,
            voice: opts.voice,
          });
        }
        return;
      }

      // Isolated explicit Local/Demo Mode (never enabled silently)
      if (opts.networkSettings.signalingMode === 'local' || opts.networkSettings.demoMode) {
        setConnectionState('connected');
        setCallPhase('demo');
        setDiagnostics({
          ...createEmptyDiagnostics('local'),
          socketState: 'connected',
          localAudio: summarizeTrack(stream?.getAudioTracks()[0]),
          localVideo: summarizeTrack(stream?.getVideoTracks()[0]),
          roomPeerCount: 2,
          translateStatus: 'off',
          translateDetail: 'Disabled in Local/Demo mode',
        });
        demoTimerRef.current = setTimeout(() => {
          setRemotePeer({
            peerId: 'demo_peer',
            name: 'Demo Caller (Simulated)',
            language: opts.targetLang,
            muted: false,
            videoEnabled: opts.mode === 'video',
            joinedAt: Date.now(),
          });
          setCallNotice(
            'Local/Demo mode is active — switch to Firebase or WebSocket in Settings for real 2-device calls.'
          );
        }, 600);
        return;
      }

      // Real multi-user signaling (Firestore or WebSocket)
      const handlePeerActivated = (other: PeerState) => {
        peersByIdRef.current.set(other.peerId, other);
        remotePeerRef.current = other;
        setRemotePeer(other);
        setCallPhase((prev) => (prev === 'connected' ? 'connected' : 'negotiating'));
        patchDiagnostics({
          roomPeerCount: Math.max(2, peersByIdRef.current.size + 1),
          iceTimedOut: false,
        });

        if (
          !userOverrodeTargetRef.current &&
          other.language &&
          other.language !== targetLangRef.current
        ) {
          targetLangRef.current = other.language;
          setTargetLang(other.language);
          if (localStreamRef.current) {
            openTranslateSocket({ targetLang: other.language });
          }
        }

        const pc = ensurePeerConnection(other);
        const isInitiator = peerIdRef.current < other.peerId;
        clearPoliteOfferTimer();

        if (isInitiator) {
          void initiateNegotiation(other, false);
        } else {
          // Safety net: if the designated initiator hasn't delivered an offer within 2.8s, politely send one
          politeOfferTimerRef.current = setTimeout(() => {
            const activePc = pcRef.current;
            if (
              activePc &&
              activePc.signalingState === 'stable' &&
              !activePc.remoteDescription &&
              remotePeerRef.current?.peerId === other.peerId
            ) {
              void initiateNegotiation(other, false);
            }
          }, 2800);
        }
        void pc;
      };

      const adapter = createSignalingAdapter(
        opts.networkSettings,
        {
          roomId: opts.roomId,
          peerId: peerIdRef.current,
          uid: opts.uid,
          name: opts.name,
          language: opts.sourceLang,
          mode: opts.mode,
          muted: false,
          videoEnabled: wantVideo && Boolean(stream?.getVideoTracks().length),
        },
        {
          onStatus: (state, detail) => {
            patchDiagnostics({
              socketState: state,
              ...(detail && state === 'error' ? { lastError: detail } : {}),
            });
            if (state === 'connected') {
              setConnectionState('connected');
              if (localStreamRef.current && translateWsRef.current === null) {
                openTranslateSocket({
                  sourceLang: sourceLangRef.current,
                  targetLang: targetLangRef.current,
                  voice: voiceRef.current,
                });
              }
            } else if (state === 'error' || state === 'disconnected') {
              setConnectionState('disconnected');
              if (detail) setCallNotice(detail);
            } else {
              setConnectionState('connecting');
            }
          },
          onRoomState: ({ peers, messages: initMsgs, transcripts: initTrans }) => {
            if (initMsgs.length > 0) setMessages(initMsgs);
            if (initTrans.length > 0) setTranscripts(initTrans);

            peersByIdRef.current.clear();
            for (const p of peers) {
              if (p.peerId !== peerIdRef.current) {
                peersByIdRef.current.set(p.peerId, p);
              }
            }
            patchDiagnostics({ roomPeerCount: peersByIdRef.current.size + 1 });

            const other = Array.from(peersByIdRef.current.values())[0] ?? null;
            if (other) {
              handlePeerActivated(other);
            } else {
              setCallPhase('waiting');
            }
          },
          onPeerJoined: (peer) => {
            if (peer.peerId === peerIdRef.current) return;
            setCallNotice(`${peer.name} joined the room — negotiating media…`);
            handlePeerActivated(peer);
          },
          onPeerUpdated: (peer) => {
            if (peer.peerId === peerIdRef.current) return;
            peersByIdRef.current.set(peer.peerId, peer);
            setRemotePeer(peer);
            remotePeerRef.current = peer;
            if (peer.videoEnabled && sessionModeRef.current === 'audio') {
              sessionModeRef.current = 'video';
              setSessionMode('video');
            }
            setRemoteVideoVersion((v) => v + 1);
            syncTrackDiagnostics();
            if (
              !userOverrodeTargetRef.current &&
              peer.language &&
              peer.language !== targetLangRef.current
            ) {
              targetLangRef.current = peer.language;
              setTargetLang(peer.language);
              if (localStreamRef.current) {
                openTranslateSocket({ targetLang: peer.language });
              }
            }
          },
          onPeerLeft: (leftPeerId) => {
            peersByIdRef.current.delete(leftPeerId);
            patchDiagnostics({ roomPeerCount: peersByIdRef.current.size + 1 });
            if (remotePeerRef.current?.peerId === leftPeerId) {
              const endedName = remotePeerRef.current.name;
              const wasConnected =
                durationRef.current > 0 ||
                pcRef.current?.connectionState === 'connected' ||
                pcRef.current?.iceConnectionState === 'connected';
              setRemotePeer(null);
              remotePeerRef.current = null;
              closePeerConnection();
              setCallPhase('waiting');
              if (wasConnected) {
                // If peer left after being connected (even if call:end was missed), finish cleanly
                window.setTimeout(() => {
                  if (
                    sessionModeRef.current !== 'idle' &&
                    !remotePeerRef.current &&
                    peersByIdRef.current.size === 0
                  ) {
                    const endedMode = sessionModeRef.current;
                    const endedPayload: CallSessionEndedPayload = {
                      roomId: roomIdRef.current,
                      mode: endedMode,
                      peerName: endedName || `Room ${roomIdRef.current}`,
                      sourceLang: sourceLangRef.current,
                      targetLang: targetLangRef.current,
                      durationSec: durationRef.current,
                      startedAt: startedAtRef.current,
                      transcripts: transcriptsRef.current,
                      messages: messagesRef.current,
                    };
                    sessionModeRef.current = 'idle';
                    setSessionMode('idle');
                    cleanupAll();
                    onCallEndedRef.current?.(endedPayload);
                  }
                }, 900);
              }
            }
          },
          onOffer: async (fromPeerId, sdp) => {
            clearPoliteOfferTimer();
            const known =
              peersByIdRef.current.get(fromPeerId) ??
              remotePeerRef.current ?? {
                peerId: fromPeerId,
                name: 'Caller',
                language: targetLangRef.current,
                muted: false,
                videoEnabled: opts.mode === 'video',
                joinedAt: Date.now(),
              };

            peersByIdRef.current.set(fromPeerId, known);
            setRemotePeer(known);
            remotePeerRef.current = known;
            setCallPhase((prev) => (prev === 'connected' ? 'connected' : 'negotiating'));

            const pc = ensurePeerConnection(known);
            const isPolite = peerIdRef.current > fromPeerId;

            try {
              const readyForOffer =
                !makingOfferRef.current &&
                (pc.signalingState === 'stable' || isSettingRemoteAnswerPendingRef.current);
              const offerCollision = !readyForOffer;
              ignoreOfferRef.current = !isPolite && offerCollision;
              if (ignoreOfferRef.current) {
                return;
              }
              if (offerCollision) {
                await pc.setLocalDescription({ type: 'rollback' });
              }

              await pc.setRemoteDescription(new RTCSessionDescription(sdp));
              await flushPendingIce(pc);

              const answer = await pc.createAnswer();
              await pc.setLocalDescription(answer);
              if (pc.localDescription) {
                signalingRef.current?.sendAnswer(known, pc.localDescription);
              }
              syncTrackDiagnostics();
            } catch (err) {
              patchDiagnostics({
                lastError: err instanceof Error ? err.message : 'Failed handling WebRTC offer.',
              });
            }
          },
          onAnswer: async (fromPeerId, sdp) => {
            const pc = pcRef.current;
            if (!pc || pc.signalingState === 'closed') return;
            if (pc.signalingState !== 'have-local-offer') {
              return;
            }
            try {
              isSettingRemoteAnswerPendingRef.current = true;
              await pc.setRemoteDescription(new RTCSessionDescription(sdp));
              await flushPendingIce(pc);
              syncTrackDiagnostics();
            } catch (err) {
              patchDiagnostics({
                lastError:
                  err instanceof Error
                    ? `${fromPeerId} answer error: ${err.message}`
                    : 'Failed handling WebRTC answer.',
              });
            } finally {
              isSettingRemoteAnswerPendingRef.current = false;
            }
          },
          onIceCandidate: async (fromPeerId, candidate) => {
            void fromPeerId;
            const pc = pcRef.current;
            if (!pc || !pc.remoteDescription) {
              pendingIceRef.current.push(candidate);
              return;
            }
            try {
              await pc.addIceCandidate(new RTCIceCandidate(candidate));
            } catch {
              // Ignore stale/duplicate candidates
            }
          },
          onChatMessage: (message) => {
            setMessages((prev) =>
              prev.some((m) => m.id === message.id) ? prev : [...prev, message]
            );
          },
          onChatTranslation: (messageId, lang, text) => {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === messageId
                  ? { ...m, translations: { ...m.translations, [lang]: text } }
                  : m
              )
            );
          },
          onTranscriptEntry: (entry) => upsertTranscript(entry),
          onTranslatedAudio: (audio) => {
            // Avoid double-playback when the low-latency WebRTC DataChannel is already open
            if (dataChannelRef.current?.readyState === 'open') return;
            if (translateEnabledRef.current && translatorModeRef.current === 'voice') {
              playbackRef.current?.enqueueBase64Pcm(audio);
            }
          },
          onCallEnded: (_byPeerId, byName) => {
            const endedMode = sessionModeRef.current;
            if (endedMode === 'idle') return;
            const endedPayload: CallSessionEndedPayload = {
              roomId: roomIdRef.current,
              mode: endedMode,
              peerName:
                endedMode === 'solo'
                  ? 'Interpreter Booth'
                  : remotePeerRef.current?.name || byName || `Room ${roomIdRef.current}`,
              sourceLang: sourceLangRef.current,
              targetLang: targetLangRef.current,
              durationSec: durationRef.current,
              startedAt: startedAtRef.current,
              transcripts: transcriptsRef.current,
              messages: messagesRef.current,
            };
            sessionModeRef.current = 'idle';
            setSessionMode('idle');
            cleanupAll();
            onCallEndedRef.current?.(endedPayload);
          },
          onError: (message) => {
            patchDiagnostics({ lastError: message });
            setCallNotice(message);
          },
        }
      );

      signalingRef.current = adapter;
      setDiagnostics({
        ...createEmptyDiagnostics(adapter.kind),
        socketState: 'connecting',
        localAudio: summarizeTrack(stream?.getAudioTracks()[0]),
        localVideo: summarizeTrack(stream?.getVideoTracks()[0]),
        roomPeerCount: 1,
      });

      await adapter.connect();
    },
    [
      cleanupAll,
      clearPoliteOfferTimer,
      closePeerConnection,
      ensurePeerConnection,
      flushPendingIce,
      initiateNegotiation,
      openTranslateSocket,
      patchDiagnostics,
      startAudioCapturePipeline,
      syncAutoplayFlag,
      syncTrackDiagnostics,
      updateTranslatePipeline,
      upsertTranscript,
    ]
  );

  const endCall = useCallback(() => {
    const mode = sessionModeRef.current;
    if (mode === 'idle') return;
    const endedPayload: CallSessionEndedPayload = {
      roomId: roomIdRef.current,
      mode,
      peerName:
        mode === 'solo'
          ? 'Interpreter Booth'
          : remotePeerRef.current?.name || `Room ${roomIdRef.current}`,
      sourceLang: sourceLangRef.current,
      targetLang: targetLangRef.current,
      durationSec: durationRef.current,
      startedAt: startedAtRef.current,
      transcripts: transcriptsRef.current,
      messages: messagesRef.current,
    };

    if (mode !== 'solo') {
      signalingRef.current?.sendCallEnd(remotePeerRef.current);
    }
    sessionModeRef.current = 'idle';
    setSessionMode('idle');
    cleanupAll();
    onCallEndedRef.current?.(endedPayload);
  }, [cleanupAll]);

  const cancelCall = useCallback(() => {
    const mode = sessionModeRef.current;
    if (mode === 'idle') return;
    sessionModeRef.current = 'idle';
    setSessionMode('idle');
    cleanupAll();
  }, [cleanupAll]);

  const toggleMute = useCallback(() => {
    const next = !mutedRef.current;
    mutedRef.current = next;
    setMuted(next);
    if (localStreamRef.current) {
      for (const track of localStreamRef.current.getAudioTracks()) {
        track.enabled = !next;
      }
    }
    signalingRef.current?.updatePeer({ muted: next });
    syncTrackDiagnostics();
  }, [syncTrackDiagnostics]);

  const syncOutgoingVideoTrack = useCallback(
    async (
      filterSettings: VideoFilterSettings,
      sendFiltered: boolean,
      rawTrackOverride?: MediaStreamTrack | null
    ) => {
      const rawTrack =
        rawTrackOverride !== undefined
          ? rawTrackOverride
          : rawVideoTrackRef.current ?? localStreamRef.current?.getVideoTracks()[0] ?? null;
      if (!rawTrack) return;

      const needsCanvasFilter =
        sendFiltered &&
        !filterSettings.maxFpsMode &&
        (filterSettings.preset !== 'off' ||
          filterSettings.arOverlay !== 'none' ||
          filterSettings.zoom > 1.01);

      let outgoingTrack: MediaStreamTrack = rawTrack;
      if (needsCanvasFilter) {
        if (!filterPipelineRef.current) {
          filterPipelineRef.current = new OutgoingVideoFilterPipeline();
        }
        const filtered = filterPipelineRef.current.start(rawTrack, filterSettings);
        if (filtered) {
          outgoingTrack = filtered;
        }
      } else if (filterPipelineRef.current) {
        filterPipelineRef.current.dispose();
        filterPipelineRef.current = null;
      }

      const pc = pcRef.current;
      if (pc && pc.signalingState !== 'closed') {
        const videoTransceiver = pc
          .getTransceivers()
          .find((t) => t.receiver.track.kind === 'video' || t.sender.track?.kind === 'video');

        if (videoTransceiver) {
          try {
            await videoTransceiver.sender.replaceTrack(outgoingTrack);
          } catch {
            // Safe fallback to raw camera track
            if (outgoingTrack !== rawTrack) {
              await videoTransceiver.sender.replaceTrack(rawTrack).catch(() => {});
            }
          }
          if (videoTransceiver.direction === 'recvonly') {
            videoTransceiver.direction = 'sendrecv';
            if (remotePeerRef.current) {
              await initiateNegotiation(remotePeerRef.current, false);
            }
          }
        } else if (localStreamRef.current) {
          pc.addTrack(outgoingTrack, localStreamRef.current);
          if (remotePeerRef.current) {
            await initiateNegotiation(remotePeerRef.current, false);
          }
        }
      }
      syncTrackDiagnostics();
    },
    [initiateNegotiation, syncTrackDiagnostics]
  );

  const toggleVideo = useCallback(async () => {
    const stream = localStreamRef.current ?? new MediaStream();
    localStreamRef.current = stream;
    const tracks = stream.getVideoTracks();
    if (tracks.length > 0) {
      const next = !tracks[0].enabled;
      tracks[0].enabled = next;
      if (next && sessionModeRef.current === 'audio') {
        sessionModeRef.current = 'video';
        setSessionMode('video');
      }
      setVideoEnabled(next);
      signalingRef.current?.updatePeer({ videoEnabled: next });
      syncTrackDiagnostics();
      return;
    }

    // No camera track exists yet — acquire one, upgrade audio->video mode, and renegotiate cleanly
    try {
      const camStream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 640, max: 1280 },
          height: { ideal: 480, max: 720 },
          frameRate: { ideal: 24, max: 30 },
          facingMode: { ideal: facingModeRef.current },
        },
      });
      const newTrack = camStream.getVideoTracks()[0];
      rawVideoTrackRef.current = newTrack;
      stream.addTrack(newTrack);
      setLocalStream(new MediaStream(stream.getTracks()));

      if (sessionModeRef.current === 'audio') {
        sessionModeRef.current = 'video';
        setSessionMode('video');
      }

      await syncOutgoingVideoTrack(
        videoFilterSettingsRef.current,
        applyFilterToOutgoingRef.current,
        newTrack
      );

      setVideoEnabled(true);
      setMediaError(null);
      signalingRef.current?.updatePeer({ videoEnabled: true });
      syncTrackDiagnostics();
    } catch (err) {
      const camIssue = classifyMediaError(err, 'camera');
      setMediaError(camIssue.message);
    }
  }, [syncOutgoingVideoTrack, syncTrackDiagnostics]);

  const flipCamera = useCallback(async () => {
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      setMediaError('Camera switching is not supported in this browser.');
      return;
    }

    const currentFacing = facingModeRef.current;
    const nextFacing: 'user' | 'environment' = currentFacing === 'user' ? 'environment' : 'user';
    const currentStream = localStreamRef.current ?? new MediaStream();
    const oldVideoTracks = currentStream.getVideoTracks();
    const audioTracks = currentStream.getAudioTracks();
    const oldSettings = oldVideoTracks[0]?.getSettings();
    const oldDeviceId = oldSettings?.deviceId;

    // 1. Inspect available cameras before stopping active stream
    let videoDevices: MediaDeviceInfo[] = [];
    try {
      if (typeof navigator.mediaDevices.enumerateDevices === 'function') {
        const all = await navigator.mediaDevices.enumerateDevices();
        videoDevices = all.filter((d) => d.kind === 'videoinput');
      }
    } catch {
      // Ignore enumeration limitations
    }

    // 2. Dispose canvas pipeline and stop active video track(s) FIRST so Android/mobile hardware frees the camera
    if (filterPipelineRef.current) {
      filterPipelineRef.current.dispose();
      filterPipelineRef.current = null;
    }
    for (const old of oldVideoTracks) {
      try {
        old.stop();
      } catch {
        // Ignore stop errors
      }
    }

    let acquiredStream: MediaStream | null = null;
    let resolvedFacing: 'user' | 'environment' = nextFacing;

    // 3. Try exact facingMode first (most reliable on Android WebView & iOS Safari)
    try {
      acquiredStream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 640, max: 1280 },
          height: { ideal: 480, max: 720 },
          frameRate: { ideal: 24, max: 30 },
          facingMode: { exact: nextFacing },
        },
      });
    } catch {
      // 4. Fallback: pick an alternate videoinput deviceId if >= 2 cameras are reported
      const alternateDevice = videoDevices.find((d) => d.deviceId && d.deviceId !== oldDeviceId);
      if (alternateDevice) {
        try {
          acquiredStream = await navigator.mediaDevices.getUserMedia({
            video: {
              width: { ideal: 640, max: 1280 },
              height: { ideal: 480, max: 720 },
              frameRate: { ideal: 24, max: 30 },
              deviceId: { exact: alternateDevice.deviceId },
            },
          });
        } catch {
          acquiredStream = null;
        }
      }
    }

    // 5. Final attempt with ideal facingMode only if multiple cameras exist
    if (!acquiredStream && videoDevices.length >= 2) {
      try {
        acquiredStream = await navigator.mediaDevices.getUserMedia({
          video: {
            width: { ideal: 640, max: 1280 },
            height: { ideal: 480, max: 720 },
            frameRate: { ideal: 24, max: 30 },
            facingMode: { ideal: nextFacing },
          },
        });
      } catch {
        acquiredStream = null;
      }
    }

    if (!acquiredStream || !acquiredStream.getVideoTracks()[0]) {
      // Restore previous camera cleanly so video never goes black
      resolvedFacing = currentFacing;
      try {
        const restoreStream = await navigator.mediaDevices.getUserMedia({
          video: oldDeviceId
            ? {
                deviceId: { exact: oldDeviceId },
                width: { ideal: 640, max: 1280 },
                height: { ideal: 480, max: 720 },
                frameRate: { ideal: 24, max: 30 },
              }
            : {
                facingMode: { ideal: currentFacing },
                width: { ideal: 640, max: 1280 },
                height: { ideal: 480, max: 720 },
                frameRate: { ideal: 24, max: 30 },
              },
        });
        const restoredTrack = restoreStream.getVideoTracks()[0];
        if (restoredTrack) {
          const restoredMedia = new MediaStream([...audioTracks, restoredTrack]);
          rawVideoTrackRef.current = restoredTrack;
          localStreamRef.current = restoredMedia;
          setLocalStream(restoredMedia);
          await syncOutgoingVideoTrack(
            videoFilterSettingsRef.current,
            applyFilterToOutgoingRef.current,
            restoredTrack
          );
        }
      } catch {
        // Unable to re-acquire old camera
      }
      setCallNotice('Unable to switch — only one camera is available or the other camera is busy.');
      syncTrackDiagnostics();
      return;
    }

    const newTrack = acquiredStream.getVideoTracks()[0];
    const detectedFacing = newTrack.getSettings().facingMode;
    if (detectedFacing === 'user' || detectedFacing === 'environment') {
      resolvedFacing = detectedFacing;
    }

    const nextStream = new MediaStream([...audioTracks, newTrack]);
    rawVideoTrackRef.current = newTrack;
    localStreamRef.current = nextStream;
    facingModeRef.current = resolvedFacing;
    setFacingMode(resolvedFacing);
    setLocalStream(nextStream);
    setVideoEnabled(true);
    setMediaError(null);
    setCallNotice(null);

    await syncOutgoingVideoTrack(
      videoFilterSettingsRef.current,
      applyFilterToOutgoingRef.current,
      newTrack
    );

    signalingRef.current?.updatePeer({ videoEnabled: true });
    syncTrackDiagnostics();
  }, [syncOutgoingVideoTrack, syncTrackDiagnostics]);

  const setVideoFilterSettings = useCallback(
    (updater: VideoFilterSettings | ((prev: VideoFilterSettings) => VideoFilterSettings)) => {
      const next =
        typeof updater === 'function' ? updater(videoFilterSettingsRef.current) : updater;
      videoFilterSettingsRef.current = next;
      beautyFilterRef.current = next.preset;
      setVideoFilterSettingsState(next);
      setBeautyFilterState(next.preset);
      saveVideoFilterSettings(next);

      if (applyFilterToOutgoingRef.current) {
        const shouldRunPipeline =
          !next.maxFpsMode &&
          (next.preset !== 'off' || next.arOverlay !== 'none' || next.zoom > 1.01);
        if (filterPipelineRef.current && shouldRunPipeline) {
          filterPipelineRef.current.updateSettings(next);
        } else {
          void syncOutgoingVideoTrack(next, applyFilterToOutgoingRef.current);
        }
      }
    },
    [syncOutgoingVideoTrack]
  );

  const setBeautyFilter = useCallback(
    (preset: BeautyFilterPreset) => {
      setVideoFilterSettings((prev) => ({
        ...prev,
        preset,
        maxFpsMode: preset === 'off' ? prev.maxFpsMode : false,
      }));
    },
    [setVideoFilterSettings]
  );

  const setApplyFilterToOutgoing = useCallback(
    (enabled: boolean) => {
      applyFilterToOutgoingRef.current = enabled;
      setApplyFilterToOutgoingState(enabled);
      void syncOutgoingVideoTrack(videoFilterSettingsRef.current, enabled);
    },
    [syncOutgoingVideoTrack]
  );

  const retryMediaPermissions = useCallback(async () => {
    const mode = sessionModeRef.current;
    if (mode === 'idle') return;
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      setMediaPermissionState('unsupported');
      setMediaError(
        'Camera and microphone API is unavailable in this browser context. Open HUMMi over HTTPS in Chrome, Safari, or Edge.'
      );
      return;
    }

    setMediaPermissionState('requesting');
    setMediaError(null);
    void playbackRef.current?.unlock();

    const wantVideo = mode === 'video';
    let stream: MediaStream | null = null;
    let fellBackToAudio = false;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: wantVideo
          ? {
              width: { ideal: 640, max: 1280 },
              height: { ideal: 480, max: 720 },
              frameRate: { ideal: 24, max: 30 },
              facingMode: 'user',
            }
          : false,
      });
    } catch (err) {
      if (wantVideo) {
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
            video: false,
          });
          fellBackToAudio = true;
          const camIssue = classifyMediaError(err, 'camera');
          setMediaError(`${camIssue.message} Continuing with audio only.`);
        } catch (audioErr) {
          const micIssue = classifyMediaError(audioErr, 'microphone and camera');
          setMediaPermissionState(micIssue.state);
          setMediaError(micIssue.message);
          return;
        }
      } else {
        const micIssue = classifyMediaError(err, 'microphone');
        setMediaPermissionState(micIssue.state);
        setMediaError(micIssue.message);
        return;
      }
    }

    if (!stream) return;

    // Stop any previous local tracks cleanly
    if (localStreamRef.current) {
      for (const oldTrack of localStreamRef.current.getTracks()) {
        oldTrack.stop();
      }
    }
    localStreamRef.current = stream;
    rawVideoTrackRef.current = stream.getVideoTracks()[0] ?? null;
    setLocalStream(stream);
    setMediaPermissionState('granted');
    const hasVideo = stream.getVideoTracks().length > 0 && !fellBackToAudio;
    setVideoEnabled(hasVideo);
    setMuted(false);
    mutedRef.current = false;

    startAudioCapturePipeline(stream);

    // Attach/replace tracks on existing RTCPeerConnection and renegotiate cleanly
    const pc = pcRef.current;
    if (pc && pc.signalingState !== 'closed') {
      let needsRenegotiate = false;
      for (const track of stream.getTracks()) {
        const transceiver = pc
          .getTransceivers()
          .find((t) => t.receiver.track.kind === track.kind || t.sender.track?.kind === track.kind);
        if (transceiver) {
          await transceiver.sender.replaceTrack(track);
          if (transceiver.direction === 'recvonly') {
            transceiver.direction = 'sendrecv';
            needsRenegotiate = true;
          }
        } else {
          pc.addTrack(track, stream);
          needsRenegotiate = true;
        }
      }
      if (needsRenegotiate && remotePeerRef.current) {
        await initiateNegotiation(remotePeerRef.current, false);
      }
    }

    signalingRef.current?.updatePeer({ muted: false, videoEnabled: hasVideo });
    syncTrackDiagnostics();

    if (translateEnabledRef.current) {
      openTranslateSocket();
    }
  }, [initiateNegotiation, openTranslateSocket, startAudioCapturePipeline, syncTrackDiagnostics]);

  const setTranslatorMode = useCallback(
    (mode: TranslatorMode) => {
      translatorModeRef.current = mode;
      setTranslatorModeState(mode);
      if (mode === 'off') {
        translateEnabledRef.current = false;
        setTranslateEnabled(false);
        playbackRef.current?.clear();
        closeTranslateSocket();
        return;
      }

      const wasEnabled = translateEnabledRef.current;
      translateEnabledRef.current = true;
      setTranslateEnabled(true);

      if (mode === 'voice') {
        void playbackRef.current?.unlock();
      } else {
        // Text Mode: keep live bilingual captions flowing while silencing translated voice output locally
        playbackRef.current?.clear();
      }

      if (inputAudioCtxRef.current?.state === 'suspended') {
        void inputAudioCtxRef.current.resume().catch(() => {});
      }

      if (
        !wasEnabled ||
        !translateWsRef.current ||
        translateWsRef.current.readyState === WebSocket.CLOSED
      ) {
        openTranslateSocket();
      }
    },
    [closeTranslateSocket, openTranslateSocket]
  );

  const toggleTranslate = useCallback(() => {
    setTranslatorMode(translatorModeRef.current === 'off' ? 'voice' : 'off');
  }, [setTranslatorMode]);

  const updateLanguages = useCallback(
    (newSource: string, newTarget: string) => {
      if (newTarget !== targetLangRef.current) {
        userOverrodeTargetRef.current = true;
      }
      sourceLangRef.current = newSource;
      targetLangRef.current = newTarget;
      setSourceLang(newSource);
      setTargetLang(newTarget);
      if (sessionModeRef.current !== 'idle' && sessionModeRef.current !== 'solo') {
        signalingRef.current?.updatePeer({ language: newSource });
      }
      if (translateEnabledRef.current && sessionModeRef.current !== 'idle') {
        openTranslateSocket({ sourceLang: newSource, targetLang: newTarget });
      }
    },
    [openTranslateSocket]
  );

  const updateVoice = useCallback(
    (nextVoice: PresetVoice) => {
      voiceRef.current = nextVoice;
      setVoice(nextVoice);
      if (translateEnabledRef.current && sessionModeRef.current !== 'idle') {
        openTranslateSocket({ voice: nextVoice });
      }
    },
    [openTranslateSocket]
  );

  const retryTranslate = useCallback(() => {
    if (!translateEnabledRef.current) {
      translateEnabledRef.current = true;
      setTranslateEnabled(true);
    }
    void playbackRef.current?.unlock();
    if (inputAudioCtxRef.current?.state === 'suspended') {
      void inputAudioCtxRef.current.resume().catch(() => {});
    }
    openTranslateSocket();
  }, [openTranslateSocket]);

  const sendChatMessage = useCallback((text: string) => {
    const clean = text.trim();
    if (!clean) return;
    signalingRef.current?.sendChat(clean);
  }, []);

  const setAutoplayBlocked = useCallback(
    (blocked: boolean) => {
      remoteAudioBlockedRef.current = blocked;
      syncAutoplayFlag();
    },
    [syncAutoplayFlag]
  );

  const unlockAudio = useCallback(() => {
    playbackCtxBlockedRef.current = false;
    remoteAudioBlockedRef.current = false;
    syncAutoplayFlag();
    void playbackRef.current?.unlock();
    if (inputAudioCtxRef.current?.state === 'suspended') {
      void inputAudioCtxRef.current.resume().catch(() => {});
    }
  }, [syncAutoplayFlag]);

  const generateSummary = useCallback(async () => {
    const list = transcriptsRef.current;
    if (list.length === 0) return;
    setSummaryLoading(true);
    try {
      const res = await fetch('/api/summary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transcripts: list, outputLang: sourceLangRef.current }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Summary failed.');
      setSummary(data.summary as CallSummary);
    } catch (err) {
      setCallNotice(err instanceof Error ? err.message : 'Summary failed.');
    } finally {
      setSummaryLoading(false);
    }
  }, []);

  const refreshAudioDevices = useCallback(async () => {
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.enumerateDevices !== 'function') {
      setHasBluetoothDevice(false);
      return [];
    }
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const outputs = devices.filter((d) => d.kind === 'audiooutput');
      setAudioOutputDevices(outputs);
      const btConnected = outputs.some((d) =>
        /bluetooth|headset|airpod|buds|wireless|hands-free|headphone|tws/i.test(d.label || '')
      );
      setHasBluetoothDevice(btConnected);
      if (!btConnected) {
        setBluetoothEnabled(false);
        setSelectedAudioOutputId('');
        setAudioRouteMode('speaker');
      }
      return outputs;
    } catch {
      setHasBluetoothDevice(false);
      return [];
    }
  }, []);

  const toggleBluetoothAudio = useCallback(async () => {
    const outputs = await refreshAudioDevices();
    const btDevice = outputs.find((d) =>
      /bluetooth|headset|airpod|buds|wireless|hands-free|headphone|tws/i.test(d.label || '')
    );
    const earpieceDevice = outputs.find((d) =>
      /earpiece|receiver|handset/i.test(d.label || '')
    );
    const capAudio = (
      window as unknown as {
        Capacitor?: {
          Plugins?: {
            AudioRoute?: {
              setBluetoothSco?: (opts: { enabled: boolean }) => Promise<void>;
              setSpeakerphoneOn?: (opts: { enabled: boolean }) => Promise<void>;
            };
          };
        };
      }
    ).Capacitor?.Plugins?.AudioRoute;

    if (!btDevice) {
      setBluetoothEnabled(false);
      setHasBluetoothDevice(false);
      setAudioRouteMode('speaker');
      setSelectedAudioOutputId('');
      void capAudio?.setBluetoothSco?.({ enabled: false }).catch(() => {});
      return;
    }

    // Cycle smoothly: bluetooth -> earpiece -> speaker -> bluetooth
    if (audioRouteMode !== 'bluetooth') {
      setSelectedAudioOutputId(btDevice.deviceId);
      setBluetoothEnabled(true);
      setAudioRouteMode('bluetooth');
      void capAudio?.setSpeakerphoneOn?.({ enabled: false }).catch(() => {});
      void capAudio?.setBluetoothSco?.({ enabled: true }).catch(() => {});
      setCallNotice(`Audio routed to: ${btDevice.label || 'Bluetooth headset'}`);
    } else if (earpieceDevice) {
      setSelectedAudioOutputId(earpieceDevice.deviceId);
      setBluetoothEnabled(false);
      setAudioRouteMode('earpiece');
      void capAudio?.setBluetoothSco?.({ enabled: false }).catch(() => {});
      void capAudio?.setSpeakerphoneOn?.({ enabled: false }).catch(() => {});
      setCallNotice('Audio switched to phone earpiece.');
    } else {
      setSelectedAudioOutputId('');
      setBluetoothEnabled(false);
      setAudioRouteMode('speaker');
      void capAudio?.setBluetoothSco?.({ enabled: false }).catch(() => {});
      void capAudio?.setSpeakerphoneOn?.({ enabled: true }).catch(() => {});
      setCallNotice('Audio switched back to device speaker.');
    }
  }, [audioRouteMode, refreshAudioDevices]);

  useEffect(() => {
    if (sessionMode === 'idle') return;
    void refreshAudioDevices();
    const handleDeviceChange = () => void refreshAudioDevices();
    navigator.mediaDevices?.addEventListener?.('devicechange', handleDeviceChange);
    return () => {
      navigator.mediaDevices?.removeEventListener?.('devicechange', handleDeviceChange);
    };
  }, [sessionMode, refreshAudioDevices]);

  useEffect(() => {
    return () => {
      cleanupAll();
      playbackRef.current?.dispose();
    };
  }, [cleanupAll]);

  return {
    sessionMode,
    callPhase,
    roomId,
    connectionState,
    translateState,
    translateStatus,
    translateEnabled,
    translateError,
    mediaPermissionState,
    mediaError,
    diagnostics,
    muted,
    videoEnabled,
    facingMode,
    beautyFilter,
    videoFilterSettings,
    applyFilterToOutgoing,
    audioOutputDevices,
    selectedAudioOutputId,
    bluetoothEnabled,
    hasBluetoothDevice,
    audioRouteMode,
    translatorMode,
    sourceLang,
    targetLang,
    voice,
    duckMode,
    displayName,
    localStream,
    remoteStream,
    remoteVideoVersion,
    remotePeer,
    localMicLevel,
    isTranslatorSpeaking,
    durationSec,
    messages,
    transcripts,
    liveCaption,
    summary,
    summaryLoading,
    callNotice,
    setDuckMode,
    setCallNotice,
    setAutoplayBlocked,
    unlockAudio,
    startCall,
    retryIce,
    retryTranslate,
    retryMediaPermissions,
    endCall,
    cancelCall,
    toggleMute,
    toggleVideo,
    flipCamera,
    setBeautyFilter,
    setVideoFilterSettings,
    setApplyFilterToOutgoing,
    toggleBluetoothAudio,
    refreshAudioDevices,
    toggleTranslate,
    setTranslatorMode,
    updateLanguages,
    updateVoice,
    sendChatMessage,
    generateSummary,
  };
}
