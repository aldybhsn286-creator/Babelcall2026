import { useState } from 'react';
import { ArrowDownLeft, ArrowRight, Loader2, Phone, Trash2, Video } from 'lucide-react';
import { CallHistoryRecord, CallLogGroup, CallSummary, getLanguage } from '../shared/types';
import { formatCallDate, formatDuration, isCallRecordMissed, resolveAvatarUrl } from '../utils/storage';

interface HistoryDetailModalProps {
  record?: CallHistoryRecord;
  group?: CallLogGroup;
  relatedCalls?: CallHistoryRecord[];
  onClose: () => void;
  onDelete: (id: string) => void;
  onRedial: (roomId: string, mode: 'video' | 'audio' | 'solo') => void;
  onSummarySaved: (id: string, summary: CallSummary) => void;
  onCallUser?: (peer: { uid: string; username: string; displayName: string; photoURL?: string; language?: string; personalRoomId?: string }, mode: 'audio' | 'video') => void;
}

export function HistoryDetailModal({
  record,
  group,
  relatedCalls,
  onClose,
  onDelete,
  onRedial,
  onSummarySaved,
  onCallUser,
}: HistoryDetailModalProps) {
  const callsList = group?.calls || relatedCalls || (record ? [record] : []);
  const activeRecord = record || group?.latest || callsList[0];

  const [selectedCallId, setSelectedCallId] = useState<string>(activeRecord?.id || '');
  const [loadingSummary, setLoadingSummary] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const currentCall = callsList.find((c) => c.id === selectedCallId) || activeRecord;
  if (!currentCall) return null;

  const src = getLanguage(currentCall.sourceLang);
  const tgt = getLanguage(currentCall.targetLang);
  const avatarSrc = resolveAvatarUrl(group?.peerPhotoURL);

  const missedCount = group?.missedCount ?? callsList.filter((c) => isCallRecordMissed(c)).length;
  const completedCount = group?.completedCount ?? callsList.filter((c) => !isCallRecordMissed(c)).length;

  const handleGenerate = async () => {
    if (!currentCall) return;
    setLoadingSummary(true);
    setError(null);
    try {
      const res = await fetch('/api/summary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transcripts: currentCall.transcripts, outputLang: currentCall.sourceLang }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'تعذر إنشاء الملخص.');
      onSummarySaved(currentCall.id, data.summary as CallSummary);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر إنشاء الملخص.');
    } finally {
      setLoadingSummary(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        dir="rtl"
        className="w-full max-w-2xl max-h-[85vh] flex flex-col rounded-2xl bg-surface text-ink border border-hairline shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3.5 px-4 sm:px-6 py-4 border-b border-hairline shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 flex items-center justify-center rounded-full text-ink hover:bg-surface-subtle cursor-pointer shrink-0"
            aria-label="رجوع"
          >
            <ArrowRight className="w-5 h-5" />
          </button>
          
          <div className="w-11 h-11 rounded-full overflow-hidden bg-surface-subtle flex items-center justify-center shrink-0">
            {avatarSrc ? (
              <img src={avatarSrc} alt={group?.peerName || currentCall.peerName} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
            ) : (
              <span className="text-base font-bold text-ink">
                {(group?.peerName || currentCall.peerName).slice(0, 1).toUpperCase()}
              </span>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-semibold text-ink truncate">{group?.peerName || currentCall.peerName}</h2>
              {callsList.length > 1 && (
                <span className="text-xs font-mono bg-surface-subtle px-2 py-0.5 rounded-full text-ink-muted">
                  ({callsList.length})
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 mt-0.5 flex-wrap">
              {missedCount > 0 && (
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-red-950/30 text-[#EF4444] border border-red-500/20 font-medium">
                  {missedCount} مكالمة فائتة
                </span>
              )}
              {completedCount > 0 && (
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-950/30 text-[#00A884] border border-emerald-500/20 font-medium">
                  {completedCount} مكالمة مكتملة
                </span>
              )}
            </div>
          </div>

          {group?.peerUid && onCallUser && (
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onCallUser({
                    uid: group.peerUid!,
                    username: group.peerUsername || '',
                    displayName: group.peerName,
                    photoURL: group.peerPhotoURL,
                  }, 'audio');
                }}
                className="w-10 h-10 rounded-full bg-surface-subtle hover:bg-hairline text-[#00A884] flex items-center justify-center cursor-pointer"
                title="مكالمة صوتية"
              >
                <Phone className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onCallUser({
                    uid: group.peerUid!,
                    username: group.peerUsername || '',
                    displayName: group.peerName,
                    photoURL: group.peerPhotoURL,
                  }, 'video');
                }}
                className="w-10 h-10 rounded-full bg-surface-subtle hover:bg-hairline text-[#00A884] flex items-center justify-center cursor-pointer"
                title="مكالمة فيديو"
              >
                <Video className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto scrollbar-quiet px-6 py-5 space-y-6">
          {callsList.length > 1 && (
            <section className="space-y-2">
              <p className="text-xs font-semibold text-ink-muted">سجل المكالمات مع هذا الشخص:</p>
              <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                {callsList.map((call) => {
                  const missed = isCallRecordMissed(call);
                  const active = call.id === currentCall.id;
                  return (
                    <button
                      key={call.id}
                      type="button"
                      onClick={() => setSelectedCallId(call.id)}
                      className={`w-full px-3.5 py-2.5 rounded-xl border text-right flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                        active
                          ? 'bg-accent-soft border-accent/40 text-ink'
                          : missed
                          ? 'bg-red-950/15 border-red-500/20 text-ink hover:bg-red-950/25'
                          : 'bg-surface-subtle/50 border-hairline text-ink hover:bg-surface-subtle'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${missed ? 'bg-red-500/20 text-[#EF4444]' : 'bg-emerald-500/20 text-[#00A884]'}`}>
                          {missed ? <ArrowDownLeft className="w-4 h-4" /> : call.mode === 'video' ? <Video className="w-4 h-4" /> : <Phone className="w-4 h-4" />}
                        </div>
                        <div className="min-w-0">
                          <p className={`text-xs font-semibold truncate ${missed ? 'text-[#EF4444]' : 'text-[#00A884]'}`}>
                            {missed ? 'مكالمة فائتة' : call.mode === 'video' ? 'مكالمة فيديو مكتملة' : 'مكالمة صوتية مكتملة'}
                          </p>
                          <p className="text-[11px] text-ink-muted tabular-nums">
                            {formatCallDate(call.startedAt)} · {formatDuration(call.durationSec)}
                          </p>
                        </div>
                      </div>
                      <span className="text-[11px] font-mono uppercase text-ink-muted shrink-0">
                        {call.sourceLang} → {call.targetLang}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {currentCall.summary ? (
            <section className="space-y-2 pb-5 border-b border-hairline">
              <p className="text-xs font-semibold text-accent">ملخص المكالمة</p>
              <h3 className="text-base font-semibold text-ink">{currentCall.summary.title}</h3>
              <p dir="auto" className="text-sm text-ink-muted leading-relaxed">
                {currentCall.summary.summary}
              </p>
              {currentCall.summary.keyPoints.length > 0 && (
                <ul className="pt-1 space-y-1 text-sm text-ink list-disc pr-5">
                  {currentCall.summary.keyPoints.map((pt, i) => (
                    <li key={i} dir="auto">{pt}</li>
                  ))}
                </ul>
              )}
            </section>
          ) : currentCall.transcripts.length > 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-hairline">
              <p className="text-xs text-ink-muted">أنشئ ملخصاً ذكياً من نص هذه المكالمة.</p>
              <button
                onClick={handleGenerate}
                disabled={loadingSummary}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-accent-hover hover:bg-accent text-[#0B141A] text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                {loadingSummary && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{loadingSummary ? 'جارٍ التلخيص…' : 'إنشاء ملخص'}</span>
              </button>
              {error && <p className="w-full text-xs text-red-400">{error}</p>}
            </div>
          ) : null}

          <section className="space-y-3">
            <h3 className="text-sm font-semibold text-ink">
              النص المسجل ({currentCall.transcripts.length})
            </h3>
            {currentCall.transcripts.length === 0 ? (
              <p className="text-xs text-ink-muted">لا توجد نصوص مسجلة خلال هذه المكالمة.</p>
            ) : (
              <div className="space-y-3">
                {currentCall.transcripts.map((entry) => (
                  <div key={entry.id} className="pb-3 border-b border-hairline last:border-b-0">
                    <div className="flex items-center gap-2 text-xs text-ink-muted mb-1">
                      <span className="font-semibold text-ink">{entry.speakerName}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono uppercase">{entry.sourceLang} → {entry.targetLang}</span>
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

        <div className="flex items-center justify-between gap-3 px-6 py-3.5 border-t border-hairline bg-canvas/70 shrink-0">
          <button
            onClick={() => {
              onDelete(currentCall.id);
              if (callsList.length <= 1) {
                onClose();
              }
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-red-400 hover:bg-red-950/50 transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>حذف السجل</span>
          </button>

          <button
            onClick={() => {
              onClose();
              onRedial(currentCall.roomId, currentCall.mode === 'solo' ? 'solo' : currentCall.mode);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#00A884] hover:bg-[#008f72] text-white text-xs font-medium transition-colors cursor-pointer"
          >
            <Phone className="w-3.5 h-3.5" />
            <span>{currentCall.mode === 'solo' ? 'فتح الكابينة' : 'إعادة الاتصال'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
