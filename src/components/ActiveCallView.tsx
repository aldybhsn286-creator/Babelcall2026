import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeftRight,
  Captions,
  Check,
  Copy,
  FileText,
  Languages,
  Link2,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  PhoneOff,
  Power,
  RefreshCw,
  Send,
  Server,
  SlidersHorizontal,
  Sparkles,
  SwitchCamera,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  BeautyFilterPreset,
  CallPhase,
  CallSummary,
  ChatMessage,
  DuckMode,
  getLanguage,
  MediaPermissionState,
  PeerState,
  PRESET_VOICES,
  PresetVoice,
  RtcDiagnostics,
  SUPPORTED_LANGUAGES,
  TranscriptEntry,
  TranslatePipelineStatus,
  TranslatorMode,
} from '../shared/types';
import { ActiveSessionMode } from '../hooks/useCallSession';
import { formatClockTime, formatDuration, getInviteUrl } from '../utils/storage';
import { BEAUTY_PRESETS } from '../utils/videoFilters';
import { DiagnosticsPanel } from './DiagnosticsPanel';
import { LiveCaptionRail } from './LiveCaptionRail';
import { TranslatorVoiceOrb } from './TranslatorVoiceOrb';

const CALLER_AVATAR = '/src/assets/images/avatar_caller_portrait_1798462570092.jpg';

type PipCorner = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';

const BEAUTY_TAILWIND_FILTER: Record<BeautyFilterPreset, string> = {
  off: '',
  natural: 'brightness-[1.06] contrast-[1.04] saturate-[1.07]',
  glow: 'brightness-[1.13] contrast-[1.01] saturate-[1.12] sepia-[0.06]',
};

const PIP_CORNER_CLASSES: Record<PipCorner, string> = {
  'top-left': 'top-12 sm:top-14 left-3 sm:left-4',
  'top-right': 'top-12 sm:top-4 right-3 sm:right-4',
  'bottom-left': 'bottom-4 left-3 sm:left-4',
  'bottom-right': 'bottom-4 right-3 sm:right-4',
};

interface ActiveCallViewProps {
  sessionMode: ActiveSessionMode;
  callPhase: CallPhase;
  roomId: string;
  connectionState: 'disconnected' | 'connecting' | 'connected';
  translateState: 'off' | 'connecting' | 'ready' | 'error';
  translateStatus: TranslatePipelineStatus;
  translateEnabled: boolean;
  translateError: string | null;
  mediaPermissionState: MediaPermissionState;
  mediaError: string | null;
  diagnostics: RtcDiagnostics;
  muted: boolean;
  videoEnabled: boolean;
  facingMode: 'user' | 'environment';
  beautyFilter: BeautyFilterPreset;
  applyFilterToOutgoing: boolean;
  translatorMode: TranslatorMode;
  sourceLang: string;
  targetLang: string;
  voice: PresetVoice;
  duckMode: DuckMode;
  displayName: string;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  remoteVideoVersion: number;
  remotePeer: PeerState | null;
  localMicLevel: number;
  isTranslatorSpeaking: boolean;
  durationSec: number;
  messages: ChatMessage[];
  transcripts: TranscriptEntry[];
  liveCaption: TranscriptEntry | null;
  summary: CallSummary | null;
  summaryLoading: boolean;
  callNotice: string | null;
  onDismissNotice: () => void;
  onEndCall: () => void;
  onRetryIce: () => void;
  onRetryTranslate: () => void;
  onRetryPermissions: () => void;
  onOpenNetworkSettings: () => void;
  onSetAutoplayBlocked: (blocked: boolean) => void;
  onUnlockAudio: () => void;
  onToggleMute: () => void;
  onToggleVideo: () => void;
  onFlipCamera: () => void;
  onSetBeautyFilter: (preset: BeautyFilterPreset) => void;
  onSetApplyFilterToOutgoing: (enabled: boolean) => void;
  onSetTranslatorMode: (mode: TranslatorMode) => void;
  onUpdateLanguages: (source: string, target: string) => void;
  onUpdateVoice: (voice: PresetVoice) => void;
  onSetDuckMode: (mode: DuckMode) => void;
  onSendChat: (text: string) => void;
  onGenerateSummary: () => void;
  onCopyInvite: (url: string) => void;
}

