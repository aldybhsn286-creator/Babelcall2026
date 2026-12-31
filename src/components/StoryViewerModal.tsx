import { useCallback, useEffect, useRef, useState } from 'react';
import { Eye, MoreVertical, Send, Trash2, X } from 'lucide-react';
import { StoryRecord, markStoryViewed } from '../utils/storyStorage';
import { resolveAvatarUrl } from '../utils/avatarPresets';
import { useScreenGuard } from '../contexts/ScreenGuardContext';

interface StoryViewerModalProps {
  stories: StoryRecord[];
  initialOwnerUid: string;
  currentUserId: string;
  currentUserName: string;
  onQuickReply: (ownerUid: string, ownerName: string, text: string) => void;
  onDeleteStory?: (storyId: string) => void;
  onClose: () => void;
  onToast: (msg: string) => void;
}

export function StoryViewerModal({
  stories,
  initialOwnerUid,
  currentUserId,
  currentUserName,
  onQuickReply,
  onDeleteStory,
  onClose,
  onToast,
}: StoryViewerModalProps) {
  const { blockScreenshots, watermarkEnabled, watermarkStyle } = useScreenGuard();
  const owners = Array.from(new Set(stories.map((s) => s.ownerUid)));
  const [ownerIndex, setOwnerIndex] = useState(() => {
    const idx = owners.indexOf(initialOwnerUid);
    return idx >= 0 ? idx : 0;
  });

  const currentOwnerUid = owners[ownerIndex] || initialOwnerUid;
  const ownerStories = stories.filter((s) => s.ownerUid === currentOwnerUid);
  const [storyIndex, setStoryIndex] = useState(0);

  const safeStoryIndex = Math.min(storyIndex, Math.max(0, ownerStories.length - 1));
  const currentStory = ownerStories[safeStoryIndex];
  const [progress, setProgress] = useState(0);
  const [replyText, setReplyText] = useState('');
  const [paused, setPaused] = useState(false);
  const [viewersOpen, setViewersOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const touchStartYRef = useRef<number | null>(null);

  const handleNext = useCallback(() => {
    if (safeStoryIndex < ownerStories.length - 1) {
      setStoryIndex(safeStoryIndex + 1);
      setProgress(0);
    } else if (ownerIndex < owners.length - 1) {
      setOwnerIndex((o) => o + 1);
      setStoryIndex(0);
      setProgress(0);
    } else {
      onClose();
    }
  }, [safeStoryIndex, ownerStories.length, ownerIndex, owners.length, onClose]);

  const handlePrev = useCallback(() => {
    if (safeStoryIndex > 0) {
      setStoryIndex(safeStoryIndex - 1);
      setProgress(0);
    } else if (ownerIndex > 0) {
      setOwnerIndex((o) => o - 1);
      setStoryIndex(0);
      setProgress(0);
    } else {
      setProgress(0);
    }
  }, [safeStoryIndex, ownerIndex]);

  useEffect(() => {
    if (currentStory && currentUserId) {
      markStoryViewed(currentStory.id, currentUserId, currentUserName);
    }
    setProgress(0);
  }, [currentStory?.id, currentUserId, currentUserName]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  // Auto-advance timer (paused during hold, viewers drawer open, or typing reply)
  useEffect(() => {
    if (paused || viewersOpen || menuOpen || !currentStory) return;
    const intervalMs = 50;
    const totalDurationMs = currentStory.mediaType === 'video' ? 12000 : 5000;
    const step = (intervalMs / totalDurationMs) * 100;

    const timer = setInterval(() => {
      setProgress((prev) => Math.min(100, prev + step));
    }, intervalMs);

    return () => clearInterval(timer);
  }, [paused, viewersOpen, menuOpen, currentStory]);

  useEffect(() => {
    if (progress >= 100 && currentStory) {
      handleNext();
    }
  }, [progress, currentStory, handleNext]);

  if (!currentStory) return null;

  const isMyStory = currentStory.ownerUid === currentUserId;
  const resolvedAvatar = resolveAvatarUrl(currentStory.ownerAvatar);
  const viewerDetails = currentStory.viewerDetails || [];

  const handleSendReply = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = replyText.trim();
    if (!clean) return;
    onQuickReply(currentStory.ownerUid, currentStory.ownerName, clean);
    setReplyText('');
    onClose();
  };

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-50 bg-black text-white flex flex-col select-none"
      onMouseDown={() => setPaused(true)}
      onMouseUp={() => setPaused(false)}
      onTouchStart={(e) => {
        touchStartYRef.current = e.touches[0]?.clientY ?? null;
        setPaused(true);
      }}
      onTouchEnd={(e) => {
        setPaused(false);
        const startY = touchStartYRef.current;
        const endY = e.changedTouches[0]?.clientY;
        if (startY !== null && endY !== undefined && endY - startY > 110) {
          onClose();
        }
        touchStartYRef.current = null;
      }}
    >
      {/* Top Progress Bars */}
      <div className="absolute top-3 left-3 right-3 z-30 flex items-center gap-1.5 pt-[env(safe-area-inset-top)]">
        {ownerStories.map((st, idx) => {
          const val = idx < safeStoryIndex ? 100 : idx === safeStoryIndex ? progress : 0;
          return (
            <div key={st.id} className="flex-1 h-1 bg-white/30 rounded-full overflow-hidden">
              <div
                className="h-full bg-white transition-all duration-75"
                style={{ width: `${val}%` }}
              />
            </div>
          );
        })}
      </div>

      {/* Header (Owner Info + Delete if own + Close) */}
      <div className="absolute top-7 left-4 right-4 z-30 pt-[env(safe-area-inset-top)] flex items-center justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-full overflow-hidden bg-surface-subtle border border-white/20 flex items-center justify-center shrink-0">
            {resolvedAvatar ? (
              <img src={resolvedAvatar} alt={currentStory.ownerName} className="w-full h-full object-cover" />
            ) : (
              <span className="text-sm font-bold text-white">
                {currentStory.ownerName.slice(0, 1).toUpperCase()}
              </span>
            )}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-white drop-shadow truncate">{currentStory.ownerName}</p>
            <p className="text-[11px] text-white/70 drop-shadow">
              {new Date(currentStory.createdAt).toLocaleTimeString('ar-EG', {
                hour: '2-digit',
                minute: '2-digit',
              })}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isMyStory && onDeleteStory && (
            <div className="relative">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setMenuOpen((prev) => !prev);
                }}
                className="w-10 h-10 rounded-full bg-black/45 hover:bg-black/65 flex items-center justify-center text-white cursor-pointer"
                aria-label="خيارات الحالة"
                title="خيارات الحالة"
              >
                <MoreVertical className="w-5 h-5" />
              </button>

              {menuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={(e) => {
                      e.stopPropagation();
                      setMenuOpen(false);
                    }}
                  />
                  <div
                    role="menu"
                    onClick={(e) => e.stopPropagation()}
                    className="absolute left-0 top-12 z-50 w-44 py-1.5 rounded-2xl bg-[#1F2C34] border border-white/15 shadow-2xl overflow-hidden"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={(e) => {
                        e.stopPropagation();
                        setMenuOpen(false);
                        onDeleteStory(currentStory.id);
                        onToast('تم حذف الحالة');
                        if (ownerStories.length <= 1 && owners.length <= 1) {
                          onClose();
                        } else {
                          handleNext();
                        }
                      }}
                      className="w-full px-4 py-2.5 flex items-center gap-2.5 text-sm font-semibold text-red-400 hover:bg-white/10 transition-colors cursor-pointer text-right"
                    >
                      <Trash2 className="w-4 h-4 shrink-0" />
                      <span>حذف الحالة</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
            className="w-10 h-10 rounded-full bg-black/45 hover:bg-black/65 flex items-center justify-center text-white cursor-pointer"
            aria-label="إغلاق"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Main Media Viewport */}
      <div
        className="flex-1 relative flex items-center justify-center overflow-hidden"
        data-protected-media={blockScreenshots ? 'true' : undefined}
      >
        {currentStory.mediaType === 'video' ? (
          <video
            src={currentStory.mediaUrl}
            autoPlay
            loop
            playsInline
            controlsList={blockScreenshots ? 'nodownload' : undefined}
            disablePictureInPicture={blockScreenshots}
            data-protected-media={blockScreenshots ? 'true' : undefined}
            className="w-full h-full object-contain"
          />
        ) : (
          <img
            src={currentStory.mediaUrl}
            alt="Story view"
            draggable={!blockScreenshots}
            data-protected-media={blockScreenshots ? 'true' : undefined}
            className="w-full h-full object-contain"
          />
        )}

        {blockScreenshots && watermarkEnabled && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-10"
            style={watermarkStyle}
          />
        )}

        {currentStory.caption && (
          <div className="absolute bottom-24 left-6 right-6 text-center max-w-lg mx-auto bg-black/55 backdrop-blur-md px-4 py-2.5 rounded-2xl border border-white/10">
            <p dir="auto" className="text-sm font-medium text-white">
              {currentStory.caption}
            </p>
          </div>
        )}

        {/* RTL Tap Areas: right tap = previous story, left tap = next story */}
        <div
          className="absolute inset-y-0 right-0 w-1/3 z-20 cursor-pointer"
          onClick={(e) => {
            e.stopPropagation();
            handlePrev();
          }}
        />
        <div
          className="absolute inset-y-0 left-0 w-1/3 z-20 cursor-pointer"
          onClick={(e) => {
            e.stopPropagation();
            handleNext();
          }}
        />
      </div>

      {/* Bottom Reply Bar or Viewers Button */}
      <div
        className="absolute bottom-0 left-0 right-0 z-30 pb-[calc(1rem+env(safe-area-inset-bottom))] px-4 bg-gradient-to-t from-black/85 to-transparent pt-6 flex items-center justify-center"
        onClick={(e) => e.stopPropagation()}
      >
        {isMyStory ? (
          <button
            type="button"
            onClick={() => setViewersOpen((v) => !v)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-full bg-black/65 hover:bg-black/80 backdrop-blur-md border border-white/20 text-xs font-semibold text-white cursor-pointer"
          >
            <Eye className="w-4 h-4 text-accent-hover" />
            <span>المشاهدات ({currentStory.viewers.length})</span>
          </button>
        ) : (
          <form onSubmit={handleSendReply} className="w-full max-w-md flex items-center gap-2">
            <input
              type="text"
              value={replyText}
              onFocus={() => setPaused(true)}
              onBlur={() => setPaused(false)}
              onChange={(e) => setReplyText(e.target.value)}
              placeholder="الرد على الحالة..."
              dir="auto"
              className="flex-1 h-12 px-4 rounded-full bg-black/65 backdrop-blur-md border border-white/20 text-sm text-white placeholder:text-white/60 focus:outline-none focus:ring-2 focus:ring-accent"
            />
            <button
              type="submit"
              className="w-12 h-12 rounded-full bg-accent-hover text-[#0B141A] flex items-center justify-center cursor-pointer shadow-lg active:scale-95 transition-transform shrink-0"
              aria-label="إرسال الرد"
            >
              <Send className="w-5 h-5" />
            </button>
          </form>
        )}
      </div>

      {/* Viewers Bottom Sheet for Own Story */}
      {isMyStory && viewersOpen && (
        <div
          className="absolute inset-0 z-40 bg-black/60 flex items-end justify-center"
          onClick={() => setViewersOpen(false)}
        >
          <div
            className="w-full max-w-md bg-[#111B21] rounded-t-3xl border-t border-white/15 p-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] space-y-3 max-h-[55vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
              <span className="text-sm font-bold text-white">
                شاهدوا حالتك ({currentStory.viewers.length})
              </span>
              <button
                type="button"
                onClick={() => setViewersOpen(false)}
                className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center cursor-pointer"
                aria-label="إغلاق قائمة المشاهدات"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {viewerDetails.length === 0 ? (
              <p className="text-xs text-white/60 py-4 text-center">لا توجد مشاهدات بعد</p>
            ) : (
              <div className="space-y-2.5">
                {viewerDetails.map((v) => (
                  <div key={v.uid} className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-white">{v.name}</span>
                    <span className="text-white/60 font-mono">
                      {new Date(v.viewedAt).toLocaleTimeString('ar-EG', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
