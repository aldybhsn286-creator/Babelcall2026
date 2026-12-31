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

  const visibleHistory = transcripts.slice(-5);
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
      dir="rtl"
      aria-label="الترجمة المباشرة"
      className="pointer-events-auto absolute right-3 sm:right-4 bottom-3 z-20 w-[250px] sm:w-[295px] max-h-[38vh] flex flex-col rounded-2xl bg-black/30 backdrop-blur-[2px] border border-white/15 shadow-lg overflow-hidden text-white"
    >
      {/* Compact translucent header */}
      <div className="flex items-center justify-between gap-2 px-3 py-1.5 border-b border-white/10 shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotClass}`} />
          <Captions className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span className="text-[11px] font-semibold truncate">الترجمة المباشرة</span>
          <span className="text-[10px] font-mono uppercase text-white/60 shrink-0">
            {sourceLang}→{targetLang}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={onSwitchToVoice}
            className="w-6 h-6 rounded-md flex items-center justify-center text-white/70 hover:text-emerald-300 hover:bg-white/10 transition-colors cursor-pointer"
            title="التبديل إلى الصوت المباشر"
            aria-label="التبديل إلى وضع الصوت"
          >
            <Volume2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onClose}
            className="w-6 h-6 rounded-md flex items-center justify-center text-white/65 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            title="إغلاق الترجمة"
            aria-label="إغلاق الترجمة المباشرة"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Scrollable translucent caption stream */}
      <div className="flex-1 overflow-y-auto scrollbar-quiet px-3 py-2 space-y-2">
        {visibleHistory.length === 0 && !showInterim ? (
          <div className="py-3 text-center space-y-1">
            <p className="text-[11px] font-medium text-white/85 drop-shadow">
              {sourceLang === targetLang
                ? 'اختر لغتين مختلفتين لبدء الترجمة الفورية.'
                : 'جارٍ الاستماع للكلام…'}
            </p>
          </div>
        ) : (
          <>
            {visibleHistory.map((entry) => (
              <div
                key={entry.id}
                className="space-y-0.5 pb-1.5 border-b border-white/10 last:border-b-0 last:pb-0"
              >
                <div className="flex items-center justify-between gap-2 text-[10px] text-white/60">
                  <span data-no-translate="true" className="font-semibold text-white/85 truncate">{entry.speakerName}</span>
                  <span className="font-mono uppercase shrink-0">
                    {entry.sourceLang}→{entry.targetLang}
                  </span>
                </div>
                {entry.originalText && (
                  <p dir="auto" data-no-translate="true" className="text-[11px] text-white/70 leading-snug drop-shadow">
                    {entry.originalText}
                  </p>
                )}
                {entry.translatedText && (
                  <p dir="auto" data-no-translate="true" className="text-[13px] font-semibold text-white leading-snug drop-shadow">
                    {entry.translatedText}
                  </p>
                )}
              </div>
            ))}

            {showInterim && liveCaption && (
              <div className="space-y-0.5 pt-0.5 opacity-95">
                <div className="flex items-center justify-between gap-2 text-[10px] text-emerald-300">
                  <span data-no-translate="true" className="font-semibold truncate">{liveCaption.speakerName}</span>
                  <span className="font-mono uppercase shrink-0">LIVE</span>
                </div>
                {liveCaption.originalText && (
                  <p dir="auto" data-no-translate="true" className="text-[11px] text-white/70 leading-snug drop-shadow">
                    {liveCaption.originalText}
                  </p>
                )}
                {liveCaption.translatedText && (
                  <p dir="auto" data-no-translate="true" className="text-[13px] font-semibold text-emerald-200 leading-snug drop-shadow">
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
