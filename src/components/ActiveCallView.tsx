import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Bluetooth,
  Captions,
  Check,
  FileText,
  Languages,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  Power,
  RefreshCw,
  Send,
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
  VideoFilterSettings,
} from '../shared/types';
import { ActiveSessionMode } from '../hooks/useCallSession';
import { formatClockTime, formatDuration } from '../utils/storage';
import { AR_OVERLAYS, BEAUTY_PRESETS } from '../utils/videoFilters';
import { LiveCaptionRail } from './LiveCaptionRail';
import { TranslatorVoiceOrb } from './TranslatorVoiceOrb';

const CALLER_AVATAR = '/src/assets/images/avatar_caller_portrait_1798462570092.jpg';

type PipCorner = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';

const BEAUTY_TAILWIND_FILTER: Record<BeautyFilterPreset, string> = {
  off: '',
  natural: 'brightness-[1.06] contrast-[1.04] saturate-[1.07]',
  glow: 'brightness-[1.13] contrast-[1.01] saturate-[1.12] sepia-[0.06]',
  glam: 'brightness-[1.14] contrast-[1.06] saturate-[1.18] hue-rotate-[-3deg]',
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
  videoFilterSettings: VideoFilterSettings;
  applyFilterToOutgoing: boolean;
  translatorMode: TranslatorMode;
  sourceLang: string;
  targetLang: string;
  voice: PresetVoice;
  duckMode: DuckMode;
  displayName: string;
  peerDisplayName?: string;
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
  onOpenNetworkSettings?: () => void;
  onSetAutoplayBlocked: (blocked: boolean) => void;
  onUnlockAudio: () => void;
  onToggleMute: () => void;
  onToggleVideo: () => void;
  onFlipCamera: () => void;
  onSetBeautyFilter: (preset: BeautyFilterPreset) => void;
  onSetVideoFilterSettings: (
    updater: VideoFilterSettings | ((prev: VideoFilterSettings) => VideoFilterSettings)
  ) => void;
  onSetApplyFilterToOutgoing: (enabled: boolean) => void;
  bluetoothEnabled?: boolean;
  hasBluetoothDevice?: boolean;
  audioRouteMode?: 'earpiece' | 'speaker' | 'bluetooth';
  selectedAudioOutputId?: string;
  onToggleBluetoothAudio?: () => void;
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
    videoFilterSettings,
    applyFilterToOutgoing,
    translatorMode,
    sourceLang,
    targetLang,
    voice,
    duckMode,
    displayName,
    peerDisplayName,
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
    onSetVideoFilterSettings,
    onSetApplyFilterToOutgoing,
    bluetoothEnabled = false,
    hasBluetoothDevice = false,
    audioRouteMode = 'speaker',
    selectedAudioOutputId = '',
    onToggleBluetoothAudio,
    onSetTranslatorMode,
    onUpdateLanguages,
    onUpdateVoice,
    onSetDuckMode,
    onSendChat,
    onGenerateSummary,
    onCopyInvite,
  } = props;

  void roomId;
  void connectionState;
  void translateState;
  void translateStatus;
  void onCopyInvite;
  void onOpenNetworkSettings;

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
  const [translatorMenuOpen, setTranslatorMenuOpen] = useState(false);
  const [filterMenuOpen, setFilterMenuOpen] = useState(false);
  const [pipCorner, setPipCorner] = useState<PipCorner>('top-right');
  const [pipSwapped, setPipSwapped] = useState(false);
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [chatDraft, setChatDraft] = useState('');
  const [showOriginalIds, setShowOriginalIds] = useState<Record<string, boolean>>({});
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [remoteHasFrames, setRemoteHasFrames] = useState(false);

  const sourceInfo = getLanguage(sourceLang);
  const targetInfo = getLanguage(targetLang);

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
  }, [localStream, videoEnabled, facingMode, pipSwapped, sessionMode]);

  // Route remote audio output to selected Bluetooth/headset sink when browser supports setSinkId
  useEffect(() => {
    const audioEl = remoteAudioRef.current as (HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> }) | null;
    const videoEl = remoteVideoRef.current as (HTMLVideoElement & { setSinkId?: (id: string) => Promise<void> }) | null;
    const targetSink = selectedAudioOutputId || '';
    if (audioEl && typeof audioEl.setSinkId === 'function') {
      void audioEl.setSinkId(targetSink).catch(() => {});
    }
    if (videoEl && typeof videoEl.setSinkId === 'function') {
      void videoEl.setSinkId(targetSink).catch(() => {});
    }
  }, [selectedAudioOutputId, remoteStream]);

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
  const effectiveBeautyPreset: BeautyFilterPreset = videoFilterSettings.maxFpsMode
    ? 'off'
    : videoFilterSettings.preset ?? beautyFilter;
  const effectiveArOverlay = videoFilterSettings.maxFpsMode ? 'none' : videoFilterSettings.arOverlay;
  const effectiveZoom = videoFilterSettings.maxFpsMode ? 1 : videoFilterSettings.zoom;
  const hasAnyActiveFilter =
    !videoFilterSettings.maxFpsMode &&
    (effectiveBeautyPreset !== 'off' || effectiveArOverlay !== 'none' || effectiveZoom > 1.01);
  const beautyFilterClass = BEAUTY_TAILWIND_FILTER[effectiveBeautyPreset];
  const remoteVideoTrack = remoteStream?.getVideoTracks()[0];
  const hasRemoteVideoTrack = Boolean(
    remoteVideoTrack &&
      remoteVideoTrack.readyState === 'live' &&
      (!remoteVideoTrack.muted || remoteHasFrames)
  );
  const isVideoLayout = sessionMode === 'video' || videoEnabled || hasRemoteVideoTrack;
  const canSwapViews = isVideoLayout && Boolean(remotePeer) && callPhase !== 'failed';
  const effectiveSwapped = canSwapViews && pipSwapped;
  const showRemoteVideoSurface =
    Boolean(remotePeer) &&
    isVideoLayout &&
    remotePeer?.videoEnabled !== false &&
    hasRemoteVideoTrack;

  const isSameLanguage = sourceLang === targetLang;
  const permissionNeedsAction =
    mediaPermissionState === 'denied' ||
    mediaPermissionState === 'missing' ||
    mediaPermissionState === 'busy' ||
    mediaPermissionState === 'unsupported';

  const headerPeerLabel =
    sessionMode === 'solo'
      ? 'كابينة المترجم الفوري'
      : remotePeer?.name || peerDisplayName || (isVideoLayout ? 'مكالمة فيديو' : 'مكالمة صوتية');

  const statusPillLabel =
    callPhase === 'connected'
      ? 'متصل'
      : callPhase === 'negotiating'
      ? 'جاري الاتصال...'
      : callPhase === 'failed'
      ? 'فشل الاتصال'
      : callPhase === 'demo'
      ? 'معاينة'
      : 'يرن...';

  const statusDotColor =
    callPhase === 'failed'
      ? 'bg-red-400'
      : callPhase === 'connected'
      ? 'bg-emerald-400'
      : callPhase === 'negotiating'
      ? 'bg-amber-400 animate-pulse'
      : 'bg-white/50 animate-pulse';

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-stage text-white overflow-hidden">
      {/* Minimal clean call header */}
      <header className="relative z-20 flex items-center justify-between gap-2 sm:gap-4 px-3 sm:px-6 min-h-14 pt-[env(safe-area-inset-top)] border-b border-stage-border bg-stage/95 backdrop-blur-md shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="text-sm sm:text-base font-semibold tracking-tight truncate">
            {headerPeerLabel}
          </span>
          <span className="text-xs font-mono text-white/70 tabular-nums whitespace-nowrap shrink-0">
            {formatDuration(durationSec)}
          </span>
          {sessionMode !== 'solo' && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-stage-surface border border-stage-border text-[11px] font-medium text-white/85 whitespace-nowrap shrink-0">
              <span className={`w-1.5 h-1.5 rounded-full ${statusDotColor}`} />
              <span>{statusPillLabel}</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => setSettingsOpen((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg bg-stage-surface hover:bg-white/10 border border-stage-border text-xs font-medium text-white/90 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Languages className="w-3.5 h-3.5 text-emerald-400" />
            <span className="hidden sm:inline">{sourceInfo.nativeLabel}</span>
            <span className="sm:hidden uppercase font-mono">{sourceLang}</span>
            <ArrowLeftRight className="w-3 h-3 text-white/40" />
            <span className="hidden sm:inline">{targetInfo.nativeLabel}</span>
            <span className="sm:hidden uppercase font-mono">{targetLang}</span>
          </button>
        </div>
      </header>

      {/* Main call viewport + optional drawer */}
      <div className="relative flex-1 flex min-h-0 overflow-hidden">
        {/* Stage */}
        <main
          ref={stageRef}
          className="relative flex-1 flex flex-col items-center justify-center min-w-0 min-h-0 bg-stage overflow-hidden"
        >
          {/* Actionable Microphone / Camera Permission Banner */}
          {permissionNeedsAction && (
            <div className="absolute top-12 left-4 right-4 z-30 flex items-center justify-center pointer-events-none">
              <div className="pointer-events-auto max-w-xl w-full p-4 rounded-xl bg-amber-950/95 border border-amber-400/40 text-amber-50 shadow-2xl space-y-2.5">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-xs font-semibold">
                      {mediaPermissionState === 'missing'
                        ? 'لم يتم العثور على الميكروفون أو الكاميرا'
                        : mediaPermissionState === 'busy'
                        ? 'الميكروفون أو الكاميرا قيد الاستخدام في تطبيق آخر'
                        : mediaPermissionState === 'unsupported'
                        ? 'الوصول إلى الوسائط يتطلب اتصال HTTPS'
                        : 'تم حظر إذن الميكروفون والكاميرا'}
                    </p>
                    <p className="text-[11px] text-amber-100/85 leading-relaxed">
                      {mediaError}
                    </p>
                    <p className="text-[11px] text-amber-200/75 leading-relaxed">
                      <strong>المتصفح:</strong> اضغط أيقونة القفل/الإعدادات بجانب العنوان ← سماح للميكروفون والكاميرا.{' '}
                      <strong>تطبيق أندرويد:</strong> الإعدادات ← التطبيقات ← HUMMi ← الأذونات ← سماح للميكروفون والكاميرا.
                    </p>
                  </div>
                </div>
                <div className="flex items-center justify-end gap-2">
                  <button
                    onClick={onRetryPermissions}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>إعادة محاولة الأذونات</span>
                  </button>
                </div>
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
                      <span>إعادة المحاولة</span>
                    </button>
                  )}
                  {callNotice && (
                    <button
                      onClick={onDismissNotice}
                      className="text-white/50 hover:text-white cursor-pointer"
                      aria-label="إغلاق التنبيه"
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
                <span>اضغط لتفعيل صوت المكالمة والترجمة</span>
              </button>
            </div>
          )}

          {/* Language & audio popover */}
          {settingsOpen && (
            <div className="absolute top-3 right-3 sm:right-6 z-40 w-[320px] max-w-[calc(100vw-24px)] p-4 rounded-xl bg-stage-surface border border-stage-border shadow-2xl">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold">إعدادات المكالمة والترجمة</h3>
                <button
                  onClick={() => setSettingsOpen(false)}
                  className="w-7 h-7 flex items-center justify-center rounded-md text-white/60 hover:text-white hover:bg-white/10 cursor-pointer"
                  aria-label="إغلاق الإعدادات"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2.5">
                  <label className="block">
                    <span className="text-white/60 block mb-1">أتحدث</span>
                    <select
                      value={sourceLang}
                      onChange={(e) => onUpdateLanguages(e.target.value, targetLang)}
                      className="w-full h-9 px-2.5 rounded-lg bg-stage border border-stage-border text-white text-xs focus:outline-none focus:ring-1 focus:ring-emerald-500"
                    >
                      {SUPPORTED_LANGUAGES.map((l) => (
                        <option key={l.code} value={l.code}>
                          {l.nativeLabel} ({l.label})
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="text-white/60 block mb-1">الترجمة إلى</span>
                    <select
                      value={targetLang}
                      onChange={(e) => onUpdateLanguages(sourceLang, e.target.value)}
                      className="w-full h-9 px-2.5 rounded-lg bg-stage border border-stage-border text-white text-xs focus:outline-none focus:ring-1 focus:ring-emerald-500"
                    >
                      {SUPPORTED_LANGUAGES.map((l) => (
                        <option key={l.code} value={l.code}>
                          {l.nativeLabel} ({l.label})
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <label className="block">
                  <span className="text-white/60 block mb-1">صوت المترجم</span>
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
                      <span className="text-white/60 block mb-1.5">الصوت الأصلي للمتصل</span>
                      <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-stage border border-stage-border">
                        {(
                          [
                            { id: 'duck', label: 'خفض 14%' },
                            { id: 'mute_original', label: 'كتم' },
                            { id: 'mix', label: 'كامل' },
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
                    title="إرجاع العرض"
                    aria-label="تبديل العرض"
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
                  ? 'الميكروفون مكتوم'
                  : isTranslatorSpeaking
                  ? `يتحدث الترجمة إلى ${targetInfo.nativeLabel}`
                  : translateStatus === 'translating'
                  ? `جاري الترجمة إلى ${targetInfo.nativeLabel}…`
                  : translateStatus === 'error'
                  ? 'الترجمة غير متاحة'
                  : `تحدث بشكل طبيعي باللغة ${sourceInfo.nativeLabel}`}
              </h2>
              <p className="text-sm text-white/60 leading-relaxed max-w-sm">
                {translateStatus === 'error'
                  ? translateError || 'تعذر الوصول إلى خدمة الترجمة الفورية.'
                  : `يستمع المترجم فوراً ويعرض نصاً ثنائي اللغة مع تشغيل الترجمة الصوتية إلى ${targetInfo.nativeLabel}.`}
              </p>

              <div className="mt-6 w-56 h-1.5 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-emerald-400 transition-transform duration-100 origin-left"
                  style={{ transform: `scaleX(${Math.max(0.02, localMicLevel)})` }}
                />
              </div>
              <p className="mt-2.5 text-xs text-white/45 font-mono tabular-nums">
                16 kHz PCM in · 24 kHz PCM out · {voice === 'mirror' ? 'محاكاة الصوت' : voice}
              </p>
            </div>
          ) : callPhase === 'failed' ? (
            <div className="relative z-10 flex flex-col items-center justify-center px-6 text-center max-w-md space-y-4">
              <div className="w-16 h-16 rounded-full bg-red-950/70 border border-red-500/40 flex items-center justify-center">
                <AlertTriangle className="w-7 h-7 text-red-400" />
              </div>
              <div className="space-y-1.5">
                <h2 className="text-xl font-semibold tracking-tight">تعذر الاتصال</h2>
                <p className="text-xs sm:text-sm text-white/70 leading-relaxed">
                  فشل الاتصال المباشر بسبب ظروف الشبكة. يمكنك المحاولة مرة أخرى الآن.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                <button
                  onClick={onRetryIce}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-accent hover:bg-accent-hover text-white text-xs font-semibold cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>إعادة المحاولة</span>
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
                      {getLanguage(remotePeer.language).nativeLabel}
                      {' · '}
                      {callPhase === 'demo'
                        ? 'وضع المعاينة'
                        : callPhase === 'negotiating'
                        ? 'جاري الاتصال...'
                        : isTranslatorSpeaking
                        ? 'الترجمة الفورية نشطة'
                        : remotePeer.muted
                        ? 'الميكروفون مكتوم'
                        : 'متصل'}
                    </span>
                  </p>
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center px-6 text-center max-w-md">
              <div className="relative flex items-center justify-center mb-5">
                <div className="absolute w-28 h-28 rounded-full border border-emerald-400/35 animate-ping" />
                <div className="relative w-24 h-24 rounded-full bg-stage-surface border border-emerald-400/40 flex items-center justify-center text-2xl font-bold text-emerald-400">
                  {peerDisplayName ? (
                    peerDisplayName.slice(0, 1).toUpperCase()
                  ) : isVideoLayout ? (
                    <Video className="w-9 h-9" />
                  ) : (
                    <Phone className="w-9 h-9" />
                  )}
                </div>
              </div>
              <h2 className="text-xl font-semibold tracking-tight mb-1.5">
                {peerDisplayName || (isVideoLayout ? 'مكالمة فيديو' : 'مكالمة صوتية')}
              </h2>
              <p className="text-xs text-white/65">جاري الاتصال...</p>
            </div>
          )}

          {/* Local self-view video (draggable 4-corner WhatsApp-style PiP OR full-stage when swapped) */}
          {isVideoLayout && (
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
                    style={{
                      transform: `${facingMode === 'user' ? 'scaleX(-1) ' : ''}scale(${effectiveZoom.toFixed(2)})`,
                    }}
                    className={`w-full h-full object-cover transition-transform duration-150 ${beautyFilterClass}`}
                  />
                  {/* Subtle soft-light polish overlay for enhancement presets */}
                  {effectiveBeautyPreset !== 'off' && (
                    <div
                      className={`pointer-events-none absolute inset-0 mix-blend-soft-light ${
                        effectiveBeautyPreset === 'glam'
                          ? 'bg-gradient-to-tr from-rose-300/25 via-amber-100/15 to-white/25'
                          : effectiveBeautyPreset === 'glow'
                          ? 'bg-gradient-to-tr from-amber-200/20 via-rose-100/15 to-white/20'
                          : 'bg-gradient-to-tr from-white/10 via-transparent to-amber-100/10'
                      }`}
                    />
                  )}
                  {/* Lightweight SVG AR face filter overlay in local preview */}
                  {effectiveArOverlay !== 'none' && (
                    <svg
                      viewBox="0 0 200 200"
                      className="pointer-events-none absolute inset-0 w-full h-full"
                      aria-hidden="true"
                    >
                      {effectiveArOverlay === 'glasses' && (
                        <g stroke="#111B21" strokeWidth="3.2" fill="rgba(0,168,132,0.3)">
                          <rect x="52" y="68" width="38" height="22" rx="9" />
                          <rect x="110" y="68" width="38" height="22" rx="9" />
                          <line x1="90" y1="77" x2="110" y2="77" />
                        </g>
                      )}
                      {effectiveArOverlay === 'sunglasses' && (
                        <g stroke="#E2E8F0" strokeWidth="2.5" fill="rgba(10,18,24,0.92)">
                          <rect x="48" y="68" width="44" height="24" rx="10" />
                          <rect x="108" y="68" width="44" height="24" rx="10" />
                          <line x1="92" y1="78" x2="108" y2="78" />
                        </g>
                      )}
                      {effectiveArOverlay === 'hearts' && (
                        <g fill="#FB7185">
                          <path d="M44 58c-6-10-18-6-16 4 1 6 10 12 16 16 6-4 15-10 16-16 2-10-10-14-16-4z" />
                          <path d="M156 54c-5-8-14-5-13 3 1 5 8 10 13 13 5-3 12-8 13-13 1-8-8-11-13-3z" />
                        </g>
                      )}
                      {effectiveArOverlay === 'blush' && (
                        <g fill="#FB7185" opacity="0.45">
                          <ellipse cx="64" cy="112" rx="16" ry="8" />
                          <ellipse cx="136" cy="112" rx="16" ry="8" />
                        </g>
                      )}
                      {effectiveArOverlay === 'ears' && (
                        <g>
                          <polygon points="56,56 68,20 84,50" fill="#202C33" stroke="#F9A8D4" strokeWidth="2.5" />
                          <polygon points="62,50 69,30 78,47" fill="#F472B6" />
                          <polygon points="144,56 132,20 116,50" fill="#202C33" stroke="#F9A8D4" strokeWidth="2.5" />
                          <polygon points="138,50 131,30 122,47" fill="#F472B6" />
                        </g>
                      )}
                      {effectiveArOverlay === 'crown' && (
                        <polygon
                          points="68,48 74,24 90,38 100,18 110,38 126,24 132,48"
                          fill="#FACC15"
                          stroke="#CA8A04"
                          strokeWidth="2.5"
                          strokeLinejoin="round"
                        />
                      )}
                      {effectiveArOverlay === 'sparkles' && (
                        <g>
                          <path d="M46 46l4 10 10 4-10 4-4 10-4-10-10-4 10-4z" fill="#FEF08A" />
                          <path d="M154 52l3 8 8 3-8 3-3 8-3-8-8-3 8-3z" fill="#6EE7B7" />
                          <path d="M52 132l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" fill="#6EE7B7" />
                          <path d="M148 126l4 9 9 4-9 4-4 9-4-9-9-4 9-4z" fill="#FEF08A" />
                        </g>
                      )}
                    </svg>
                  )}
                </>
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center text-white/60 text-xs">
                  <VideoOff className="w-5 h-5 mb-1" />
                  <span>الكاميرا مغلقة</span>
                </div>
              )}

              {!effectiveSwapped && (
                <>
                  {canSwapViews && (
                    <button
                      type="button"
                      onClick={() => setPipSwapped(true)}
                      className="absolute top-1.5 right-1.5 w-7 h-7 rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center transition-colors cursor-pointer"
                      title="تبديل العرض — عرض كاميرتي بملء الشاشة"
                      aria-label="تبديل العرض"
                    >
                      <ArrowLeftRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {hasAnyActiveFilter && (
                    <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/55 text-[9px] font-medium text-emerald-300 pointer-events-none">
                      {effectiveArOverlay !== 'none'
                        ? AR_OVERLAYS.find((o) => o.id === effectiveArOverlay)?.emoji
                        : BEAUTY_PRESETS.find((b) => b.id === effectiveBeautyPreset)?.label}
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
                  <span>النص</span>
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
                    <span>الدردشة</span>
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
                aria-label="إغلاق اللوحة"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {drawerTab === 'transcript' ? (
              <div className="flex-1 flex flex-col min-h-0">
                <div className="flex-1 overflow-y-auto scrollbar-quiet px-4 py-4 space-y-4">
                  {transcripts.length === 0 ? (
                    <div className="py-12 text-center">
                      <p className="text-sm font-medium text-ink">لا يوجد كلام مسجّل بعد</p>
                      <p className="mt-1 text-xs text-ink-muted leading-relaxed">
                        أثناء حديثك، سيظهر النص الأصلي والترجمة الفورية هنا مباشرة.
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
                          <p dir="auto" className="text-sm font-bold text-ink leading-relaxed">
                            {entry.originalText}
                          </p>
                        )}
                        {entry.translatedText && (
                          <p dir="auto" className="mt-1 text-xs font-normal text-emerald-300/90 leading-relaxed">
                            {entry.translatedText}
                          </p>
                        )}
                      </div>
                    ))
                  )}

                  {summary && (
                    <div className="mt-4 pt-4 border-t border-hairline space-y-2">
                      <p className="text-xs font-semibold text-accent">ملخص المكالمة</p>
                      <h4 className="text-sm font-semibold text-ink">{summary.title}</h4>
                      <p dir="auto" className="text-xs text-ink-muted leading-relaxed">
                        {summary.summary}
                      </p>
                      {summary.keyPoints.length > 0 && (
                        <ul className="pt-1 space-y-1 text-xs text-ink list-disc pr-4">
                          {summary.keyPoints.map((pt, i) => (
                            <li key={i} dir="auto">
                              {pt}
                            </li>
                          ))}
                        </ul>
                      )}
                      {summary.actionItems.length > 0 && (
                        <div className="pt-2">
                          <p className="text-xs font-semibold text-ink mb-1">خطوات العمل</p>
                          <ul className="space-y-1 text-xs text-ink-muted list-disc pr-4">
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
                    className="w-full h-10 inline-flex items-center justify-center gap-2 rounded-lg bg-accent-hover text-[#0B141A] text-xs font-semibold hover:bg-accent disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  >
                    {summaryLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{summaryLoading ? 'جاري التلخيص…' : 'تلخيص المحادثة'}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex-1 flex flex-col min-h-0">
                <div className="flex-1 overflow-y-auto scrollbar-quiet px-4 py-4 space-y-3">
                  {messages.length === 0 ? (
                    <div className="py-12 text-center">
                      <p className="text-sm font-medium text-ink">دردشة متعددة اللغات</p>
                      <p className="mt-1 text-xs text-ink-muted leading-relaxed">
                        أرسل رسائلك باللغة {sourceInfo.nativeLabel} وستُترجم تلقائياً للطرف الآخر.
                      </p>
                    </div>
                  ) : (
                    messages.map((m) => {
                      const translated = m.translations?.[sourceLang] || m.translation || '';
                      const showingOriginal = showOriginalIds[m.id];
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
                          <p dir="auto" className="text-sm font-bold text-ink leading-relaxed">
                            {m.text}
                          </p>
                          {translated && translated !== m.text && !showingOriginal && (
                            <p dir="auto" className="mt-0.5 text-xs font-normal text-emerald-300/90 leading-relaxed">
                              {translated}
                            </p>
                          )}
                          {translated && translated !== m.text && (
                            <button
                              onClick={() =>
                                setShowOriginalIds((prev) => ({ ...prev, [m.id]: !prev[m.id] }))
                              }
                              className="mt-1 text-[11px] font-medium text-accent hover:underline cursor-pointer"
                            >
                              {showingOriginal ? 'إظهار الترجمة' : 'إخفاء الترجمة'}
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
                    placeholder={`رسالة باللغة ${sourceInfo.nativeLabel}…`}
                    dir="auto"
                    className="flex-1 h-10 px-3 rounded-lg bg-surface-subtle text-sm text-ink placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-accent/30"
                  />
                  <button
                    type="submit"
                    disabled={!chatDraft.trim()}
                    className="w-10 h-10 flex items-center justify-center rounded-lg bg-accent hover:bg-accent-hover text-white disabled:opacity-40 transition-colors cursor-pointer shrink-0"
                    aria-label="إرسال رسالة"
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
      <footer className="relative z-20 flex items-center justify-center gap-1.5 sm:gap-2.5 px-2.5 sm:px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] border-t border-stage-border bg-stage shrink-0">
        <button
          onClick={onToggleMute}
          className={`w-11 h-11 sm:w-12 sm:h-12 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
            muted
              ? 'bg-white text-stage'
              : 'bg-stage-surface hover:bg-white/15 text-white border border-stage-border'
          }`}
          aria-label={muted ? 'إلغاء كتم الميكروفون' : 'كتم الميكروفون'}
          title={muted ? 'إلغاء الكتم' : 'كتم'}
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
            aria-label={videoEnabled ? 'إيقاف الكاميرا' : 'تشغيل الكاميرا'}
            title={videoEnabled ? 'إيقاف الكاميرا' : 'تشغيل الكاميرا'}
          >
            {videoEnabled ? <Video className="w-5 h-5" /> : <VideoOff className="w-5 h-5" />}
          </button>
        )}

        {isVideoLayout && (
          <>
            <button
              onClick={onFlipCamera}
              className="w-11 h-11 sm:w-12 sm:h-12 rounded-full flex items-center justify-center bg-stage-surface hover:bg-white/15 text-white border border-stage-border transition-colors cursor-pointer"
              aria-label="تبديل الكاميرا"
              title={`التبديل إلى الكاميرا ${facingMode === 'user' ? 'الخلفية' : 'الأمامية'}`}
            >
              <SwitchCamera className="w-5 h-5" />
            </button>

            <div className="relative">
              {filterMenuOpen && (
                <div
                  dir="rtl"
                  className="absolute bottom-14 left-1/2 -translate-x-1/2 z-40 w-[268px] max-w-[calc(100vw-24px)] p-3 rounded-2xl bg-stage-surface/95 backdrop-blur-md border border-stage-border shadow-2xl text-white text-xs space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                      <span>فلاتر الوجه والتجميل</span>
                    </span>
                    <button
                      onClick={() => setFilterMenuOpen(false)}
                      className="text-white/50 hover:text-white cursor-pointer"
                      aria-label="إغلاق الفلاتر"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Performance / Max FPS toggle */}
                  <label className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-stage/90 border border-white/10 cursor-pointer">
                    <div>
                      <p className="font-semibold text-[11px]">أقصى سلاسة (FPS)</p>
                      <p className="text-[10px] text-white/55">إيقاف كل الفلاتر لأقصى سرعة</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={videoFilterSettings.maxFpsMode}
                      onChange={(e) =>
                        onSetVideoFilterSettings((prev) => ({
                          ...prev,
                          maxFpsMode: e.target.checked,
                        }))
                      }
                      className="accent-emerald-500 w-4 h-4 cursor-pointer"
                    />
                  </label>

                  {/* Low-FPS Eco Mode toggle for mid-range Android */}
                  <label className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-stage/70 border border-white/10 cursor-pointer">
                    <div>
                      <p className="font-semibold text-[11px]">وضع توفير المعالج (12 FPS)</p>
                      <p className="text-[10px] text-white/55">فلاتر أكثر سلاسة على أندرويد</p>
                    </div>
                    <input
                      type="checkbox"
                      disabled={videoFilterSettings.maxFpsMode}
                      checked={Boolean(videoFilterSettings.lowFpsMode)}
                      onChange={(e) =>
                        onSetVideoFilterSettings((prev) => ({
                          ...prev,
                          lowFpsMode: e.target.checked,
                        }))
                      }
                      className="accent-emerald-500 w-4 h-4 cursor-pointer"
                    />
                  </label>

                  {/* Face / Framing Zoom */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-white/75">تقريب الوجه والإطار</span>
                      <span className="font-mono text-emerald-300">{videoFilterSettings.zoom.toFixed(2)}x</span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={1.45}
                      step={0.05}
                      disabled={videoFilterSettings.maxFpsMode}
                      value={videoFilterSettings.zoom}
                      onChange={(e) =>
                        onSetVideoFilterSettings((prev) => ({
                          ...prev,
                          zoom: parseFloat(e.target.value),
                          maxFpsMode: false,
                        }))
                      }
                      className="w-full accent-emerald-500 cursor-pointer"
                    />
                  </div>

                  {/* Beauty presets */}
                  <div className="space-y-1">
                    <p className="text-[10px] font-semibold text-white/55">الإضاءة وتحسين البشرة</p>
                    <div className="grid grid-cols-2 gap-1.5">
                      {BEAUTY_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          onClick={() => onSetBeautyFilter(preset.id)}
                          className={`px-2.5 py-2 rounded-xl text-right flex items-center justify-between transition-colors cursor-pointer ${
                            effectiveBeautyPreset === preset.id
                              ? 'bg-emerald-600 text-white'
                              : 'bg-stage/80 hover:bg-white/10 text-white/85'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-[11px] truncate">{preset.label}</p>
                          </div>
                          {effectiveBeautyPreset === preset.id && <Check className="w-3.5 h-3.5 shrink-0" />}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* AR Face Overlays */}
                  <div className="space-y-1">
                    <p className="text-[10px] font-semibold text-white/55">فلاتر وملصقات الوجه</p>
                    <div className="grid grid-cols-4 gap-1">
                      {AR_OVERLAYS.map((overlay) => (
                        <button
                          key={overlay.id}
                          onClick={() =>
                            onSetVideoFilterSettings((prev) => ({
                              ...prev,
                              arOverlay: overlay.id,
                              maxFpsMode: overlay.id === 'none' ? prev.maxFpsMode : false,
                            }))
                          }
                          className={`py-1.5 px-1 rounded-xl flex flex-col items-center gap-0.5 transition-colors cursor-pointer ${
                            effectiveArOverlay === overlay.id
                              ? 'bg-emerald-600 text-white'
                              : 'bg-stage/80 hover:bg-white/10 text-white/80'
                          }`}
                          title={overlay.label}
                        >
                          <span className="text-sm leading-none">{overlay.emoji}</span>
                          <span className="text-[9px] truncate w-full text-center">{overlay.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <label className="flex items-center justify-between gap-2 pt-2 border-t border-stage-border text-[11px] text-white/80 cursor-pointer">
                    <span>إرسال الفلتر للطرف الآخر</span>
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
                  hasAnyActiveFilter
                    ? 'bg-stage-surface border border-emerald-400/70 text-emerald-300'
                    : 'bg-stage-surface hover:bg-white/15 text-white border border-stage-border'
                }`}
                aria-label="فلاتر الوجه والتجميل"
                title="فلاتر الوجه والتجميل"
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
                  <span>وضع المترجم</span>
                </span>
                <button
                  onClick={() => setTranslatorMenuOpen(false)}
                  className="text-white/50 hover:text-white cursor-pointer"
                  aria-label="إغلاق قائمة المترجم"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <button
                onClick={() => {
                  onSetTranslatorMode('voice');
                  setTranslatorMenuOpen(false);
                }}
                className={`w-full p-2.5 rounded-xl text-right flex items-start gap-2.5 transition-colors cursor-pointer ${
                  translatorMode === 'voice'
                    ? 'bg-accent text-white'
                    : 'hover:bg-white/10 text-white/85'
                }`}
              >
                <Volume2 className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-xs">الوضع الصوتي</p>
                  <p className="text-[10px] opacity-80 leading-snug">
                    كرة مترجم عائمة مع ترجمة صوتية فورية
                  </p>
                </div>
                {translatorMode === 'voice' && <Check className="w-3.5 h-3.5 shrink-0 mt-0.5" />}
              </button>

              <button
                onClick={() => {
                  onSetTranslatorMode('text');
                  setTranslatorMenuOpen(false);
                }}
                className={`w-full p-2.5 rounded-xl text-right flex items-start gap-2.5 transition-colors cursor-pointer ${
                  translatorMode === 'text'
                    ? 'bg-accent text-white'
                    : 'hover:bg-white/10 text-white/85'
                }`}
              >
                <Captions className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-xs">الوضع النصي</p>
                  <p className="text-[10px] opacity-80 leading-snug">
                    ترجمة نصية جانبية مع بقاء الصوت الأصلي واضحاً
                  </p>
                </div>
                {translatorMode === 'text' && <Check className="w-3.5 h-3.5 shrink-0 mt-0.5" />}
              </button>

              <button
                onClick={() => {
                  onSetTranslatorMode('off');
                  setTranslatorMenuOpen(false);
                }}
                className={`w-full px-2.5 py-2 rounded-xl text-right flex items-center gap-2.5 transition-colors cursor-pointer ${
                  translatorMode === 'off'
                    ? 'bg-white/15 text-white'
                    : 'hover:bg-white/10 text-white/70'
                }`}
              >
                <Power className="w-3.5 h-3.5 shrink-0" />
                <span className="font-medium text-[11px] flex-1">إيقاف المترجم</span>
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
            title="اختر وضع المترجم (صوتي، نصي، أو إيقاف)"
          >
            {translatorMode === 'text' ? (
              <Captions className="w-4 h-4" />
            ) : (
              <Volume2 className="w-4 h-4" />
            )}
            <span className="hidden sm:inline">
              {translatorMode === 'voice'
                ? 'المترجم · صوت'
                : translatorMode === 'text'
                ? 'المترجم · نص'
                : 'المترجم مغلق'}
            </span>
          </button>
        </div>

        {onToggleBluetoothAudio && hasBluetoothDevice && (
          <button
            onClick={onToggleBluetoothAudio}
            className={`w-11 h-11 sm:w-12 sm:h-12 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
              bluetoothEnabled || audioRouteMode === 'bluetooth'
                ? 'bg-sky-500 text-white border border-sky-300/60'
                : 'bg-stage-surface hover:bg-white/15 text-white border border-stage-border'
            }`}
            aria-label="تبديل مخرج الصوت (بلوتوث / سماعة / مكبر)"
            title={
              audioRouteMode === 'bluetooth'
                ? 'الصوت: بلوتوث (اضغط للتبديل)'
                : audioRouteMode === 'earpiece'
                ? 'الصوت: سماعة الأذن (اضغط للتبديل)'
                : 'الصوت: مكبر الصوت (اضغط للتبديل)'
            }
          >
            <Bluetooth className="w-5 h-5" />
          </button>
        )}

        <button
          onClick={() => setSettingsOpen((prev) => !prev)}
          className="w-11 h-11 sm:w-12 sm:h-12 rounded-full flex items-center justify-center bg-stage-surface hover:bg-white/15 text-white border border-stage-border transition-colors cursor-pointer"
          aria-label="إعدادات الصوت واللغة"
          title="الإعدادات"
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
          aria-label="إظهار أو إخفاء النص والدردشة"
          title="النص والدردشة"
        >
          <MessageSquare className="w-5 h-5" />
        </button>

        <button
          onClick={onEndCall}
          className="h-11 sm:h-12 px-3.5 sm:px-5 rounded-full inline-flex items-center gap-2 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ml-0.5"
          aria-label="إنهاء المكالمة"
        >
          <PhoneOff className="w-4 h-4" />
          <span className="hidden sm:inline">إنهاء</span>
        </button>
      </footer>
    </div>
  );
}