export function ActiveCallView(props: ActiveCallViewProps) {
  const {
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
    applyFilterToOutgoing,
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
    onDismissNotice,
    onEndCall,
    onRetryIce,
    onRetryTranslate,
    onRetryPermissions,
    onOpenNetworkSettings,
    onSetAutoplayBlocked,
    onUnlockAudio,
    onToggleMute,
    onToggleVideo,
    onFlipCamera,
    onSetBeautyFilter,
    onSetApplyFilterToOutgoing,
    onSetTranslatorMode,
    onUpdateLanguages,
    onUpdateVoice,
    onSetDuckMode,
    onSendChat,
    onGenerateSummary,
    onCopyInvite,
  } = props;

  const stageRef = useRef<HTMLElement | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const dragOriginRef = useRef<{ x: number; y: number; pointerId: number } | null>(null);
  const dragMovedRef = useRef(false);

  const [drawerOpen, setDrawerOpen] = useState(sessionMode === 'solo');
  const [drawerTab, setDrawerTab] = useState<'transcript' | 'chat'>('transcript');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false);
  const [translatorMenuOpen, setTranslatorMenuOpen] = useState(false);
  const [filterMenuOpen, setFilterMenuOpen] = useState(false);
  const [pipCorner, setPipCorner] = useState<PipCorner>('top-right');
  const [pipSwapped, setPipSwapped] = useState(false);
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [chatDraft, setChatDraft] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [showOriginalIds, setShowOriginalIds] = useState<Record<string, boolean>>({});
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [remoteHasFrames, setRemoteHasFrames] = useState(false);

  const sourceInfo = getLanguage(sourceLang);
  const targetInfo = getLanguage(targetLang);
  const inviteUrl = roomId ? getInviteUrl(roomId, sessionMode === 'audio' ? 'audio' : 'video') : '';

  // Attach local self-view video stream exclusively to localVideoRef
  useEffect(() => {
    const el = localVideoRef.current;
    if (!el) return;
    if (el.srcObject !== localStream) {
      el.srcObject = localStream;
    }
    if (localStream) {
      void el.play().catch(() => {});
    }
  }, [localStream, videoEnabled]);

  // Attach dedicated remote MediaStream to permanently mounted remote <video> and <audio>
  useEffect(() => {
    const videoEl = remoteVideoRef.current;
    const audioEl = remoteAudioRef.current;

    if (videoEl) {
      if (videoEl.srcObject !== remoteStream) {
        videoEl.srcObject = remoteStream;
      }
      if (remoteStream && remoteStream.getVideoTracks().length > 0) {
        void videoEl.play().catch(() => {});
      } else {
        setRemoteHasFrames(false);
      }
    }

    if (audioEl) {
      if (audioEl.srcObject !== remoteStream) {
        audioEl.srcObject = remoteStream;
      }
      if (remoteStream && remoteStream.getAudioTracks().length > 0) {
        audioEl
          .play()
          .then(() => onSetAutoplayBlocked(false))
          .catch((err) => {
            if (err && (err.name === 'NotAllowedError' || String(err).includes('play'))) {
              onSetAutoplayBlocked(true);
            }
          });
      }
    }
  }, [onSetAutoplayBlocked, remotePeer, remoteStream, remoteVideoVersion]);

  // Dynamic WebRTC peer audio ducking on the explicit <audio> element
  useEffect(() => {
    const el = remoteAudioRef.current;
    if (!el) return;
    // In Text Mode, keep original peer voice at full clarity so reading captions feels natural
    if (!translateEnabled || translatorMode !== 'voice' || duckMode === 'mix') {
      el.volume = 1;
      el.muted = false;
    } else if (duckMode === 'mute_original') {
      el.volume = 0;
      el.muted = true;
    } else {
      el.muted = false;
      el.volume = isTranslatorSpeaking ? 0.14 : 0.94;
    }
  }, [duckMode, isTranslatorSpeaking, translateEnabled, translatorMode]);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [transcripts.length, liveCaption?.translatedText]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleEnableAudioClick = () => {
    onUnlockAudio();
    const audioEl = remoteAudioRef.current;
    const videoEl = remoteVideoRef.current;
    if (audioEl) {
      audioEl
        .play()
        .then(() => onSetAutoplayBlocked(false))
        .catch(() => {});
    }
    if (videoEl) {
      void videoEl.play().catch(() => {});
    }
  };

  const handleCopyInvite = () => {
    if (!inviteUrl) return;
    onCopyInvite(inviteUrl);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatDraft.trim()) return;
    onSendChat(chatDraft);
    setChatDraft('');
  };

  const handlePipPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    dragOriginRef.current = { x: e.clientX, y: e.clientY, pointerId: e.pointerId };
    dragMovedRef.current = false;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore capture issues on older mobile browsers
    }
  };

  const handlePipPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const origin = dragOriginRef.current;
    if (!origin || origin.pointerId !== e.pointerId) return;
    const dx = e.clientX - origin.x;
    const dy = e.clientY - origin.y;
    if (Math.abs(dx) > 6 || Math.abs(dy) > 6) {
      dragMovedRef.current = true;
    }
    setDragOffset({ x: dx, y: dy });
  };

  const handlePipPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const origin = dragOriginRef.current;
    if (!origin || origin.pointerId !== e.pointerId) return;
    dragOriginRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }

    if (!dragMovedRef.current) {
      setDragOffset({ x: 0, y: 0 });
      setPipSwapped((prev) => !prev);
      return;
    }

    const stage = stageRef.current;
    if (stage) {
      const stageRect = stage.getBoundingClientRect();
      const boxRect = e.currentTarget.getBoundingClientRect();
      const centerX = boxRect.left + boxRect.width / 2;
      const centerY = boxRect.top + boxRect.height / 2;
      const isLeft = centerX < stageRect.left + stageRect.width / 2;
      const isTop = centerY < stageRect.top + stageRect.height / 2;
      const nextCorner: PipCorner = isTop
        ? isLeft
          ? 'top-left'
          : 'top-right'
        : isLeft
        ? 'bottom-left'
        : 'bottom-right';
      setPipCorner(nextCorner);
    }
    setDragOffset({ x: 0, y: 0 });
  };

  const ringScale = 1 + Math.min(0.28, localMicLevel * 0.35);
  const beautyFilterClass = BEAUTY_TAILWIND_FILTER[beautyFilter];
  const canSwapViews = sessionMode === 'video' && Boolean(remotePeer) && callPhase !== 'failed';
  const effectiveSwapped = canSwapViews && pipSwapped;
  const remoteVideoTrack = remoteStream?.getVideoTracks()[0];
  const hasRemoteVideoTrack = Boolean(
    remoteVideoTrack &&
      remoteVideoTrack.readyState === 'live' &&
      (!remoteVideoTrack.muted || remoteHasFrames)
  );
  const showRemoteVideoSurface =
    Boolean(remotePeer) &&
    sessionMode === 'video' &&
    remotePeer?.videoEnabled !== false &&
    hasRemoteVideoTrack;

  const localVideoShort = !localStream
    ? 'none'
    : !videoEnabled
    ? 'off'
    : localStream.getVideoTracks().some((t) => t.readyState === 'live' && t.enabled)
    ? 'live'
    : 'none';
  const remoteVideoShort = !remoteVideoTrack
    ? 'none'
    : remoteVideoTrack.readyState === 'ended'
    ? 'ended'
    : remotePeer?.videoEnabled === false
    ? 'off'
    : hasRemoteVideoTrack
    ? 'live'
    : 'muted';

  const isSameLanguage = sourceLang === targetLang;
  const permissionNeedsAction =
    mediaPermissionState === 'denied' ||
    mediaPermissionState === 'missing' ||
    mediaPermissionState === 'busy' ||
    mediaPermissionState === 'unsupported';

  const translateBadgeLabel = !translateEnabled
    ? 'Translation off'
    : isSameLanguage
    ? 'Pick target language'
    : translateStatus === 'speaking'
    ? 'Speaking'
    : translateStatus === 'translating'
    ? 'Translating…'
    : translateStatus === 'listening'
    ? 'Listening'
    : translateStatus === 'connecting'
    ? 'Connecting…'
    : translateStatus === 'idle'
    ? 'Idle'
    : translateStatus === 'error'
    ? 'Translator error'
    : translateState === 'ready'
    ? 'Listening'
    : 'Idle';

  const translateDotClass = !translateEnabled
    ? 'bg-white/30'
    : isSameLanguage
    ? 'bg-amber-300'
    : translateStatus === 'speaking'
    ? 'bg-emerald-300 animate-pulse'
    : translateStatus === 'translating'
    ? 'bg-sky-400 animate-pulse'
    : translateStatus === 'listening'
    ? 'bg-emerald-400'
    : translateStatus === 'connecting'
    ? 'bg-amber-400 animate-pulse'
    : translateStatus === 'idle'
    ? 'bg-white/40'
    : 'bg-red-400';

  const diagDotColor =
    callPhase === 'failed'
      ? 'bg-red-400'
      : callPhase === 'connected'
      ? 'bg-emerald-400'
      : callPhase === 'negotiating'
      ? 'bg-amber-400'
      : callPhase === 'demo'
      ? 'bg-sky-400'
      : 'bg-white/40';

  const phaseLabel =
    callPhase === 'connected'
      ? 'Connected'
      : callPhase === 'negotiating'
      ? 'Connecting'
      : callPhase === 'failed'
      ? 'ICE failed'
      : callPhase === 'demo'
      ? 'Demo mode'
      : 'Waiting';

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-stage text-white overflow-hidden">
      {/* Top call bar */}
      <header className="relative z-20 flex items-center justify-between gap-2 sm:gap-4 px-3 sm:px-6 h-14 border-b border-stage-border bg-stage/95 backdrop-blur-md shrink-0">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <span className="text-sm sm:text-base font-semibold tracking-tight truncate">
            {sessionMode === 'solo' ? 'Interpreter Booth' : remotePeer ? remotePeer.name : `Room ${roomId}`}
          </span>
          <span className="text-white/30 hidden sm:inline" aria-hidden="true">·</span>
          <span className="text-xs font-mono text-white/70 tabular-nums whitespace-nowrap shrink-0">
            {formatDuration(durationSec)}
          </span>
          {sessionMode !== 'solo' && roomId && (
            <>
              <span className="text-white/30 hidden md:inline" aria-hidden="true">·</span>
              <button
                onClick={handleCopyInvite}
                className="hidden md:inline-flex items-center gap-1.5 text-xs font-mono text-white/70 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                title="Copy invite link"
              >
                {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedCode ? 'Copied' : roomId}</span>
              </button>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {sessionMode !== 'solo' && (
            <button
              onClick={() => setDiagnosticsOpen((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-stage-surface hover:bg-white/10 border border-stage-border text-xs font-medium text-white/90 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Open WebRTC connection diagnostics"
            >
              <span className={`w-1.5 h-1.5 rounded-full ${diagDotColor}`} />
              <Activity className="w-3.5 h-3.5 text-white/60 hidden sm:inline" />
              <span className="tabular-nums">{phaseLabel}</span>
            </button>
          )}

          <button
            onClick={() => setSettingsOpen((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg bg-stage-surface hover:bg-white/10 border border-stage-border text-xs font-medium text-white/90 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Languages className="w-3.5 h-3.5 text-emerald-400" />
            <span className="hidden sm:inline">{sourceInfo.label}</span>
            <span className="sm:hidden uppercase font-mono">{sourceLang}</span>
            <ArrowLeftRight className="w-3 h-3 text-white/40" />
            <span className="hidden sm:inline">{targetInfo.label}</span>
            <span className="sm:hidden uppercase font-mono">{targetLang}</span>
          </button>

          <button
            onClick={() =>
              isSameLanguage
                ? setSettingsOpen(true)
                : translateStatus === 'error'
                ? onRetryTranslate()
                : setDiagnosticsOpen((p) => !p)
            }
            className={`hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              translateStatus === 'error'
                ? 'bg-red-950/70 border-red-500/40 text-red-200 hover:bg-red-900/70'
                : isSameLanguage && translateEnabled
                ? 'bg-amber-950/70 border-amber-400/40 text-amber-100 hover:bg-amber-900/70'
                : 'bg-stage-surface border-stage-border text-white/80 hover:bg-white/10'
            }`}
            title={
              translateStatus === 'error'
                ? `${translateError || 'Translation error'} — click to retry`
                : isSameLanguage && translateEnabled
                ? 'Both languages match — click to choose a different target language'
                : diagnostics.translateDetail || 'Translation pipeline status'
            }
          >
            <span className={`w-1.5 h-1.5 rounded-full ${translateDotClass}`} />
            <span>{translateBadgeLabel}</span>
            {translateStatus === 'error' && <RefreshCw className="w-3 h-3" />}
          </button>
        </div>
      </header>

      {/* Main call viewport + optional drawer */}
      <div className="relative flex-1 flex min-h-0 overflow-hidden">
        {/* Diagnostics Panel */}
        {diagnosticsOpen && (
          <DiagnosticsPanel
            diagnostics={diagnostics}
            callPhase={callPhase}
            roomId={roomId}
            onRetryIce={onRetryIce}
            onOpenNetworkSettings={onOpenNetworkSettings}
            onClose={() => setDiagnosticsOpen(false)}
          />
        )}

        {/* Stage */}
        <main
          ref={stageRef}
          className="relative flex-1 flex flex-col items-center justify-center min-w-0 min-h-0 bg-stage overflow-hidden"
        >
          {/* Quick inline readout for two-way video + ICE state */}
          {sessionMode !== 'solo' && (
            <button
              onClick={() => setDiagnosticsOpen((prev) => !prev)}
              className="absolute top-3 left-3 sm:left-4 z-20 inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-black/55 backdrop-blur-sm border border-white/10 text-[11px] font-mono text-white/85 hover:bg-black/75 transition-colors cursor-pointer"
              title="Click for full WebRTC & translation diagnostics"
            >
              <span>
                Local:{' '}
                <strong className={localVideoShort === 'live' ? 'text-emerald-400' : 'text-white/60'}>
                  {localVideoShort}
                </strong>
              </span>
              <span className="text-white/25">·</span>
              <span>
                Remote:{' '}
                <strong
                  className={
                    remoteVideoShort === 'live'
                      ? 'text-emerald-400'
                      : remoteVideoShort === 'muted'
                      ? 'text-amber-300'
                      : 'text-white/60'
                  }
                >
                  {remoteVideoShort}
                </strong>
              </span>
              <span className="text-white/25">·</span>
              <span>
                ICE:{' '}
                <strong
                  className={
                    diagnostics.iceConnectionState === 'connected' ||
                    diagnostics.iceConnectionState === 'completed'
                      ? 'text-emerald-400'
                      : diagnostics.iceConnectionState === 'failed'
                      ? 'text-red-400'
                      : 'text-amber-300'
                  }
                >
                  {diagnostics.iceConnectionState}
                </strong>
              </span>
            </button>
          )}

          {/* Actionable Microphone / Camera Permission Banner */}
          {permissionNeedsAction && (
            <div className="absolute top-12 left-4 right-4 z-30 flex items-center justify-center pointer-events-none">
              <div className="pointer-events-auto max-w-xl w-full p-4 rounded-xl bg-amber-950/95 border border-amber-400/40 text-amber-50 shadow-2xl space-y-2.5">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-xs font-semibold">
                      {mediaPermissionState === 'missing'
                        ? 'Microphone or camera not detected'
                        : mediaPermissionState === 'busy'
                        ? 'Microphone or camera is in use by another app'
                        : mediaPermissionState === 'unsupported'
                        ? 'Media access requires HTTPS'
                        : 'Microphone & camera permission blocked'}
                    </p>
                    <p className="text-[11px] text-amber-100/85 leading-relaxed">
                      {mediaError}
                    </p>
                    <p className="text-[11px] text-amber-200/75 leading-relaxed">
                      <strong>Browser:</strong> Click the lock/settings icon next to the address bar → Allow Microphone &amp; Camera.{' '}
                      <strong>Android App:</strong> Settings → Apps → BabelCall → Permissions → Allow Microphone &amp; Camera.
                    </p>
                  </div>
                </div>
                <div className="flex items-center justify-end gap-2">
                  <button
                    onClick={onRetryPermissions}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Retry Permissions</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Inline Same-Language Prompt (never shown as Translator Error) */}
          {!permissionNeedsAction && translateEnabled && isSameLanguage && callPhase !== 'failed' && (
            <div className="absolute top-12 left-4 right-4 z-30 flex items-center justify-center pointer-events-none">
              <div className="pointer-events-auto flex flex-wrap items-center gap-3 max-w-xl px-4 py-2.5 rounded-lg bg-amber-950/92 border border-amber-400/35 text-xs text-amber-100 shadow-lg">
                <span className="flex-1">
                  Both <strong>I speak</strong> and <strong>Translate to</strong> are set to{' '}
                  <strong>{sourceInfo.label}</strong>. Pick a different target language to start live translation.
                </span>
                <button
                  onClick={() => setSettingsOpen(true)}
                  className="px-3 py-1 rounded-md bg-amber-500/20 hover:bg-amber-500/30 border border-amber-300/40 text-amber-50 text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                >
                  Change languages
                </button>
              </div>
            </div>
          )}

          {/* Status / Error banner */}
          {!permissionNeedsAction &&
            !(translateEnabled && isSameLanguage) &&
            (translateError || mediaError || callNotice) &&
            callPhase !== 'failed' && (
              <div className="absolute top-12 left-4 right-4 z-30 flex items-center justify-center pointer-events-none">
                <div className="pointer-events-auto flex items-center gap-3 max-w-xl px-4 py-2.5 rounded-lg bg-stage-surface/95 border border-stage-border text-xs text-white/90 shadow-lg">
                  <span className="flex-1">{mediaError || callNotice || translateError}</span>
                  {translateError && !mediaError && !callNotice && (
                    <button
                      onClick={onRetryTranslate}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-700 hover:bg-emerald-600 text-white text-[11px] font-medium cursor-pointer shrink-0"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Retry</span>
                    </button>
                  )}
                  {callNotice && (
                    <button
                      onClick={onDismissNotice}
                      className="text-white/50 hover:text-white cursor-pointer"
                      aria-label="Dismiss notice"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            )}

          {/* Mobile autoplay fallback button (covers both remote peer audio & translated voice AudioContext) */}
          {diagnostics.autoplayBlocked && (
            <div className="absolute bottom-24 left-1/2 -translate-x-1/2 z-30">
              <button
                onClick={handleEnableAudioClick}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow-2xl cursor-pointer whitespace-nowrap"
              >
                <VolumeX className="w-4 h-4" />
                <span>Tap to enable call &amp; translated audio</span>
              </button>
            </div>
          )}

          {/* Language & audio popover */}
          {settingsOpen && (
            <div className="absolute top-3 right-3 sm:right-6 z-40 w-[320px] max-w-[calc(100vw-24px)] p-4 rounded-xl bg-stage-surface border border-stage-border shadow-2xl">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold">Call &amp; Translation Settings</h3>
                <button
                  onClick={() => setSettingsOpen(false)}
                  className="w-7 h-7 flex items-center justify-center rounded-md text-white/60 hover:text-white hover:bg-white/10 cursor-pointer"
                  aria-label="Close settings"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2.5">
                  <label className="block">
                    <span className="text-white/60 block mb-1">I speak</span>
                    <select
                      value={sourceLang}
                      onChange={(e) => onUpdateLanguages(e.target.value, targetLang)}
                      className="w-full h-9 px-2.5 rounded-lg bg-stage border border-stage-border text-white text-xs focus:outline-none focus:ring-1 focus:ring-emerald-500"
                    >
                      {SUPPORTED_LANGUAGES.map((l) => (
                        <option key={l.code} value={l.code}>
                          {l.label} ({l.nativeLabel})
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="text-white/60 block mb-1">Translate to</span>
                    <select
                      value={targetLang}
                      onChange={(e) => onUpdateLanguages(sourceLang, e.target.value)}
                      className="w-full h-9 px-2.5 rounded-lg bg-stage border border-stage-border text-white text-xs focus:outline-none focus:ring-1 focus:ring-emerald-500"
                    >
                      {SUPPORTED_LANGUAGES.map((l) => (
                        <option key={l.code} value={l.code}>
                          {l.label} ({l.nativeLabel})
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <label className="block">
                  <span className="text-white/60 block mb-1">Translated voice</span>
                  <select
                    value={voice}
                    onChange={(e) => onUpdateVoice(e.target.value as PresetVoice)}
                    className="w-full h-9 px-2.5 rounded-lg bg-stage border border-stage-border text-white text-xs focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  >
                    {PRESET_VOICES.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.label} — {v.detail}
                      </option>
                    ))}
                  </select>
                </label>

                {sessionMode !== 'solo' && (
                  <>
                    <div>
                      <span className="text-white/60 block mb-1.5">Original peer audio</span>
                      <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-stage border border-stage-border">
                        {(
                          [
                            { id: 'duck', label: 'Duck 14%' },
                            { id: 'mute_original', label: 'Mute' },
                            { id: 'mix', label: 'Full Mix' },
                          ] as { id: DuckMode; label: string }[]
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            onClick={() => onSetDuckMode(opt.id)}
                            className={`py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                              duckMode === opt.id
                                ? 'bg-emerald-700 text-white'
                                : 'text-white/60 hover:text-white'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <button
                      onClick={() => {
                        setSettingsOpen(false);
                        onOpenNetworkSettings();
                      }}
                      className="w-full h-9 inline-flex items-center justify-center gap-2 rounded-lg bg-white/10 hover:bg-white/15 text-white text-xs font-medium cursor-pointer"
                    >
                      <Server className="w-3.5 h-3.5" />
                      <span>Signaling &amp; TURN settings</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          )}

          {/* Explicit always-mounted remote audio element so audio never drops */}
          {sessionMode !== 'solo' && (
            <audio
              ref={remoteAudioRef}
              autoPlay
              playsInline
              className="sr-only"
            />
          )}

          {/* Remote video + avatar container — moves cleanly between full-stage and PiP without re-mounting the <video> stream */}
          {sessionMode !== 'solo' && (
            <div
              onPointerDown={effectiveSwapped ? handlePipPointerDown : undefined}
              onPointerMove={effectiveSwapped ? handlePipPointerMove : undefined}
              onPointerUp={effectiveSwapped ? handlePipPointerUp : undefined}
              onPointerCancel={effectiveSwapped ? handlePipPointerUp : undefined}
              style={
                effectiveSwapped && (dragOffset.x !== 0 || dragOffset.y !== 0)
                  ? { transform: `translate(${dragOffset.x}px, ${dragOffset.y}px)` }
                  : undefined
              }
              className={
                effectiveSwapped
                  ? `absolute ${PIP_CORNER_CLASSES[pipCorner]} z-20 w-28 sm:w-44 aspect-[3/4] sm:aspect-[4/3] rounded-2xl overflow-hidden bg-stage-surface border-2 border-white/25 shadow-2xl touch-none select-none cursor-grab active:cursor-grabbing`
                  : 'absolute inset-0 z-0 overflow-hidden'
              }
            >
              <video
                ref={remoteVideoRef}
                autoPlay
                playsInline
                muted
                onLoadedMetadata={() => {
                  const el = remoteVideoRef.current;
                  if (el) {
                    if (el.videoWidth > 0) setRemoteHasFrames(true);
                    void el.play().catch(() => {});
                  }
                }}
                onCanPlay={() => {
                  const el = remoteVideoRef.current;
                  if (el) {
                    if (el.videoWidth > 0) setRemoteHasFrames(true);
                    void el.play().catch(() => {});
                  }
                }}
                onResize={() => {
                  const el = remoteVideoRef.current;
                  if (el) {
                    setRemoteHasFrames(el.videoWidth > 0);
                  }
                }}
                className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-200 ${
                  showRemoteVideoSurface && callPhase !== 'failed'
                    ? 'opacity-100'
                    : 'opacity-0 pointer-events-none'
                }`}
              />

              {/* Remote avatar inside PiP box when views are swapped and remote camera is off/muted */}
              {effectiveSwapped && remotePeer && !showRemoteVideoSurface && (
                <div className="w-full h-full flex flex-col items-center justify-center bg-stage-surface text-white gap-1.5 px-2 text-center">
                  <div className="w-11 h-11 rounded-full bg-white/10 border border-white/15 flex items-center justify-center text-lg font-semibold">
                    {remotePeer.name.slice(0, 1).toUpperCase()}
                  </div>
                  <span className="text-[11px] font-medium truncate w-full">{remotePeer.name}</span>
                </div>
              )}

              {effectiveSwapped && remotePeer && (
                <>
                  <button
                    type="button"
                    onClick={() => setPipSwapped(false)}
                    className="absolute top-1.5 right-1.5 w-7 h-7 rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center transition-colors cursor-pointer"
                    title="Swap views back"
                    aria-label="Swap views"
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5" />
                  </button>
                  <div className="absolute bottom-1.5 left-2 right-2 flex items-center justify-between text-[11px] font-medium text-white drop-shadow pointer-events-none">
                    <span className="truncate">{remotePeer.name}</span>
                    <span className="font-mono text-white/80 uppercase">{remotePeer.language}</span>
                  </div>
                </>
              )}
            </div>
          )}

          {/* Video / Audio Content */}
          {sessionMode === 'solo' ? (
            <div className="flex flex-col items-center justify-center px-6 text-center max-w-lg">
              <div className="relative flex items-center justify-center mb-7">
                <div
                  className="absolute w-36 h-36 rounded-full border border-emerald-500/40 transition-transform duration-150 ease-out"
                  style={{ transform: `scale(${ringScale})`, opacity: muted ? 0.15 : 0.65 }}
                />
                <div
                  className={`relative w-28 h-28 rounded-full overflow-hidden border-2 transition-colors ${
                    isTranslatorSpeaking
                      ? 'border-emerald-400'
                      : muted
                      ? 'border-stage-border'
                      : 'border-white/25'
                  }`}
                >
                  {!avatarFailed ? (
                    <img
                      src={CALLER_AVATAR}
                      alt={displayName}
                      referrerPolicy="no-referrer"
                      onError={() => setAvatarFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-stage-surface text-2xl font-semibold">
                      {displayName.slice(0, 1).toUpperCase()}
                    </div>
                  )}
                </div>
              </div>

              <h2 className="text-xl font-semibold tracking-tight mb-2">
                {muted
                  ? 'Microphone muted'
                  : isTranslatorSpeaking
                  ? `Speaking ${targetInfo.label} translation`
                  : translateStatus === 'translating'
                  ? `Translating to ${targetInfo.label}…`
                  : translateStatus === 'error'
                  ? 'Translation unavailable'
                  : `Speak naturally in ${sourceInfo.label}`}
              </h2>
              <p className="text-sm text-white/60 leading-relaxed max-w-sm">
                {translateStatus === 'error'
                  ? translateError || 'Could not reach the live translation service.'
                  : `Gemini listens in real time, renders live dual-language captions, and plays back the spoken ${targetInfo.label} translation through your speakers.`}
              </p>

              <div className="mt-6 w-56 h-1.5 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-emerald-400 transition-transform duration-100 origin-left"
                  style={{ transform: `scaleX(${Math.max(0.02, localMicLevel)})` }}
                />
              </div>
              <p className="mt-2.5 text-xs text-white/45 font-mono tabular-nums">
                16 kHz PCM in · 24 kHz PCM out · {voice === 'mirror' ? 'Voice mirroring' : voice}
              </p>
            </div>
          ) : callPhase === 'failed' ? (
            <div className="relative z-10 flex flex-col items-center justify-center px-6 text-center max-w-md space-y-4">
              <div className="w-16 h-16 rounded-full bg-red-950/70 border border-red-500/40 flex items-center justify-center">
                <AlertTriangle className="w-7 h-7 text-red-400" />
              </div>
              <div className="space-y-1.5">
                <h2 className="text-xl font-semibold tracking-tight">Could not establish media connection</h2>
                <p className="text-xs sm:text-sm text-white/70 leading-relaxed">
                  {diagnostics.lastError ||
                    'WebRTC ICE negotiation failed or timed out after 10 seconds. Add TURN relay credentials in Settings for cross-network and mobile calls.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                <button
                  onClick={onRetryIce}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-accent hover:bg-accent-hover text-white text-xs font-semibold cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Restart ICE</span>
                </button>
                <button
                  onClick={onOpenNetworkSettings}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-stage-surface hover:bg-white/10 border border-stage-border text-white text-xs font-medium cursor-pointer"
                >
                  <Server className="w-3.5 h-3.5" />
                  <span>Configure TURN</span>
                </button>
                <button
                  onClick={() => setDiagnosticsOpen(true)}
                  className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg bg-stage-surface hover:bg-white/10 border border-stage-border text-white/80 text-xs font-medium cursor-pointer"
                >
                  <Activity className="w-3.5 h-3.5" />
                  <span>Diagnostics</span>
                </button>
              </div>
            </div>
          ) : remotePeer ? (
            <div className="relative z-10 w-full h-full pointer-events-none">
              {!effectiveSwapped && !showRemoteVideoSurface && (
                <div className="pointer-events-auto w-full h-full flex flex-col items-center justify-center px-6 text-center">
                  <div className="relative flex items-center justify-center mb-5">
                    <div
                      className={`absolute w-36 h-36 rounded-full border transition-opacity duration-200 ${
                        callPhase === 'connected' && isTranslatorSpeaking
                          ? 'border-emerald-400/70 opacity-100'
                          : callPhase === 'negotiating'
                          ? 'border-amber-400/50 opacity-80'
                          : 'border-white/15 opacity-40'
                      }`}
                    />
                    <div className="w-28 h-28 rounded-full bg-stage-surface border border-stage-border flex items-center justify-center text-3xl font-semibold text-white">
                      {remotePeer.name.slice(0, 1).toUpperCase()}
                    </div>
                  </div>
                  <h2 className="text-xl font-semibold">{remotePeer.name}</h2>
                  <p className="mt-1.5 text-xs text-white/65 flex items-center justify-center gap-1.5">
                    {callPhase === 'negotiating' && <Loader2 className="w-3 h-3 animate-spin text-amber-300" />}
                    <span>
                      {getLanguage(remotePeer.language).label}
                      {' · '}
                      {callPhase === 'demo'
                        ? 'Demo mode (simulated)'
                        : callPhase === 'negotiating'
                        ? `Negotiating WebRTC (${diagnostics.iceConnectionState})`
                        : isTranslatorSpeaking
                        ? 'Playing live translation'
                        : remotePeer.muted
                        ? 'Muted'
                        : 'Connected'}
                    </span>
                  </p>
                  {callPhase === 'negotiating' && (
                    <button
                      onClick={() => setDiagnosticsOpen(true)}
                      className="mt-4 text-xs text-emerald-400 hover:underline cursor-pointer"
                    >
                      Inspect ICE &amp; signaling diagnostics
                    </button>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center px-6 text-center max-w-md">
              <div className="w-20 h-20 rounded-full bg-stage-surface border border-stage-border flex items-center justify-center mb-5">
                <Link2 className="w-8 h-8 text-emerald-400" />
              </div>
              <h2 className="text-xl font-semibold tracking-tight mb-2">Waiting for the other caller</h2>
              <p className="text-sm text-white/60 leading-relaxed mb-6">
                Share this room code or link to start a live WebRTC {sessionMode} call with simultaneous translation.
              </p>
              <div className="flex items-center gap-2 p-1.5 pl-4 rounded-xl bg-stage-surface border border-stage-border">
                <span className="font-mono text-sm tracking-wider text-white tabular-nums">{roomId}</span>
                <button
                  onClick={handleCopyInvite}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-accent hover:bg-accent-hover text-white text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
                >
                  {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedCode ? 'Copied link' : 'Copy invite'}</span>
                </button>
              </div>
              <p className="mt-4 text-xs text-white/50 font-mono">
                {connectionState === 'connected'
                  ? `Signaling ready · ${diagnostics.providerActive.toUpperCase()}`
                  : 'Connecting to signaling…'}
              </p>
            </div>
          )}

          {/* Local self-view video (draggable 4-corner WhatsApp-style PiP OR full-stage when swapped) */}
          {sessionMode === 'video' && (
            <div
              onPointerDown={!effectiveSwapped ? handlePipPointerDown : undefined}
              onPointerMove={!effectiveSwapped ? handlePipPointerMove : undefined}
              onPointerUp={!effectiveSwapped ? handlePipPointerUp : undefined}
              onPointerCancel={!effectiveSwapped ? handlePipPointerUp : undefined}
              style={
                !effectiveSwapped && (dragOffset.x !== 0 || dragOffset.y !== 0)
                  ? { transform: `translate(${dragOffset.x}px, ${dragOffset.y}px)` }
                  : undefined
              }
              className={
                effectiveSwapped
                  ? 'absolute inset-0 z-0 overflow-hidden bg-stage'
                  : `absolute ${PIP_CORNER_CLASSES[pipCorner]} z-20 w-28 sm:w-44 aspect-[3/4] sm:aspect-[4/3] rounded-2xl overflow-hidden bg-stage-surface border-2 border-white/25 shadow-2xl touch-none select-none cursor-grab active:cursor-grabbing`
              }
            >
              {videoEnabled && localStream ? (
                <>
                  <video
                    ref={localVideoRef}
                    autoPlay
                    playsInline
                    muted
                    onLoadedMetadata={() => void localVideoRef.current?.play().catch(() => {})}
                    className={`w-full h-full object-cover ${
                      facingMode === 'user' ? 'scale-x-[-1]' : ''
                    } ${beautyFilterClass}`}
                  />
                  {/* Subtle soft-light polish overlay for Natural / Glow enhancement presets */}
                  {beautyFilter !== 'off' && (
                    <div
                      className={`pointer-events-none absolute inset-0 mix-blend-soft-light ${
                        beautyFilter === 'glow'
                          ? 'bg-gradient-to-tr from-amber-200/20 via-rose-100/15 to-white/20'
                          : 'bg-gradient-to-tr from-white/10 via-transparent to-amber-100/10'
                      }`}
                    />
                  )}
                </>
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center text-white/60 text-xs">
                  <VideoOff className="w-5 h-5 mb-1" />
                  <span>Camera off</span>
                </div>
              )}

              {!effectiveSwapped && (
                <>
                  {canSwapViews && (
                    <button
                      type="button"
                      onClick={() => setPipSwapped(true)}
                      className="absolute top-1.5 right-1.5 w-7 h-7 rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center transition-colors cursor-pointer"
                      title="Swap views — show my camera full screen"
                      aria-label="Swap views"
                    >
                      <ArrowLeftRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {beautyFilter !== 'off' && (
                    <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/55 text-[9px] font-medium text-emerald-300 pointer-events-none">
                      {beautyFilter === 'glow' ? 'Glow' : 'Natural'}
                    </span>
                  )}
                  <div className="absolute bottom-1.5 left-2 right-2 flex items-center justify-between text-[11px] font-medium text-white drop-shadow pointer-events-none">
                    <span className="truncate">{displayName}</span>
                    <span className="font-mono text-white/80 uppercase">{sourceLang}</span>
                  </div>
                </>
              )}
            </div>
          )}

          {/* Voice Mode: Floating Gemini Live-style orb docked at bottom-left */}
          {translatorMode === 'voice' && (
            <TranslatorVoiceOrb
              status={translateStatus}
              error={translateError}
              sourceLang={sourceLang}
              targetLang={targetLang}
              voice={voice}
              duckMode={duckMode}
              isSolo={sessionMode === 'solo'}
              onUpdateLanguages={onUpdateLanguages}
              onUpdateVoice={onUpdateVoice}
              onSetDuckMode={onSetDuckMode}
              onRetry={onRetryTranslate}
              onSwitchToText={() => onSetTranslatorMode('text')}
              onTurnOff={() => onSetTranslatorMode('off')}
            />
          )}

          {/* Text Mode: Compact high-contrast side caption rail (never full-screen) */}
          {translatorMode === 'text' && (
            <LiveCaptionRail
              transcripts={transcripts}
              liveCaption={liveCaption}
              status={translateStatus}
              sourceLang={sourceLang}
              targetLang={targetLang}
              onSwitchToVoice={() => onSetTranslatorMode('voice')}
              onClose={() => onSetTranslatorMode('off')}
            />
          )}
        </main>

        {/* Right side drawer: Transcript & Cross-lingual Chat */}
        {drawerOpen && (
          <aside className="absolute inset-y-0 right-0 z-30 w-full sm:w-[360px] lg:static flex flex-col bg-surface text-ink border-l border-hairline shrink-0">
            <div className="flex items-center justify-between gap-2 px-4 h-12 border-b border-hairline shrink-0">
              <div className="flex items-center gap-1 p-0.5 rounded-lg bg-surface-subtle">
                <button
                  onClick={() => setDrawerTab('transcript')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    drawerTab === 'transcript'
                      ? 'bg-surface text-ink shadow-xs'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Transcript</span>
                </button>
                {sessionMode !== 'solo' && (
                  <button
                    onClick={() => setDrawerTab('chat')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      drawerTab === 'chat'
                        ? 'bg-surface text-ink shadow-xs'
                        : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>Chat</span>
                    {messages.length > 0 && (
                      <span className="font-mono text-[11px] tabular-nums text-ink-muted">
                        {messages.length}
                      </span>
                    )}
                  </button>
                )}
              </div>

              <button
                onClick={() => setDrawerOpen(false)}
                className="w-8 h-8 flex items-center justify-center rounded-md text-ink-muted hover:text-ink hover:bg-surface-subtle cursor-pointer"
                aria-label="Close panel"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {drawerTab === 'transcript' ? (
              <div className="flex-1 flex flex-col min-h-0">
                <div className="flex-1 overflow-y-auto scrollbar-quiet px-4 py-4 space-y-4">
                  {transcripts.length === 0 ? (
                    <div className="py-12 text-center">
                      <p className="text-sm font-medium text-ink">No speech captured yet</p>
                      <p className="mt-1 text-xs text-ink-muted leading-relaxed">
                        As you speak, both the original phrase and real-time translation will stream here.
                      </p>
                    </div>
                  ) : (
                    transcripts.map((entry) => (
                      <div key={entry.id} className="pb-3 border-b border-hairline last:border-b-0">
                        <div className="flex items-center gap-2 text-xs text-ink-muted mb-1">
                          <span className="font-semibold text-ink">{entry.speakerName}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono uppercase">
                            {entry.sourceLang} → {entry.targetLang}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{formatClockTime(entry.timestamp)}</span>
                        </div>
                        {entry.originalText && (
                          <p dir="auto" className="text-xs text-ink-muted leading-relaxed">
                            {entry.originalText}
                          </p>
                        )}
                        {entry.translatedText && (
                          <p dir="auto" className="mt-1 text-sm font-medium text-ink leading-relaxed">
                            {entry.translatedText}
                          </p>
                        )}
                      </div>
                    ))
                  )}

                  {summary && (
                    <div className="mt-4 pt-4 border-t border-hairline space-y-2">
                      <p className="text-xs font-semibold text-accent">Call Summary</p>
                      <h4 className="text-sm font-semibold text-ink">{summary.title}</h4>
                      <p dir="auto" className="text-xs text-ink-muted leading-relaxed">
                        {summary.summary}
                      </p>
                      {summary.keyPoints.length > 0 && (
                        <ul className="pt-1 space-y-1 text-xs text-ink list-disc pl-4">
                          {summary.keyPoints.map((pt, i) => (
                            <li key={i} dir="auto">
                              {pt}
                            </li>
                          ))}
                        </ul>
                      )}
                      {summary.actionItems.length > 0 && (
                        <div className="pt-2">
                          <p className="text-xs font-semibold text-ink mb-1">Action items</p>
                          <ul className="space-y-1 text-xs text-ink-muted list-disc pl-4">
                            {summary.actionItems.map((item, i) => (
                              <li key={i} dir="auto">
                                {item}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}
                  <div ref={transcriptEndRef} />
                </div>

                <div className="p-3 border-t border-hairline bg-canvas/50 shrink-0">
                  <button
                    onClick={onGenerateSummary}
                    disabled={summaryLoading || transcripts.length === 0}
                    className="w-full h-10 inline-flex items-center justify-center gap-2 rounded-lg bg-ink text-white text-xs font-medium hover:bg-ink/90 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  >
                    {summaryLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{summaryLoading ? 'Summarizing…' : 'Summarize transcript'}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex-1 flex flex-col min-h-0">
                <div className="flex-1 overflow-y-auto scrollbar-quiet px-4 py-4 space-y-3">
                  {messages.length === 0 ? (
                    <div className="py-12 text-center">
                      <p className="text-sm font-medium text-ink">Cross-lingual chat</p>
                      <p className="mt-1 text-xs text-ink-muted leading-relaxed">
                        Send messages in {sourceInfo.label}. They are automatically translated for the other caller.
                      </p>
                    </div>
                  ) : (
                    messages.map((m) => {
                      const translated = m.translations[sourceLang];
                      const showingOriginal = showOriginalIds[m.id];
                      const displayBody =
                        m.sourceLang !== sourceLang && translated && !showingOriginal ? translated : m.text;
                      return (
                        <div key={m.id} className="pb-2.5 border-b border-hairline last:border-b-0">
                          <div className="flex items-center justify-between text-xs text-ink-muted mb-1">
                            <div className="flex items-center gap-1.5">
                              <span className="font-semibold text-ink">{m.senderName}</span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono uppercase">{m.sourceLang}</span>
                            </div>
                            <span className="font-mono tabular-nums">{formatClockTime(m.timestamp)}</span>
                          </div>
                          <p dir="auto" className="text-sm text-ink leading-relaxed">
                            {displayBody}
                          </p>
                          {m.sourceLang !== sourceLang && translated && (
                            <button
                              onClick={() =>
                                setShowOriginalIds((prev) => ({ ...prev, [m.id]: !prev[m.id] }))
                              }
                              className="mt-1 text-[11px] font-medium text-accent hover:underline cursor-pointer"
                            >
                              {showingOriginal ? 'Show translation' : 'Show original'}
                            </button>
                          )}
                        </div>
                      );
                    })
                  )}
                  <div ref={chatEndRef} />
                </div>

                <form
                  onSubmit={handleChatSubmit}
                  className="p-3 border-t border-hairline flex items-center gap-2 shrink-0"
                >
                  <input
                    type="text"
                    value={chatDraft}
                    onChange={(e) => setChatDraft(e.target.value)}
                    placeholder={`Message in ${sourceInfo.label}…`}
                    dir="auto"
                    className="flex-1 h-10 px-3 rounded-lg bg-surface-subtle text-sm text-ink placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-accent/30"
                  />
                  <button
                    type="submit"
                    disabled={!chatDraft.trim()}
                    className="w-10 h-10 flex items-center justify-center rounded-lg bg-accent hover:bg-accent-hover text-white disabled:opacity-40 transition-colors cursor-pointer shrink-0"
                    aria-label="Send message"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              </div>
            )}
          </aside>
        )}
      </div>

      {/* Bottom call control dock */}
      <footer className="relative z-20 flex items-center justify-center gap-1.5 sm:gap-2.5 px-2.5 sm:px-4 py-3 border-t border-stage-border bg-stage shrink-0">
        <button
          onClick={onToggleMute}
          className={`w-11 h-11 sm:w-12 sm:h-12 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
            muted
              ? 'bg-white text-stage'
              : 'bg-stage-surface hover:bg-white/15 text-white border border-stage-border'
          }`}
          aria-label={muted ? 'Unmute microphone' : 'Mute microphone'}
          title={muted ? 'Unmute' : 'Mute'}
        >
          {muted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
        </button>

        {sessionMode !== 'solo' && (
          <button
            onClick={onToggleVideo}
            className={`w-11 h-11 sm:w-12 sm:h-12 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
              !videoEnabled
                ? 'bg-white text-stage'
                : 'bg-stage-surface hover:bg-white/15 text-white border border-stage-border'
            }`}
            aria-label={videoEnabled ? 'Turn camera off' : 'Turn camera on'}
            title={videoEnabled ? 'Camera off' : 'Camera on'}
          >
            {videoEnabled ? <Video className="w-5 h-5" /> : <VideoOff className="w-5 h-5" />}
          </button>
        )}

        {sessionMode === 'video' && (
          <>
            <button
              onClick={onFlipCamera}
              className="w-11 h-11 sm:w-12 sm:h-12 rounded-full flex items-center justify-center bg-stage-surface hover:bg-white/15 text-white border border-stage-border transition-colors cursor-pointer"
              aria-label="Flip camera front or rear"
              title={`Switch to ${facingMode === 'user' ? 'rear' : 'front'} camera`}
            >
              <SwitchCamera className="w-5 h-5" />
            </button>

            <div className="relative">
              {filterMenuOpen && (
                <div className="absolute bottom-14 left-1/2 -translate-x-1/2 z-40 w-[228px] p-3 rounded-2xl bg-stage-surface/95 backdrop-blur-md border border-stage-border shadow-2xl text-white text-xs space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Enhance Video</span>
                    </span>
                    <button
                      onClick={() => setFilterMenuOpen(false)}
                      className="text-white/50 hover:text-white cursor-pointer"
                      aria-label="Close filter picker"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="space-y-1">
                    {BEAUTY_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        onClick={() => onSetBeautyFilter(preset.id)}
                        className={`w-full px-2.5 py-2 rounded-xl text-left flex items-center justify-between transition-colors cursor-pointer ${
                          beautyFilter === preset.id
                            ? 'bg-emerald-600 text-white'
                            : 'bg-stage/80 hover:bg-white/10 text-white/85'
                        }`}
                      >
                        <div>
                          <p className="font-semibold text-[11px]">{preset.label}</p>
                          <p className="text-[10px] opacity-75">{preset.description}</p>
                        </div>
                        {beautyFilter === preset.id && <Check className="w-3.5 h-3.5 shrink-0" />}
                      </button>
                    ))}
                  </div>
                  <label className="flex items-center justify-between gap-2 pt-2 border-t border-stage-border text-[11px] text-white/80 cursor-pointer">
                    <span>Send filter to caller</span>
                    <input
                      type="checkbox"
                      checked={applyFilterToOutgoing}
                      onChange={(e) => onSetApplyFilterToOutgoing(e.target.checked)}
                      className="accent-emerald-500 w-4 h-4 cursor-pointer"
                    />
                  </label>
                </div>
              )}
              <button
                onClick={() => {
                  setTranslatorMenuOpen(false);
                  setFilterMenuOpen((prev) => !prev);
                }}
                className={`w-11 h-11 sm:w-12 sm:h-12 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                  beautyFilter !== 'off'
                    ? 'bg-stage-surface border border-emerald-400/70 text-emerald-300'
                    : 'bg-stage-surface hover:bg-white/15 text-white border border-stage-border'
                }`}
                aria-label="Camera enhancement and beauty filter"
                title="Beauty & Enhancement Filter"
              >
                <Sparkles className="w-5 h-5" />
              </button>
            </div>
          </>
        )}

        {/* Single unified Translator button with 2 modes (Voice Orb / Side Captions / Off) */}
        <div className="relative">
          {translatorMenuOpen && (
            <div className="absolute bottom-14 left-1/2 -translate-x-1/2 z-40 w-[240px] p-2.5 rounded-2xl bg-stage-surface/95 backdrop-blur-md border border-stage-border shadow-2xl text-white text-xs space-y-1.5">
              <div className="flex items-center justify-between px-1 pb-1 border-b border-stage-border">
                <span className="font-semibold text-[11px] flex items-center gap-1.5">
                  <Languages className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Translator Mode</span>
                </span>
                <button
                  onClick={() => setTranslatorMenuOpen(false)}
                  className="text-white/50 hover:text-white cursor-pointer"
                  aria-label="Close translator menu"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <button
                onClick={() => {
                  onSetTranslatorMode('voice');
                  setTranslatorMenuOpen(false);
                }}
                className={`w-full p-2.5 rounded-xl text-left flex items-start gap-2.5 transition-colors cursor-pointer ${
                  translatorMode === 'voice'
                    ? 'bg-accent text-white'
                    : 'hover:bg-white/10 text-white/85'
                }`}
              >
                <Volume2 className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-xs">Voice Mode</p>
                  <p className="text-[10px] opacity-80 leading-snug">
                    Floating live orb with real-time spoken translation
                  </p>
                </div>
                {translatorMode === 'voice' && <Check className="w-3.5 h-3.5 shrink-0 mt-0.5" />}
              </button>

              <button
                onClick={() => {
                  onSetTranslatorMode('text');
                  setTranslatorMenuOpen(false);
                }}
                className={`w-full p-2.5 rounded-xl text-left flex items-start gap-2.5 transition-colors cursor-pointer ${
                  translatorMode === 'text'
                    ? 'bg-accent text-white'
                    : 'hover:bg-white/10 text-white/85'
                }`}
              >
                <Captions className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-xs">Text Mode</p>
                  <p className="text-[10px] opacity-80 leading-snug">
                    Compact side captions, original voice stays clear
                  </p>
                </div>
                {translatorMode === 'text' && <Check className="w-3.5 h-3.5 shrink-0 mt-0.5" />}
              </button>

              <button
                onClick={() => {
                  onSetTranslatorMode('off');
                  setTranslatorMenuOpen(false);
                }}
                className={`w-full px-2.5 py-2 rounded-xl text-left flex items-center gap-2.5 transition-colors cursor-pointer ${
                  translatorMode === 'off'
                    ? 'bg-white/15 text-white'
                    : 'hover:bg-white/10 text-white/70'
                }`}
              >
                <Power className="w-3.5 h-3.5 shrink-0" />
                <span className="font-medium text-[11px] flex-1">Turn Translator Off</span>
                {translatorMode === 'off' && <Check className="w-3.5 h-3.5 shrink-0" />}
              </button>
            </div>
          )}

          <button
            onClick={() => {
              setFilterMenuOpen(false);
              setTranslatorMenuOpen((prev) => !prev);
            }}
            className={`h-11 sm:h-12 px-3 sm:px-4 rounded-full inline-flex items-center gap-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              translatorMode !== 'off'
                ? 'bg-accent hover:bg-accent-hover text-white'
                : 'bg-stage-surface hover:bg-white/15 text-white/80 border border-stage-border'
            }`}
            title="Choose Translator Mode (Voice Orb, Side Captions, or Off)"
          >
            {translatorMode === 'text' ? (
              <Captions className="w-4 h-4" />
            ) : (
              <Volume2 className="w-4 h-4" />
            )}
            <span className="hidden sm:inline">
              {translatorMode === 'voice'
                ? 'Translator · Voice'
                : translatorMode === 'text'
                ? 'Translator · Text'
                : 'Translator Off'}
            </span>
          </button>
        </div>

        <button
          onClick={() => setSettingsOpen((prev) => !prev)}
          className="w-11 h-11 sm:w-12 sm:h-12 rounded-full flex items-center justify-center bg-stage-surface hover:bg-white/15 text-white border border-stage-border transition-colors cursor-pointer"
          aria-label="Audio and language settings"
          title="Settings"
        >
          <SlidersHorizontal className="w-5 h-5" />
        </button>

        <button
          onClick={() => setDrawerOpen((prev) => !prev)}
          className={`w-11 h-11 sm:w-12 sm:h-12 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
            drawerOpen
              ? 'bg-white text-stage'
              : 'bg-stage-surface hover:bg-white/15 text-white border border-stage-border'
          }`}
          aria-label="Toggle transcript and chat drawer"
          title="Transcript & Chat"
        >
          <MessageSquare className="w-5 h-5" />
        </button>

        <button
          onClick={onEndCall}
          className="h-11 sm:h-12 px-3.5 sm:px-5 rounded-full inline-flex items-center gap-2 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ml-0.5"
          aria-label="End call"
        >
          <PhoneOff className="w-4 h-4" />
          <span className="hidden sm:inline">End</span>
        </button>
      </footer>
    </div>
  );
}
