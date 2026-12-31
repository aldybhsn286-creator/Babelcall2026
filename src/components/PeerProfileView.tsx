import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Clock,
  Copy,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  Languages,
  Link2,
  Loader2,
  MessageSquare,
  Phone,
  Play,
  UserCheck,
  UserMinus,
  UserPlus,
  Video,
} from 'lucide-react';
import { FriendRequestRecord, lookupPeerProfile } from '../lib/userService';
import { formatLastSeen } from '../utils/presence';
import { DirectMessageRecord, getLanguage, PeerProfileInfo } from '../shared/types';
import { resolveAvatarUrl } from '../utils/avatarPresets';
import { getMediaBlob, loadLocalDirectMessages } from '../utils/chatStorage';
import { copyTextToClipboard } from '../utils/share';
import { MediaLightboxModal } from './MediaLightboxModal';
import { useScreenGuard } from '../contexts/ScreenGuardContext';

type MediaTab = 'all' | 'image' | 'video' | 'file';

interface PeerProfileViewProps {
  chatId: string;
  currentUid?: string;
  peer: PeerProfileInfo;
  messages?: DirectMessageRecord[];
  isSavedContact: boolean;
  pendingOutgoingRequest?: boolean;
  incomingRequestFromPeer?: FriendRequestRecord | null;
  onBackToChat: () => void;
  onStartAudioCall: () => void;
  onStartVideoCall: () => void;
  onSaveContact: () => Promise<void>;
  onAcceptIncomingRequest?: () => Promise<void>;
  onRemoveContact?: () => Promise<void>;
  onToast: (msg: string) => void;
}

