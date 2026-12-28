import { useEffect, useRef } from 'react';
import { Captions, Volume2, X } from 'lucide-react';
import { TranscriptEntry, TranslatePipelineStatus } from '../shared/types';

interface LiveCaptionRailProps {
  transcripts: TranscriptEntry[];
  liveCaption: TranscriptEntry | null;
  status: TranslatePipelineStatus;
  sourceLang: string;
  targetLang: string;
  onSwitchToVoice: () => void;
  onClose: () => void;
}

export function LiveCaptionRail({
  transcripts,
  liveCaption,
  status,
  sourceLang,
  targetLang,
  onSwitchToVoice,
  onClose,
}: LiveCaptionRailProps) {
  const endRef = useRef<HTMLDivElement | null>(null);

  const visibleHistory = transcripts.slice(-7);
  const showInterim =
    liveCaption && !visibleHistory.some((item) => item.id === liveCaption.id);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [visibleHistory.length, liveCaption?.translatedText, liveCaption?.originalText]);

  const dotClass =
    status === 'translating'
      ? 'bg-sky-400 animate-pulse'
      : status === 'listening'
      ? 'bg-emerald-400'
      : status === 'connecting'
      ? 'bg-amber-400 animate-pulse'
      : status === 'error'
      ? 'bg-red-400'
      : 'bg-white/40';

  return (
    <aside
      aria-label="Live bilingual captions"
      className="pointer-events-auto absolute left-3 sm:left-4 bottom-4 z-20 w-[260px] sm:w-[300px] max-h-[52vh] flex flex-col rounded-2xl bg-black/72 backdrop-blur-md border border-white/15 shadow-2xl overflow-hidden text-white"
    >
      {/* Compact rail header */}
      <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-white/10 shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotClass}`} />
          <Captions className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span className="text-[11px] font-semibold truncate">Live Captions</span>
          <span className="text-[10px] font-mono uppercase text-white/55 shrink-0">
            {sourceLang}→{targetLang}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={onSwitchToVoice}
            className="w-6 h-6 rounded-md flex items-center justify-center text-white/65 hover:text-emerald-300 hover:bg-white/10 transition-colors cursor-pointer"
            title="Switch to Voice Mode orb"
            aria-label="Switch to Voice Mode"
          >
            <Volume2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onClose}
            className="w-6 h-6 rounded-md flex items-center justify-center text-white/60 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            title="Turn off captions"
            aria-label="Turn off live captions"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Scrollable compact transcript stream */}
      <div className="flex-1 overflow-y-auto scrollbar-quiet px-3 py-2.5 space-y-2.5">
        {visibleHistory.length === 0 && !showInterim ? (
          <div className="py-5 text-center space-y-1">
            <p className="text-[11px] font-medium text-white/80">
              {sourceLang === targetLang
                ? 'Choose two different languages to start captions.'
                : 'Listening for speech…'}
            </p>
            <p className="text-[10px] text-white/50">
              Translated voice is muted locally so you hear your caller clearly.
            </p>
          </div>
        ) : (
          <>
            {visibleHistory.map((entry) => (
              <div
                key={entry.id}
                className="space-y-0.5 pb-2 border-b border-white/10 last:border-b-0 last:pb-0"
              >
                <div className="flex items-center justify-between gap-2 text-[10px] text-white/55">
                  <span className="font-semibold text-white/80 truncate">{entry.speakerName}</span>
                  <span className="font-mono uppercase shrink-0">
                    {entry.sourceLang}→{entry.targetLang}
                  </span>
                </div>
                {entry.originalText && (
                  <p dir="auto" className="text-[11px] text-white/65 leading-snug">
                    {entry.originalText}
                  </p>
                )}
                {entry.translatedText && (
                  <p dir="auto" className="text-[13px] font-semibold text-white leading-snug">
                    {entry.translatedText}
                  </p>
                )}
              </div>
            ))}

            {showInterim && liveCaption && (
              <div className="space-y-0.5 pt-1 opacity-90">
                <div className="flex items-center justify-between gap-2 text-[10px] text-emerald-300/90">
                  <span className="font-semibold truncate">{liveCaption.speakerName}</span>
                  <span className="font-mono uppercase shrink-0">live</span>
                </div>
                {liveCaption.originalText && (
                  <p dir="auto" className="text-[11px] text-white/65 leading-snug">
                    {liveCaption.originalText}
                  </p>
                )}
                {liveCaption.translatedText && (
                  <p dir="auto" className="text-[13px] font-semibold text-emerald-200 leading-snug">
                    {liveCaption.translatedText}
                  </p>
                )}
              </div>
            )}
          </>
        )}
        <div ref={endRef} />
      </div>
    </aside>
  );
}
