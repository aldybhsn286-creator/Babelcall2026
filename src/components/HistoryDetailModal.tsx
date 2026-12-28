import { useState } from 'react';
import { Loader2, Phone, Trash2, X } from 'lucide-react';
import { CallHistoryRecord, CallSummary, getLanguage } from '../shared/types';
import { formatCallDate, formatClockTime, formatDuration } from '../utils/storage';

interface HistoryDetailModalProps {
  record: CallHistoryRecord;
  onClose: () => void;
  onDelete: (id: string) => void;
  onRedial: (roomId: string, mode: 'video' | 'audio' | 'solo') => void;
  onSummarySaved: (id: string, summary: CallSummary) => void;
}

export function HistoryDetailModal({
  record,
  onClose,
  onDelete,
  onRedial,
  onSummarySaved,
}: HistoryDetailModalProps) {
  const [loadingSummary, setLoadingSummary] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const src = getLanguage(record.sourceLang);
  const tgt = getLanguage(record.targetLang);

  const handleGenerate = async () => {
    setLoadingSummary(true);
    setError(null);
    try {
      const res = await fetch('/api/summary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transcripts: record.transcripts, outputLang: record.sourceLang }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Summary failed.');
      onSummarySaved(record.id, data.summary as CallSummary);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Summary failed.');
    } finally {
      setLoadingSummary(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[85vh] flex flex-col rounded-2xl bg-surface text-ink border border-hairline shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-hairline shrink-0">
          <div>
            <h2 className="text-lg font-semibold text-ink">{record.peerName}</h2>
            <p className="mt-0.5 text-xs text-ink-muted tabular-nums">
              {formatCallDate(record.startedAt)}
              <span className="mx-1.5" aria-hidden="true">·</span>
              {src.label} → {tgt.label}
              <span className="mx-1.5" aria-hidden="true">·</span>
              <span className="font-mono">{formatDuration(record.durationSec)}</span>
            </p>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-md text-ink-muted hover:text-ink hover:bg-surface-subtle cursor-pointer"
            aria-label="Close details"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto scrollbar-quiet px-6 py-5 space-y-6">
          {record.summary ? (
            <section className="space-y-2 pb-5 border-b border-hairline">
              <p className="text-xs font-semibold text-accent">Summary</p>
              <h3 className="text-base font-semibold text-ink">{record.summary.title}</h3>
              <p dir="auto" className="text-sm text-ink-muted leading-relaxed">
                {record.summary.summary}
              </p>
              {record.summary.keyPoints.length > 0 && (
                <ul className="pt-1 space-y-1 text-sm text-ink list-disc pl-5">
                  {record.summary.keyPoints.map((pt, i) => (
                    <li key={i} dir="auto">{pt}</li>
                  ))}
                </ul>
              )}
              {record.summary.actionItems.length > 0 && (
                <div className="pt-2">
                  <p className="text-xs font-semibold text-ink mb-1">Action items</p>
                  <ul className="space-y-1 text-sm text-ink-muted list-disc pl-5">
                    {record.summary.actionItems.map((item, i) => (
                      <li key={i} dir="auto">{item}</li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          ) : record.transcripts.length > 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-hairline">
              <p className="text-xs text-ink-muted">Generate a bilingual recap from this call transcript.</p>
              <button
                onClick={handleGenerate}
                disabled={loadingSummary}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-ink text-white text-xs font-medium hover:bg-ink/90 disabled:opacity-50 cursor-pointer"
              >
                {loadingSummary && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{loadingSummary ? 'Summarizing…' : 'Generate summary'}</span>
              </button>
              {error && <p className="w-full text-xs text-red-600">{error}</p>}
            </div>
          ) : null}

          <section className="space-y-3">
            <h3 className="text-sm font-semibold text-ink">
              Transcript ({record.transcripts.length})
            </h3>
            {record.transcripts.length === 0 ? (
              <p className="text-xs text-ink-muted">No speech lines were recorded during this call.</p>
            ) : (
              <div className="space-y-3">
                {record.transcripts.map((entry) => (
                  <div key={entry.id} className="pb-3 border-b border-hairline last:border-b-0">
                    <div className="flex items-center gap-2 text-xs text-ink-muted mb-1">
                      <span className="font-semibold text-ink">{entry.speakerName}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono uppercase">{entry.sourceLang} → {entry.targetLang}</span>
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
                ))}
              </div>
            )}
          </section>
        </div>

        <div className="flex items-center justify-between gap-3 px-6 py-3.5 border-t border-hairline bg-canvas/50 shrink-0">
          <button
            onClick={() => {
              onDelete(record.id);
              onClose();
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Delete</span>
          </button>

          <button
            onClick={() => {
              onClose();
              onRedial(record.roomId, record.mode);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-accent hover:bg-accent-hover text-white text-xs font-medium transition-colors cursor-pointer"
          >
            <Phone className="w-3.5 h-3.5" />
            <span>{record.mode === 'solo' ? 'Reopen booth' : 'Call again'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