export function PeerProfileView({
  chatId,
  currentUid,
  peer: initialPeer,
  messages: propMessages,
  isSavedContact,
  pendingOutgoingRequest = false,
  incomingRequestFromPeer = null,
  onBackToChat,
  onStartAudioCall,
  onStartVideoCall,
  onSaveContact,
  onAcceptIncomingRequest,
  onRemoveContact,
  onToast,
}: PeerProfileViewProps) {
  const { blockScreenshots } = useScreenGuard();
  const [peer, setPeer] = useState<PeerProfileInfo>(initialPeer);
  const [friendBusy, setFriendBusy] = useState(false);
  const [mediaTab, setMediaTab] = useState<MediaTab>('all');
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [blobUrls, setBlobUrls] = useState<Record<string, string>>({});
  const [lightbox, setLightbox] = useState<{
    open: boolean;
    src: string;
    kind: 'image' | 'video';
    title?: string;
    fileName?: string;
  }>({ open: false, src: '', kind: 'image' });

  useEffect(() => {
    setPeer(initialPeer);
    let active = true;
    void lookupPeerProfile(initialPeer.uid, initialPeer.username).then((fresh) => {
      if (active && fresh) setPeer(fresh);
    });
    return () => {
      active = false;
    };
  }, [initialPeer]);

  const messages = useMemo(() => {
    if (propMessages && propMessages.length > 0) return propMessages;
    return loadLocalDirectMessages(chatId);
  }, [chatId, propMessages]);

  const mediaItems = useMemo(
    () =>
      messages
        .filter((m) => m.kind === 'image' || m.kind === 'video' || m.kind === 'file')
        .slice()
        .reverse(),
    [messages]
  );

  const createdBlobUrlsRef = useRef<string[]>([]);

  // Hydrate IndexedDB object URLs for large locally stored attachments
  useEffect(() => {
    let cancelled = false;

    const hydrate = async () => {
      const updates: Record<string, string> = {};
      for (const item of mediaItems) {
        if (!item.mediaDataUrl && item.localBlobKey && !blobUrls[item.id]) {
          const blob = await getMediaBlob(item.localBlobKey);
          if (blob && !cancelled) {
            const url = URL.createObjectURL(blob);
            createdBlobUrlsRef.current.push(url);
            updates[item.id] = url;
          }
        }
      }
      if (!cancelled && Object.keys(updates).length > 0) {
        setBlobUrls((prev) => ({ ...prev, ...updates }));
      }
    };
    void hydrate();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mediaItems]);

  useEffect(() => {
    const urls = createdBlobUrlsRef.current;
    return () => {
      for (const u of urls) {
        URL.revokeObjectURL(u);
      }
    };
  }, []);

  const filteredMedia = useMemo(() => {
    if (mediaTab === 'all') return mediaItems;
    return mediaItems.filter((item) => item.kind === mediaTab);
  }, [mediaItems, mediaTab]);

  const resolvedAvatar = resolveAvatarUrl(peer.photoURL);
  const langInfo = getLanguage(peer.language || 'en');

  const getMediaSrc = (item: DirectMessageRecord) => item.mediaDataUrl || blobUrls[item.id] || '';

  return (
    <div dir="rtl" className={`min-h-full bg-canvas text-ink pb-24 ${blockScreenshots ? 'screen-guard-protected' : ''}`}>
      {/* Top Bar */}
      <header className="h-14 px-4 pt-[env(safe-area-inset-top)] flex items-center justify-between border-b border-hairline/70 bg-canvas sticky top-0 z-10">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBackToChat}
            className="w-10 h-10 rounded-full hover:bg-surface-subtle flex items-center justify-center cursor-pointer shrink-0"
            aria-label="رجوع للدردشة"
          >
            <ArrowRight className="w-5 h-5" />
          </button>
          <h1 className="text-base font-bold truncate">معلومات جهة الاتصال</h1>
        </div>

        <button
          type="button"
          onClick={async () => {
            const ok = await copyTextToClipboard(peer.username);
            if (ok) onToast(`تم نسخ المعرّف: ${peer.username}`);
          }}
          className="px-3 h-8 rounded-full bg-surface-subtle hover:bg-hairline text-xs font-medium flex items-center gap-1.5 cursor-pointer shrink-0"
        >
          <Copy className="w-3.5 h-3.5 text-accent-hover" />
          <span>نسخ المعرّف</span>
        </button>
      </header>

      <div className="max-w-xl mx-auto px-4 py-6 space-y-5">
        {/* Top Large Tappable Avatar + Display Name + @username */}
        <div className="flex flex-col items-center text-center">
          <button
            type="button"
            onClick={() => {
              if (resolvedAvatar) {
                setLightbox({
                  open: true,
                  src: resolvedAvatar,
                  kind: 'image',
                  title: peer.displayName,
                });
              }
            }}
            className={`w-36 h-36 rounded-full overflow-hidden bg-surface-subtle border-4 border-surface shadow-2xl flex items-center justify-center ${
              resolvedAvatar ? 'cursor-pointer hover:opacity-95' : ''
            }`}
            aria-label="عرض الصورة الشخصية كاملة"
          >
            {resolvedAvatar ? (
              <img
                src={resolvedAvatar}
                alt={peer.displayName}
                referrerPolicy="no-referrer"
                draggable={!blockScreenshots}
                data-protected-media={blockScreenshots ? 'true' : undefined}
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="text-4xl font-bold text-ink-muted">
                {peer.displayName.slice(0, 1).toUpperCase()}
              </span>
            )}
          </button>

          <h2 className="mt-4 text-2xl font-bold tracking-tight">{peer.displayName}</h2>
          <p dir="ltr" className="mt-1 text-sm font-mono text-accent-hover font-semibold">
            @{peer.username}
          </p>
          <p
            className={`mt-1 text-xs ${
              formatLastSeen(peer.lastSeen, peer.hideLastSeen) === 'متصل الآن'
                ? 'text-accent-hover font-semibold'
                : 'text-ink-muted'
            }`}
          >
            {formatLastSeen(peer.lastSeen, peer.hideLastSeen)}
          </p>
          <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-ink-muted">
            <Languages className="w-3.5 h-3.5 text-accent-hover" />
            <span>يتحدث {langInfo.nativeLabel}</span>
          </p>

          {/* Action Buttons Row */}
          <div className="mt-5 grid grid-cols-3 gap-2.5 w-full">
            <button
              type="button"
              onClick={onStartAudioCall}
              className="py-3 px-2 rounded-2xl bg-surface hover:bg-surface-subtle border border-hairline flex flex-col items-center gap-1.5 text-xs font-semibold cursor-pointer"
            >
              <Phone className="w-5 h-5 text-accent-hover" />
              <span>مكالمة صوتية</span>
            </button>
            <button
              type="button"
              onClick={onStartVideoCall}
              className="py-3 px-2 rounded-2xl bg-surface hover:bg-surface-subtle border border-hairline flex flex-col items-center gap-1.5 text-xs font-semibold cursor-pointer"
            >
              <Video className="w-5 h-5 text-accent-hover" />
              <span>مكالمة فيديو</span>
            </button>
            <button
              type="button"
              onClick={onBackToChat}
              className="py-3 px-2 rounded-2xl bg-surface hover:bg-surface-subtle border border-hairline flex flex-col items-center gap-1.5 text-xs font-semibold cursor-pointer"
            >
              <MessageSquare className="w-5 h-5 text-accent-hover" />
              <span>مراسلة</span>
            </button>
          </div>
        </div>

        {/* About / Bio */}
        {peer.bio && (
          <div className="p-4 rounded-2xl bg-surface border border-hairline space-y-1">
            <p className="text-xs font-semibold text-ink-muted">حول</p>
            <p dir="auto" className="text-sm text-ink leading-relaxed">
              {peer.bio}
            </p>
          </div>
        )}

        {/* Links */}
        {peer.links && (
          <div className="p-4 rounded-2xl bg-surface border border-hairline flex items-center gap-3">
            <Link2 className="w-4 h-4 text-accent-hover shrink-0" />
            <span dir="ltr" className="text-xs font-mono text-accent-hover truncate">
              {peer.links}
            </span>
          </div>
        )}

        {(!currentUid || currentUid !== peer.uid) && (
          <div className="flex items-center gap-2.5">
            {isSavedContact ? (
              <>
                <div className="flex-1 min-h-[46px] px-4 rounded-2xl bg-accent-soft border border-accent-hover/40 text-accent-hover text-xs font-bold flex items-center justify-center gap-2">
                  <UserCheck className="w-4 h-4 shrink-0" />
                  <span>في أصدقائك</span>
                </div>
                {onRemoveContact && (
                  <button
                    type="button"
                    disabled={friendBusy}
                    onClick={async () => {
                      setFriendBusy(true);
                      try {
                        await onRemoveContact();
                      } finally {
                        setFriendBusy(false);
                      }
                    }}
                    className="min-h-[46px] px-4 rounded-2xl bg-surface hover:bg-red-950/40 border border-hairline hover:border-red-500/40 text-ink-muted hover:text-red-400 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 transition-colors shrink-0"
                  >
                    {friendBusy ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <UserMinus className="w-4 h-4" />
                    )}
                    <span>حذف الصديق</span>
                  </button>
                )}
              </>
            ) : incomingRequestFromPeer && onAcceptIncomingRequest ? (
              <button
                type="button"
                disabled={friendBusy}
                onClick={async () => {
                  setFriendBusy(true);
                  try {
                    await onAcceptIncomingRequest();
                  } finally {
                    setFriendBusy(false);
                  }
                }}
                className="w-full min-h-[46px] rounded-2xl bg-accent-hover hover:bg-accent text-[#0B141A] text-sm font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 transition-colors"
              >
                {friendBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <UserCheck className="w-4 h-4" />
                )}
                <span>{friendBusy ? 'جارٍ القبول...' : 'قبول طلب الصداقة'}</span>
              </button>
            ) : pendingOutgoingRequest ? (
              <div className="w-full min-h-[46px] px-4 rounded-2xl bg-surface-subtle border border-hairline text-ink-muted text-sm font-semibold flex items-center justify-center gap-2">
                <Clock className="w-4 h-4 text-accent-hover shrink-0" />
                <span>تم إرسال طلب الصداقة</span>
              </div>
            ) : (
              <button
                type="button"
                disabled={friendBusy}
                onClick={async () => {
                  setFriendBusy(true);
                  try {
                    await onSaveContact();
                  } finally {
                    setFriendBusy(false);
                  }
                }}
                className="w-full min-h-[46px] rounded-2xl bg-accent-hover hover:bg-accent text-[#0B141A] text-sm font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 transition-colors"
              >
                {friendBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <UserPlus className="w-4 h-4" />
                )}
                <span>{friendBusy ? 'جارٍ الإرسال...' : 'إضافة صديق'}</span>
              </button>
            )}
          </div>
        )}

        {/* Media, Videos, and Files */}
        <div className="rounded-2xl bg-surface border border-hairline overflow-hidden">
          <button
            type="button"
            onClick={() => setGalleryOpen((prev) => !prev)}
            className="w-full px-4 py-3.5 flex items-center justify-between hover:bg-surface-subtle transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <ImageIcon className="w-5 h-5 text-accent-hover" />
              <span className="text-sm font-bold">الوسائط والروابط والمستندات</span>
            </div>
            <span className="text-xs font-mono text-ink-muted tabular-nums">
              {mediaItems.length}
            </span>
          </button>

          {/* Compact horizontal strip preview when collapsed */}
          {!galleryOpen && mediaItems.length > 0 && (
            <div className="px-4 pb-3.5 flex gap-2 overflow-x-auto scrollbar-quiet">
              {mediaItems.slice(0, 6).map((item) => {
                const src = getMediaSrc(item);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      if (item.kind === 'image' && src) {
                        setLightbox({ open: true, src, kind: 'image', title: item.mediaName || peer.displayName });
                      } else if (item.kind === 'video' && src) {
                        setLightbox({ open: true, src, kind: 'video', title: item.mediaName || 'فيديو' });
                      } else {
                        setGalleryOpen(true);
                      }
                    }}
                    className="w-16 h-16 rounded-xl bg-surface-subtle border border-hairline overflow-hidden shrink-0 flex items-center justify-center relative cursor-pointer"
                  >
                    {item.kind === 'image' && src ? (
                      <img src={src} alt={item.mediaName} className="w-full h-full object-cover" />
                    ) : item.kind === 'video' ? (
                      <div className="w-full h-full bg-black/50 flex items-center justify-center text-white">
                        <Play className="w-5 h-5" />
                      </div>
                    ) : (
                      <FileText className="w-5 h-5 text-accent-hover" />
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* Full Media Tabs Gallery (Images / Videos / Files) */}
          {(galleryOpen || mediaItems.length === 0) && (
            <div className="border-t border-hairline/60 p-4 space-y-3">
              <div className="flex items-center gap-1.5 overflow-x-auto">
                {(
                  [
                    { id: 'all', label: 'الكل' },
                    { id: 'image', label: 'الصور' },
                    { id: 'video', label: 'الفيديو' },
                    { id: 'file', label: 'الملفات' },
                  ] as { id: MediaTab; label: string }[]
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setMediaTab(t.id)}
                    className={`px-3.5 h-8 rounded-full text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      mediaTab === t.id
                        ? 'bg-accent-soft text-accent-hover border border-accent-hover/40'
                        : 'bg-surface-subtle text-ink-muted hover:text-ink'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {filteredMedia.length === 0 ? (
                <div className="py-8 text-center text-xs text-ink-muted space-y-1.5">
                  <FolderOpen className="w-7 h-7 mx-auto opacity-50" />
                  <p>لا توجد وسائط أو ملفات في هذه المحادثة بعد.</p>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-2">
                  {filteredMedia.map((item) => {
                    const src = getMediaSrc(item);
                    if (item.kind === 'file') {
                      return (
                        <a
                          key={item.id}
                          href={src || '#'}
                          download={item.mediaName || 'file'}
                          className="col-span-3 p-3 rounded-xl bg-surface-subtle border border-hairline flex items-center justify-between gap-2 hover:bg-hairline"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <FileText className="w-4 h-4 text-accent-hover shrink-0" />
                            <span className="text-xs font-medium truncate">
                              {item.mediaName || 'مرفق'}
                            </span>
                          </div>
                          <span className="text-[11px] font-mono text-ink-muted shrink-0">
                            {Math.max(1, Math.round(item.mediaSize / 1024))} KB
                          </span>
                        </a>
                      );
                    }

                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          if (!src) return;
                          setLightbox({
                            open: true,
                            src,
                            kind: item.kind === 'video' ? 'video' : 'image',
                            title: item.mediaName || peer.displayName,
                            fileName: item.mediaName,
                          });
                        }}
                        className="aspect-square rounded-xl bg-surface-subtle border border-hairline overflow-hidden relative flex items-center justify-center cursor-pointer"
                      >
                        {item.kind === 'image' && src ? (
                          <img src={src} alt={item.mediaName} className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full bg-black/50 flex flex-col items-center justify-center gap-1 text-white">
                            <Play className="w-5 h-5" />
                            <span className="text-[10px] truncate max-w-[90%] px-1">
                              {item.mediaName || 'فيديو'}
                            </span>
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <MediaLightboxModal
        open={lightbox.open}
        src={lightbox.src}
        kind={lightbox.kind}
        title={lightbox.title}
        fileName={lightbox.fileName}
        allowDownload={!blockScreenshots}
        onClose={() => setLightbox((prev) => ({ ...prev, open: false }))}
      />
    </div>
  );
}
