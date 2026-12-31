import { useState } from 'react';
import { Check, Copy, RefreshCw, Server, X } from 'lucide-react';
import { CallPhase, RtcDiagnostics, TrackStatus } from '../shared/types';

interface DiagnosticsPanelProps {
  diagnostics: RtcDiagnostics;
  callPhase: CallPhase;
  roomId: string;
  onRetryIce: () => void;
  onOpenNetworkSettings: () => void;
  onClose: () => void;
}

function trackLabel(track: TrackStatus): string {
  if (!track.present) return 'none';
  if (track.readyState === 'ended') return 'ended';
  if (!track.enabled) return 'disabled';
  return track.muted ? 'muted' : 'active';
}

function stateTone(state: string): string {
  if (state === 'connected' || state === 'completed' || state === 'active' || state === 'stable') {
    return 'text-emerald-400';
  }
  if (state === 'checking' || state === 'connecting' || state === 'gathering' || state === 'have-local-offer' || state === 'have-remote-offer') {
    return 'text-amber-300';
  }
  if (state === 'failed' || state === 'error' || state === 'disconnected' || state === 'ended') {
    return 'text-red-400';
  }
  return 'text-white/70';
}

export function DiagnosticsPanel({
  diagnostics,
  callPhase,
  roomId,
  onRetryIce,
  onOpenNetworkSettings,
  onClose,
}: DiagnosticsPanelProps) {
  const [copied, setCopied] = useState(false);

  const handleCopyJson = async () => {
    const payload = {
      roomId,
      callPhase,
      ...diagnostics,
      capturedAt: new Date().toISOString(),
    };
    try {
      await navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div dir="rtl" className="absolute top-14 left-3 sm:left-6 z-40 w-[340px] max-w-[calc(100vw-24px)] rounded-xl bg-stage-surface/98 border border-stage-border text-white shadow-2xl overflow-hidden">
      <div className="flex items-center justify-between px-4 h-11 border-b border-stage-border">
        <span className="text-xs font-semibold tracking-tight">تشخيص الاتصال</span>
        <button
          onClick={onClose}
          className="w-7 h-7 rounded-md flex items-center justify-center text-white/60 hover:text-white hover:bg-white/10 cursor-pointer"
          aria-label="إغلاق التشخيص"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="p-4 space-y-3 text-xs font-mono">
        <div className="grid grid-cols-2 gap-x-4 gap-y-2 pb-3 border-b border-stage-border">
          <div>
            <p className="text-[10px] text-white/45 font-sans">المزوّد</p>
            <p dir="ltr" className="uppercase">{diagnostics.providerActive}</p>
          </div>
          <div>
            <p className="text-[10px] text-white/45 font-sans">رابط الإشارة</p>
            <p dir="ltr" className={stateTone(diagnostics.socketState)}>{diagnostics.socketState}</p>
          </div>
          <div>
            <p className="text-[10px] text-white/45 font-sans">signalingState</p>
            <p dir="ltr" className={stateTone(diagnostics.signalingState)}>{diagnostics.signalingState}</p>
          </div>
          <div>
            <p className="text-[10px] text-white/45 font-sans">iceGatheringState</p>
            <p dir="ltr" className={stateTone(diagnostics.iceGatheringState)}>{diagnostics.iceGatheringState}</p>
          </div>
          <div>
            <p className="text-[10px] text-white/45 font-sans">iceConnectionState</p>
            <p dir="ltr" className={stateTone(diagnostics.iceConnectionState)}>{diagnostics.iceConnectionState}</p>
          </div>
          <div>
            <p className="text-[10px] text-white/45 font-sans">peerConnectionState</p>
            <p dir="ltr" className={stateTone(diagnostics.peerConnectionState)}>{diagnostics.peerConnectionState}</p>
          </div>
          <div>
            <p className="text-[10px] text-white/45 font-sans">قناة البيانات (الترجمة)</p>
            <p dir="ltr" className={stateTone(diagnostics.dataChannelState === 'open' ? 'connected' : diagnostics.dataChannelState)}>
              {diagnostics.dataChannelState}
            </p>
          </div>
          <div>
            <p className="text-[10px] text-white/45 font-sans">الأطراف بالغرفة</p>
            <p className="tabular-nums">{diagnostics.roomPeerCount}</p>
          </div>
          <div className="col-span-2">
            <p className="text-[10px] text-white/45 font-sans">الزوج النشط</p>
            <p dir="ltr">{diagnostics.selectedPairType}</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-x-4 gap-y-2 pb-3 border-b border-stage-border">
          <div>
            <p className="text-[10px] text-white/45 font-sans">الصوت المحلي</p>
            <p dir="ltr" className={stateTone(trackLabel(diagnostics.localAudio))}>
              {trackLabel(diagnostics.localAudio)}
            </p>
          </div>
          <div>
            <p className="text-[10px] text-white/45 font-sans">الفيديو المحلي</p>
            <p dir="ltr" className={stateTone(trackLabel(diagnostics.localVideo))}>
              {trackLabel(diagnostics.localVideo)}
            </p>
          </div>
          <div>
            <p className="text-[10px] text-white/45 font-sans">الصوت البعيد</p>
            <p dir="ltr" className={stateTone(trackLabel(diagnostics.remoteAudio))}>
              {trackLabel(diagnostics.remoteAudio)}
            </p>
          </div>
          <div>
            <p className="text-[10px] text-white/45 font-sans">الفيديو البعيد</p>
            <p dir="ltr" className={stateTone(trackLabel(diagnostics.remoteVideo))}>
              {trackLabel(diagnostics.remoteVideo)}
            </p>
          </div>
          <div className="col-span-2">
            <p className="text-[10px] text-white/45 font-sans">خط الترجمة الصوتية</p>
            <p
              dir="ltr"
              className={stateTone(
                diagnostics.translateStatus === 'listening' || diagnostics.translateStatus === 'speaking'
                  ? 'active'
                  : diagnostics.translateStatus === 'translating' || diagnostics.translateStatus === 'connecting'
                  ? 'connecting'
                  : diagnostics.translateStatus === 'error'
                  ? 'error'
                  : 'none'
              )}
            >
              {diagnostics.translateStatus}
              {diagnostics.translateDetail ? (
                <span className="font-sans text-white/60 mr-1.5">— {diagnostics.translateDetail}</span>
              ) : null}
            </p>
          </div>
          <div className="col-span-2">
            <p className="text-[10px] text-white/45 font-sans">مرشحو ICE ({diagnostics.iceCandidateCount})</p>
            <p dir="ltr" className="text-white/80">
              {diagnostics.candidateTypes.length > 0 ? diagnostics.candidateTypes.join(', ') : 'لا يوجد بعد'}
            </p>
          </div>
        </div>

        {(diagnostics.iceTimedOut || diagnostics.autoplayBlocked || diagnostics.lastError) && (
          <div className="p-2.5 rounded-lg bg-red-950/60 border border-red-500/35 text-[11px] font-sans text-red-100 leading-relaxed space-y-1">
            {diagnostics.iceTimedOut && <p className="font-semibold">انتهت مهلة ICE (تجاوزت 10 ثوانٍ)</p>}
            {diagnostics.autoplayBlocked && <p>المتصفح منع التشغيل التلقائي للصوت — اضغط تفعيل الصوت.</p>}
            {diagnostics.lastError && <p>{diagnostics.lastError}</p>}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 font-sans pt-1">
          <button
            onClick={onRetryIce}
            className="flex-1 inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-lg bg-white/10 hover:bg-white/15 text-white text-xs font-medium cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>إعادة ICE</span>
          </button>
          <button
            onClick={onOpenNetworkSettings}
            className="inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-medium cursor-pointer"
          >
            <Server className="w-3.5 h-3.5" />
            <span>TURN</span>
          </button>
          <button
            onClick={handleCopyJson}
            className="inline-flex items-center justify-center gap-1 h-8 px-2.5 rounded-lg bg-white/10 hover:bg-white/15 text-white text-xs font-medium cursor-pointer"
            title="نسخ بيانات التشخيص (JSON)"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>
    </div>
  );
}
