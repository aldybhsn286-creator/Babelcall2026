import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Ban,
  Camera,
  Check,
  CheckCheck,
  Copy,
  Download,
  FileText,
  Forward,
  Image as ImageIcon,
  Languages,
  Loader2,
  MapPin,
  Mic,
  MoreVertical,
  Phone,
  Play,
  Plus,
  Reply,
  RotateCcw,
  Search,
  Send,
  Smile,
  Square,
  Trash2,
  Users,
  Video,
  X,
} from 'lucide-react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import {
  deleteMessageForEveryone,
  deleteMessageForMe,
  deriveDirectChatId,
  markDirectMessagesRead,
  patchLocalMessageTranslation,
  sendDirectMessage,
  setTypingStatus,
  subscribeDirectMessages,
  toggleMessageReaction,
  translateDirectMessage,
} from '../lib/chatService';
import {
  blockUserAccount,
  SavedContactRecord,
  submitUserReport,
} from '../lib/userService';
import { formatLastSeen, isUserOnline } from '../utils/presence';
import {
  DirectChatSummary,
  DirectMessageKind,
  DirectMessageRecord,
  DirectMessageReplyRef,
  PeerProfileInfo,
  SUPPORTED_LANGUAGES,
} from '../shared/types';
import { resolveAvatarUrl } from '../utils/avatarPresets';
import {
  fileToCompactDataUrl,
  getChatLastReadAt,
  getMediaBlob,
  loadChatTranslatePref,
  loadChatWallpaper,
  loadLocalProfileExtras,
  saveChatTranslatePref,
  saveChatWallpaper,
  setChatClearedAt,
} from '../utils/chatStorage';
import { setActiveOpenChatId } from '../utils/notifications';
import { copyTextToClipboard } from '../utils/share';
import { formatClockTime, formatDuration } from '../utils/storage';
import { MediaLightboxModal } from './MediaLightboxModal';
import { useScreenGuard } from '../contexts/ScreenGuardContext';

interface EmojiCategory {
  id: string;
  label: string;
  icon: string;
  items: string[];
}

const EMOJI_CATEGORIES: EmojiCategory[] = [
  {
    id: 'smileys',
    label: 'ابتسامات',
    icon: '😍',
    items: [
      '😀', '😂', '🤣', '😊', '😍', '🥰', '😘', '😎',
      '🤩', '🥳', '😇', '🤗', '🤭', '😉', '😌', '😏',
      '🤔', '🥹', '😭', '😤', '😴', '🤯', '😱', '🤠',
      '🤪', '🧐', '😅', '😬', '😶‍🌫️', '🫡', '🫶', '🙏',
    ],
  },
  {
    id: 'hearts',
    label: 'قلوب',
    icon: '❤️',
    items: [
      '❤️', '🩷', '🧡', '💛', '💚', '💙', '💜', '🖤',
      '🤍', '💖', '💗', '💓', '💞', '💕', '💘', '💝',
      '❤️‍🔥', '✨', '💫', '🌟', '🔥', '💥', '🎉', '🎊',
      '🎁', '🏆', '🥇', '💎', '👑', '🌹', '🌸', '🌺',
    ],
  },
  {
    id: 'hands',
    label: 'إشارات',
    icon: '👍',
    items: [
      '👍', '👎', '👌', '🤌', '✌️', '🤞', '🤟', '🤘',
      '🤙', '👋', '🤚', '🖐️', '👏', '🙌', '🤝', '💪',
      '☝️', '👉', '👈', '🙏', '✍️', '💅', '👀', '💯',
    ],
  },
  {
    id: 'fun',
    label: 'أنشطة',
    icon: '🎧',
    items: [
      '☕', '🍵', '🍕', '🍔', '🍟', '🍦', '🍰', '🍫',
      '🎧', '🎵', '🎶', '🎤', '🎬', '🎮', '⚽', '🏀',
      '🚗', '✈️', '🚀', '🌍', '🌙', '☀️', '🌈', '⭐',
    ],
  },
];

const QUICK_REACTIONS = ['😂', '❤️', '😢', '👍', '😮', '🙏'];
const EXTENDED_REACTIONS = [
  '🤣', '😍', '😭', '🔥', '👏', '🎉',
  '😡', '🤔', '💯', '🥰', '😎', '🥳',
  '😔', '😱', '👌', '💔', '✨', '🫡',
];

function groupMessageReactions(
  reactions: Record<string, string> | undefined,
  currentUid: string
): Array<{ emoji: string; count: number; mine: boolean }> {
  if (!reactions || typeof reactions !== 'object') return [];
  const buckets = new Map<string, { emoji: string; count: number; mine: boolean }>();
  for (const [uid, emoji] of Object.entries(reactions)) {
    if (!emoji || typeof emoji !== 'string') continue;
    const prev = buckets.get(emoji);
    if (prev) {
      prev.count += 1;
      if (uid === currentUid) prev.mine = true;
    } else {
      buckets.set(emoji, { emoji, count: 1, mine: uid === currentUid });
    }
  }
  return Array.from(buckets.values());
}

function isEmojiOnlyText(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 16) return false;
  return /^[\p{Extended_Pictographic}\p{Emoji_Presentation}\uFE0F\u200D\s]+$/u.test(trimmed);
}

function getMessagePreviewText(msg: { kind: DirectMessageKind; text: string; mediaName?: string; translation?: string; autoTranslated?: boolean }): string {
  const txt = (msg.autoTranslated && msg.translation ? msg.translation : msg.text || '').trim();
  if (txt) return txt.slice(0, 180);
  if (msg.kind === 'image') return '📷 صورة';
  if (msg.kind === 'video') return '🎥 فيديو';
  if (msg.kind === 'audio') return '🎤 رسالة صوتية';
  return `📎 ${msg.mediaName || 'ملف'}`;
}

interface ForwardTarget {
  uid: string;
  username: string;
  displayName: string;
  photoURL: string;
}

interface DirectChatViewProps {
  chatId: string;
  cloudChatExists: boolean;
  currentUid: string;
  currentName: string;
  currentLang: string;
  peer: PeerProfileInfo;
  contacts?: SavedContactRecord[];
  recentChats?: DirectChatSummary[];
  peerTyping?: boolean;
  canSyncCloud: boolean;
  onBack: () => void;
  onOpenPeerProfile: () => void;
  onStartAudioCall: () => void;
  onStartVideoCall: () => void;
  onJoinGameRoom?: (roomCode: string) => void;
  onMessagesChange?: (messages: DirectMessageRecord[]) => void;
  onToast: (msg: string) => void;
}

export function DirectChatView({
  chatId,
  cloudChatExists,
  currentUid,
  currentName,
  currentLang,
  peer,
  contacts = [],
  recentChats = [],
  peerTyping = false,
  canSyncCloud,
  onBack,
  onOpenPeerProfile,
  onStartAudioCall,
  onStartVideoCall,
  onJoinGameRoom,
  onMessagesChange,
  onToast,
}: DirectChatViewProps) {
  const { blockScreenshots } = useScreenGuard();
  const [messages, setMessages] = useState<DirectMessageRecord[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [attachOpen, setAttachOpen] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [activeEmojiCat, setActiveEmojiCat] = useState<string>('smileys');
  const [contactPickerOpen, setContactPickerOpen] = useState(false);
  const [msgActionId, setMsgActionId] = useState<string | null>(null);
  const [reactMoreOpen, setReactMoreOpen] = useState(false);
  const [deleteSubmenuOpen, setDeleteSubmenuOpen] = useState(false);
  const gestureConsumedRef = useRef(false);
  const [blockDialogOpen, setBlockDialogOpen] = useState(false);
  const [reportChecked, setReportChecked] = useState(false);
  const [blockingUser, setBlockingUser] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordSec, setRecordSec] = useState(0);
  const [translatingIds, setTranslatingIds] = useState<Record<string, boolean>>({});
  const [localTranslations, setLocalTranslations] = useState<Record<string, string>>({});
  const [replyToMsg, setReplyToMsg] = useState<DirectMessageRecord | null>(null);
  const [forwardMsg, setForwardMsg] = useState<DirectMessageRecord | null>(null);
  const [forwardQuery, setForwardQuery] = useState('');
  const [selectedForwardUids, setSelectedForwardUids] = useState<string[]>([]);
  const [forwarding, setForwarding] = useState(false);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
  const [swipeVisual, setSwipeVisual] = useState<{ msgId: string; offsetX: number } | null>(null);
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressStartRef = useRef<{ x: number; y: number } | null>(null);
  const swipeRef = useRef<{
    msgId: string;
    startX: number;
    startY: number;
    offsetX: number;
    locked: 'none' | 'horizontal' | 'vertical';
    hapticFired: boolean;
  } | null>(null);
  const msgElsRef = useRef<Record<string, HTMLDivElement | null>>({});
  const composerInputRef = useRef<HTMLInputElement | null>(null);
  const highlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [wallpaperUrl, setWallpaperUrl] = useState<string>(() => loadChatWallpaper(chatId));
  const [translatePref, setTranslatePref] = useState(() =>
    loadChatTranslatePref(chatId, peer.language && peer.language !== currentLang ? peer.language : 'en')
  );
  const [blobUrls, setBlobUrls] = useState<Record<string, string>>({});
  const [lightbox, setLightbox] = useState<{
    open: boolean;
    src: string;
    kind: 'image' | 'video';
    title?: string;
    fileName?: string;
  }>({ open: false, src: '', kind: 'image' });

  const initialReadBoundaryRef = useRef<number>(getChatLastReadAt(chatId));
  const endRef = useRef<HTMLDivElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const wallpaperInputRef = useRef<HTMLInputElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordChunksRef = useRef<BlobPart[]>([]);
  const recordTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const typingStopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [liveLastSeen, setLiveLastSeen] = useState<number | undefined>(peer.lastSeen);
  const [liveHideLastSeen, setLiveHideLastSeen] = useState<boolean>(Boolean(peer.hideLastSeen));
  const [, setPresenceTick] = useState(0);

  // Track active open chat so in-app push notification is suppressed for this visible thread only
  useEffect(() => {
    setActiveOpenChatId(chatId);
    setReplyToMsg(null);
    setForwardMsg(null);
    setWallpaperUrl(loadChatWallpaper(chatId));
    setTranslatePref(
      loadChatTranslatePref(chatId, peer.language && peer.language !== currentLang ? peer.language : 'en')
    );
    return () => {
      setActiveOpenChatId(null);
      if (typingStopTimerRef.current) clearTimeout(typingStopTimerRef.current);
      if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
      void setTypingStatus(chatId, currentUid, false, canSyncCloud);
    };
  }, [chatId, currentLang, currentUid, peer.language, canSyncCloud]);

  // Sync live peer presence document
  useEffect(() => {
    setLiveLastSeen(peer.lastSeen);
    setLiveHideLastSeen(Boolean(peer.hideLastSeen));
    if (!canSyncCloud || !peer.uid || peer.uid === 'guest_local') return;

    const unsub = onSnapshot(
      doc(db, 'users', peer.uid),
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data() as { lastSeen?: number; hideLastSeen?: boolean };
        setLiveLastSeen(typeof data.lastSeen === 'number' ? data.lastSeen : undefined);
        setLiveHideLastSeen(Boolean(data.hideLastSeen));
      },
      () => {
        // Ignore transient permission/offline read errors
      }
    );

    const timer = setInterval(() => setPresenceTick((t) => t + 1), 15000);
    return () => {
      unsub();
      clearInterval(timer);
    };
  }, [canSyncCloud, peer.uid, peer.lastSeen, peer.hideLastSeen]);

  const peerIsOnline = isUserOnline(liveLastSeen, liveHideLastSeen);
  const presenceLabel = peerTyping ? 'يكتب الآن...' : formatLastSeen(liveLastSeen, liveHideLastSeen);

  useEffect(() => {
    initialReadBoundaryRef.current = getChatLastReadAt(chatId);
    const unsub = subscribeDirectMessages(
      chatId,
      cloudChatExists,
      (list) => {
        setMessages(list);
        onMessagesChange?.(list);
        const { readReceipts } = loadLocalProfileExtras();
        void markDirectMessagesRead(chatId, currentUid, list, canSyncCloud, readReceipts);
      },
      currentUid
    );
    return unsub;
  }, [canSyncCloud, chatId, cloudChatExists, currentUid, onMessagesChange]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const createdBlobUrlsRef = useRef<string[]>([]);

  // Hydrate IndexedDB media blobs into object URLs cleanly
  useEffect(() => {
    let cancelled = false;

    const loadBlobs = async () => {
      const updates: Record<string, string> = {};
      for (const m of messages) {
        if (!m.mediaDataUrl && m.localBlobKey && !blobUrls[m.id]) {
          const blob = await getMediaBlob(m.localBlobKey);
          if (blob && !cancelled) {
            const url = URL.createObjectURL(blob);
            createdBlobUrlsRef.current.push(url);
            updates[m.id] = url;
          }
        }
      }
      if (!cancelled && Object.keys(updates).length > 0) {
        setBlobUrls((prev) => ({ ...prev, ...updates }));
      }
    };
    void loadBlobs();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages]);

  useEffect(() => {
    const urls = createdBlobUrlsRef.current;
    return () => {
      for (const u of urls) {
        URL.revokeObjectURL(u);
      }
      if (recordTimerRef.current) clearInterval(recordTimerRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // Ignore
        }
      }
    };
  }, []);

  const firstUnreadIndex = useMemo(() => {
    const boundary = initialReadBoundaryRef.current;
    if (!boundary) return -1;
    return messages.findIndex((m) => m.senderUid !== currentUid && m.timestamp > boundary);
  }, [messages, currentUid]);

  const updateTranslatePref = (patch: Partial<typeof translatePref>) => {
    setTranslatePref((prev) => {
      const next = { ...prev, ...patch };
      saveChatTranslatePref(chatId, next);
      return next;
    });
  };

  const handleDraftChange = (value: string) => {
    setDraft(value);
    const hasText = value.trim().length > 0;
    void setTypingStatus(chatId, currentUid, hasText, canSyncCloud);
    if (typingStopTimerRef.current) clearTimeout(typingStopTimerRef.current);
    if (hasText) {
      typingStopTimerRef.current = setTimeout(() => {
        void setTypingStatus(chatId, currentUid, false, canSyncCloud);
      }, 3200);
    }
  };

  const appendEmojiToDraft = (emoji: string) => {
    setDraft((prev) => {
      const next = `${prev}${emoji}`;
      void setTypingStatus(chatId, currentUid, true, canSyncCloud);
      return next;
    });
    if (typingStopTimerRef.current) clearTimeout(typingStopTimerRef.current);
    typingStopTimerRef.current = setTimeout(() => {
      void setTypingStatus(chatId, currentUid, false, canSyncCloud);
    }, 3200);
  };

  const buildReplyRef = (target: DirectMessageRecord | null): DirectMessageReplyRef | undefined => {
    if (!target || target.deletedForAll) return undefined;
    return {
      id: target.id,
      senderUid: target.senderUid,
      senderName: (target.senderUid === currentUid ? currentName : target.senderName || peer.displayName).slice(0, 48),
      kind: target.kind,
      text: getMessagePreviewText(target).slice(0, 200),
    };
  };

  const handleSendText = async (overrideText?: string) => {
    const clean = (overrideText ?? draft).trim();
    if (!clean) return;
    if (overrideText === undefined) setDraft('');
    const pendingReply = buildReplyRef(replyToMsg);
    setReplyToMsg(null);
    setEmojiOpen(false);
    void setTypingStatus(chatId, currentUid, false, canSyncCloud);

    const shouldAutoTranslate =
      translatePref.autoTranslateOutgoing &&
      !isEmojiOnlyText(clean) &&
      translatePref.targetLang !== currentLang;

    // Fast path: send immediately with zero hanging when translation is off or takes >2.8s
    if (!shouldAutoTranslate) {
      setSending(true);
      try {
        await sendDirectMessage({
          chatId,
          senderUid: currentUid,
          senderName: currentName,
          peerUid: peer.uid,
          peerUsername: peer.username,
          peerDisplayName: peer.displayName,
          peerPhotoURL: peer.photoURL || '',
          kind: 'text',
          text: clean,
          translation: '',
          autoTranslated: false,
          replyTo: pendingReply,
          canSyncCloud,
          peerIsOnline,
        });
      } catch (err) {
        onToast(err instanceof Error ? err.message : 'تعذر إرسال الرسالة.');
      } finally {
        setSending(false);
      }
      return;
    }

    setSending(true);
    let sentTranslated = '';
    let autoTranslated = false;
    try {
      const result = await translateDirectMessage(clean, currentLang, translatePref.targetLang, 2800);
      if (result) {
        sentTranslated = result;
        autoTranslated = true;
      }
    } catch {
      // Never block message sending if translation times out or fails
    }

    try {
      const sent = await sendDirectMessage({
        chatId,
        senderUid: currentUid,
        senderName: currentName,
        peerUid: peer.uid,
        peerUsername: peer.username,
        peerDisplayName: peer.displayName,
        peerPhotoURL: peer.photoURL || '',
        kind: 'text',
        text: autoTranslated ? sentTranslated : clean,
        translation: autoTranslated ? sentTranslated : '',
        autoTranslated,
        replyTo: pendingReply,
        canSyncCloud,
        peerIsOnline,
      });
      // If quick translation missed the window, retry once in background and attach locally
      if (!autoTranslated && sent?.id) {
        void translateDirectMessage(clean, currentLang, translatePref.targetLang, 6500)
          .then((bgResult) => {
            if (bgResult) {
              setLocalTranslations((prev) => ({ ...prev, [sent.id]: bgResult }));
              void patchLocalMessageTranslation(chatId, sent.id, bgResult);
            }
          })
          .catch(() => {});
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'تعذر إرسال الرسالة.');
    } finally {
      setSending(false);
    }
  };

  const handleSendAttachment = async (file: File, kind: DirectMessageKind) => {
    setAttachOpen(false);
    setSending(true);
    const pendingReply = buildReplyRef(replyToMsg);
    setReplyToMsg(null);
    try {
      const compactUrl = await fileToCompactDataUrl(file);
      await sendDirectMessage({
        chatId,
        senderUid: currentUid,
        senderName: currentName,
        peerUid: peer.uid,
        peerUsername: peer.username,
        peerDisplayName: peer.displayName,
        peerPhotoURL: peer.photoURL || '',
        kind,
        text: '',
        mediaName: file.name || `${kind}-${Date.now()}`,
        mediaMime: file.type || 'application/octet-stream',
        mediaSize: file.size || 0,
        mediaDataUrl: compactUrl,
        blob: file,
        replyTo: pendingReply,
        canSyncCloud,
        peerIsOnline,
      });
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'تعذر إرسال المرفق.');
    } finally {
      setSending(false);
    }
  };

  const handleSendLocation = async () => {
    setAttachOpen(false);

    const sendCoords = (latitude: number, longitude: number) => {
      const lat = latitude.toFixed(5);
      const lng = longitude.toFixed(5);
      const mapUrl = `https://maps.google.com/?q=${lat},${lng}`;
      void handleSendText(`📍 الموقع الحالي:\n${mapUrl}`);
    };

    // 1. Try Capacitor native Geolocation plugin if present in Android APK
    try {
      const capGeo = (
        window as unknown as {
          Capacitor?: {
            isNativePlatform?: () => boolean;
            Plugins?: {
              Geolocation?: {
                requestPermissions?: () => Promise<{ location?: string }>;
                getCurrentPosition?: (opts?: { enableHighAccuracy?: boolean; timeout?: number }) => Promise<{
                  coords?: { latitude: number; longitude: number };
                }>;
              };
            };
          };
        }
      ).Capacitor;
      if (capGeo?.isNativePlatform?.() && capGeo.Plugins?.Geolocation?.getCurrentPosition) {
        onToast('جاري تحديد موقعك الحالي…');
        await capGeo.Plugins.Geolocation.requestPermissions?.().catch(() => {});
        const pos = await capGeo.Plugins.Geolocation.getCurrentPosition({
          enableHighAccuracy: true,
          timeout: 10000,
        });
        if (pos?.coords) {
          sendCoords(pos.coords.latitude, pos.coords.longitude);
          return;
        }
      }
    } catch {
      // Fall through to standard Web Geolocation API
    }

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      onToast('تحديد الموقع غير مدعوم على هذا الجهاز.');
      return;
    }

    // 2. Check browser permission state first for clear user guidance
    try {
      if (navigator.permissions && typeof navigator.permissions.query === 'function') {
        const perm = await navigator.permissions.query({ name: 'geolocation' as PermissionName });
        if (perm.state === 'denied') {
          onToast('تم حظر إذن الموقع — فعّله من إعدادات المتصفح أو أيقونة القفل بجانب الرابط.');
          return;
        }
      }
    } catch {
      // Ignore if permissions API unsupported
    }

    onToast('جاري جلب موقعك الحالي…');
    const tryLowAccuracyFallback = () => {
      navigator.geolocation.getCurrentPosition(
        (pos) => sendCoords(pos.coords.latitude, pos.coords.longitude),
        (err) => {
          if (err.code === 1) {
            onToast('يرجى السماح بإذن الموقع من إعدادات المتصفح أو الهاتف والمحاولة مجدداً.');
          } else if (err.code === 2) {
            onToast('تأكد من تشغيل GPS / خدمات الموقع.');
          } else {
            onToast('انتهت مهلة تحديد الموقع — حاول مجدداً في مكان مفتوح.');
          }
        },
        { enableHighAccuracy: false, timeout: 14000, maximumAge: 60000 }
      );
    };

    navigator.geolocation.getCurrentPosition(
      (pos) => sendCoords(pos.coords.latitude, pos.coords.longitude),
      (err) => {
        if (err.code === 1) {
          onToast('يرجى السماح بإذن الموقع من إعدادات المتصفح أو الهاتف.');
          return;
        }
        tryLowAccuracyFallback();
      },
      { enableHighAccuracy: true, timeout: 6500, maximumAge: 15000 }
    );
  };

  const handleSendContactCard = (c: SavedContactRecord) => {
    setContactPickerOpen(false);
    setAttachOpen(false);
    void handleSendText(`👤 جهة اتصال:\n${c.displayName} (@${c.username})`);
  };

  const handleWallpaperPick = async (file: File) => {
    setMenuOpen(false);
    try {
      const compact = await fileToCompactDataUrl(file, 450000);
      if (!compact) {
        onToast('تعذر تحميل الخلفية. جرّب صورة أصغر حجماً.');
        return;
      }
      saveChatWallpaper(chatId, compact);
      setWallpaperUrl(compact);
      onToast('تم تحديث خلفية المحادثة');
    } catch {
      onToast('تعذر قراءة صورة الخلفية.');
    }
  };

  const startVoiceRecord = async () => {
    if (recording) {
      mediaRecorderRef.current?.stop();
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      onToast('التسجيل الصوتي غير مدعوم في هذا المتصفح.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      recordChunksRef.current = [];
      mediaRecorderRef.current = recorder;
      setRecordSec(0);
      setRecording(true);

      recordTimerRef.current = setInterval(() => {
        setRecordSec((s) => s + 1);
      }, 1000);

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        if (recordTimerRef.current) {
          clearInterval(recordTimerRef.current);
          recordTimerRef.current = null;
        }
        setRecording(false);
        stream.getTracks().forEach((t) => t.stop());

        const blob = new Blob(recordChunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        if (blob.size === 0) return;

        const readerUrl =
          blob.size <= 140000
            ? await new Promise<string>((resolve) => {
                const fr = new FileReader();
                fr.onload = () => resolve(String(fr.result || ''));
                fr.onerror = () => resolve('');
                fr.readAsDataURL(blob);
              })
            : '';

        const pendingReply = buildReplyRef(replyToMsg);
        setReplyToMsg(null);
        await sendDirectMessage({
          chatId,
          senderUid: currentUid,
          senderName: currentName,
          peerUid: peer.uid,
          peerUsername: peer.username,
          peerDisplayName: peer.displayName,
          peerPhotoURL: peer.photoURL || '',
          kind: 'audio',
          text: '',
          mediaName: `رسالة صوتية (${formatDuration(recordSec)})`,
          mediaMime: blob.type || 'audio/webm',
          mediaSize: blob.size,
          mediaDataUrl: readerUrl,
          blob,
          replyTo: pendingReply,
          canSyncCloud,
          peerIsOnline,
        });
      };

      recorder.start();
    } catch {
      onToast('يرجى السماح بالوصول إلى الميكروفون لتسجيل رسالة صوتية.');
      setRecording(false);
    }
  };

  const handleTranslateBubble = async (msg: DirectMessageRecord) => {
    setMsgActionId(null);
    if (!msg.text || translatingIds[msg.id]) return;
    setTranslatingIds((prev) => ({ ...prev, [msg.id]: true }));
    try {
      const fromLang = msg.senderUid === currentUid ? currentLang : peer.language || 'en';
      const toLang =
        msg.senderUid === currentUid
          ? translatePref.targetLang || peer.language || 'en'
          : currentLang;
      const result = await translateDirectMessage(
        msg.text,
        fromLang,
        fromLang === toLang ? 'en' : toLang
      );
      if (result) {
        setLocalTranslations((prev) => ({ ...prev, [msg.id]: result }));
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'تعذر ترجمة الرسالة.');
    } finally {
      setTranslatingIds((prev) => ({ ...prev, [msg.id]: false }));
    }
  };

  const handleDeleteForMe = (msgId: string) => {
    setMsgActionId(null);
    setDeleteSubmenuOpen(false);
    deleteMessageForMe(chatId, currentUid, msgId);
    onToast('تم حذف الرسالة لديك');
  };

  const handleDeleteForEveryone = async (msgId: string) => {
    setMsgActionId(null);
    setDeleteSubmenuOpen(false);
    setReactMoreOpen(false);
    try {
      await deleteMessageForEveryone(chatId, msgId, canSyncCloud);
      onToast('تم حذف الرسالة لدى الجميع');
    } catch {
      onToast('تعذر حذف الرسالة لدى الجميع حالياً.');
    }
  };

  const handleReactToMessage = async (msg: DirectMessageRecord, emoji: string) => {
    if (msg.deletedForAll) return;
    setMsgActionId(null);
    setDeleteSubmenuOpen(false);
    setReactMoreOpen(false);
    try {
      navigator.vibrate?.(10);
    } catch {
      // optional haptic feedback
    }
    try {
      await toggleMessageReaction(
        chatId,
        msg.id,
        currentUid,
        emoji,
        msg.reactions,
        canSyncCloud
      );
    } catch {
      onToast('تعذر حفظ التفاعل حالياً. حاول مرة أخرى.');
    }
  };

  const handleConfirmBlock = async () => {
    if (blockingUser) return;
    setBlockingUser(true);
    try {
      if (canSyncCloud && peer.uid && peer.uid !== 'guest_local') {
        await blockUserAccount(currentUid, {
          uid: peer.uid,
          username: peer.username,
          displayName: peer.displayName,
          photoURL: peer.photoURL,
        });
        if (reportChecked) {
          await submitUserReport({
            reporterUid: currentUid,
            reportedUid: peer.uid,
            reportedUsername: peer.username,
            reportedDisplayName: peer.displayName,
            reason: 'إبلاغ أثناء الحظر من داخل المحادثة',
            chatId,
          });
        }
      }
      setBlockDialogOpen(false);
      setReportChecked(false);
      onToast(
        reportChecked
          ? `تم حظر ${peer.displayName} وإرسال البلاغ للدعم`
          : `تم حظر ${peer.displayName}`
      );
      onBack();
    } catch {
      onToast('تعذر حظر المستخدم حالياً. حاول مرة أخرى.');
    } finally {
      setBlockingUser(false);
    }
  };

  const SWIPE_THRESHOLD = 56;
  const SWIPE_MAX = 88;

  const forwardTargets = useMemo<ForwardTarget[]>(() => {
    const map = new Map<string, ForwardTarget>();
    // Include current peer so user can also forward inside same chat if desired
    if (peer.uid && peer.uid !== currentUid) {
      map.set(peer.uid, {
        uid: peer.uid,
        username: peer.username,
        displayName: peer.displayName,
        photoURL: peer.photoURL || '',
      });
    }
    for (const c of contacts) {
      if (!c.contactUid || c.contactUid === currentUid) continue;
      map.set(c.contactUid, {
        uid: c.contactUid,
        username: c.username,
        displayName: c.displayName,
        photoURL: c.photoURL || '',
      });
    }
    for (const dc of recentChats) {
      if (!dc.peerUid || dc.peerUid === currentUid) continue;
      if (!map.has(dc.peerUid)) {
        map.set(dc.peerUid, {
          uid: dc.peerUid,
          username: dc.peerUsername,
          displayName: dc.peerDisplayName || dc.peerUsername,
          photoURL: dc.peerPhotoURL || '',
        });
      }
    }
    const q = forwardQuery.trim().toLowerCase();
    const list = Array.from(map.values());
    if (!q) return list;
    return list.filter(
      (t) =>
        t.displayName.toLowerCase().includes(q) ||
        t.username.toLowerCase().includes(q)
    );
  }, [contacts, recentChats, peer, currentUid, forwardQuery]);

  const startReplyTo = (msg: DirectMessageRecord) => {
    if (msg.deletedForAll) return;
    setMsgActionId(null);
    setDeleteSubmenuOpen(false);
    setReplyToMsg(msg);
    window.setTimeout(() => composerInputRef.current?.focus(), 40);
  };

  const openForwardModal = (msg: DirectMessageRecord) => {
    if (msg.deletedForAll) return;
    setMsgActionId(null);
    setDeleteSubmenuOpen(false);
    setForwardQuery('');
    setSelectedForwardUids([]);
    setForwardMsg(msg);
  };

  const toggleForwardTarget = (uid: string) => {
    setSelectedForwardUids((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const handleConfirmForward = async () => {
    if (!forwardMsg || selectedForwardUids.length === 0 || forwarding) return;
    setForwarding(true);
    try {
      const storedBlob = forwardMsg.localBlobKey
        ? await getMediaBlob(forwardMsg.localBlobKey).catch(() => undefined)
        : undefined;
      const bodyText =
        forwardMsg.autoTranslated && forwardMsg.translation
          ? forwardMsg.translation
          : forwardMsg.text;

      let sentCount = 0;
      for (const uid of selectedForwardUids) {
        const target = forwardTargets.find((t) => t.uid === uid);
        if (!target) continue;
        const targetChatId =
          target.uid === peer.uid ? chatId : deriveDirectChatId(currentUid, target.uid);
        await sendDirectMessage({
          chatId: targetChatId,
          senderUid: currentUid,
          senderName: currentName,
          peerUid: target.uid,
          peerUsername: target.username,
          peerDisplayName: target.displayName,
          peerPhotoURL: target.photoURL,
          kind: forwardMsg.kind,
          text: bodyText || '',
          translation: forwardMsg.translation && !forwardMsg.autoTranslated ? forwardMsg.translation : '',
          mediaName: forwardMsg.mediaName || '',
          mediaMime: forwardMsg.mediaMime || '',
          mediaSize: forwardMsg.mediaSize || 0,
          mediaDataUrl: forwardMsg.mediaDataUrl || '',
          blob: storedBlob ?? undefined,
          forwarded: true,
          canSyncCloud,
        });
        sentCount += 1;
      }

      setForwardMsg(null);
      setSelectedForwardUids([]);
      onToast(
        sentCount === 1
          ? 'تم إعادة توجيه الرسالة ✓'
          : `تم إعادة التوجيه إلى ${sentCount} محادثات ✓`
      );
    } catch {
      onToast('تعذر إعادة توجيه الرسالة حالياً.');
    } finally {
      setForwarding(false);
    }
  };

  const jumpToMessage = (targetId: string) => {
    const el = msgElsRef.current[targetId];
    if (!el) {
      onToast('الرسالة الأصلية غير ظاهرة في السجل الحالي.');
      return;
    }
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightedMsgId(targetId);
    if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
    highlightTimerRef.current = setTimeout(() => {
      setHighlightedMsgId(null);
    }, 1400);
  };

  const clearLongPress = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    longPressStartRef.current = null;
  };

  const startBubbleGesture = (msg: DirectMessageRecord, clientX: number, clientY: number) => {
    clearLongPress();
    gestureConsumedRef.current = false;
    if (msg.deletedForAll) return;
    longPressStartRef.current = { x: clientX, y: clientY };
    swipeRef.current = {
      msgId: msg.id,
      startX: clientX,
      startY: clientY,
      offsetX: 0,
      locked: 'none',
      hapticFired: false,
    };
    longPressTimerRef.current = setTimeout(() => {
      // Do not open context menu while user is actively swiping horizontally
      if (swipeRef.current?.locked === 'horizontal') return;
      gestureConsumedRef.current = true;
      swipeRef.current = null;
      setSwipeVisual(null);
      try {
        navigator.vibrate?.(18);
      } catch {
        // optional haptic feedback
      }
      setDeleteSubmenuOpen(false);
      setReactMoreOpen(false);
      setMsgActionId(msg.id);
    }, 420);
  };

  const moveBubbleGesture = (clientX: number, clientY: number) => {
    const sw = swipeRef.current;
    if (!sw) return;
    const dx = clientX - sw.startX;
    const dy = clientY - sw.startY;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);

    if (absX > 10 || absY > 10) {
      clearLongPress();
    }

    if (sw.locked === 'none') {
      if (absY > 10 && absY >= absX) {
        sw.locked = 'vertical';
        return;
      }
      if (absX > 12 && absX > absY * 1.2) {
        sw.locked = 'horizontal';
      }
    }

    if (sw.locked === 'horizontal') {
      // Gentle elastic clamping between -SWIPE_MAX (left = Reply) and +SWIPE_MAX (right = Forward)
      const clamped = Math.max(-SWIPE_MAX, Math.min(SWIPE_MAX, dx * 0.85));
      sw.offsetX = clamped;
      setSwipeVisual({ msgId: sw.msgId, offsetX: clamped });

      const crossed = Math.abs(clamped) >= SWIPE_THRESHOLD;
      if (crossed && !sw.hapticFired) {
        sw.hapticFired = true;
        try {
          navigator.vibrate?.(12);
        } catch {
          // optional haptic feedback
        }
      } else if (!crossed && sw.hapticFired) {
        sw.hapticFired = false;
      }
    }
  };

  const endBubbleGesture = (msg: DirectMessageRecord) => {
    clearLongPress();
    const sw = swipeRef.current;
    swipeRef.current = null;
    if (!sw || sw.msgId !== msg.id) {
      setSwipeVisual(null);
      return;
    }
    const finalOffset = sw.offsetX;
    setSwipeVisual(null);
    if (sw.locked === 'horizontal') {
      gestureConsumedRef.current = true;
      if (finalOffset <= -SWIPE_THRESHOLD) {
        startReplyTo(msg);
      } else if (finalOffset >= SWIPE_THRESHOLD) {
        openForwardModal(msg);
      }
    }
  };

  const cancelBubbleGesture = () => {
    clearLongPress();
    swipeRef.current = null;
    setSwipeVisual(null);
  };

  const handleClearChat = () => {
    const now = Date.now();
    setChatClearedAt(chatId, now);
    setMessages([]);
    onMessagesChange?.([]);
    setMenuOpen(false);
    onToast('تم مسح المحادثة من هذا الجهاز');
  };

  const resolvedAvatar = resolveAvatarUrl(peer.photoURL);
  const currentCategory =
    EMOJI_CATEGORIES.find((c) => c.id === activeEmojiCat) || EMOJI_CATEGORIES[0];

  return (
    <div dir="rtl" className={`fixed inset-0 z-40 lg:relative lg:inset-auto lg:z-auto lg:h-full flex flex-col bg-canvas text-ink ${blockScreenshots ? 'screen-guard-protected' : ''}`}>
      {/* Hidden File Inputs */}
      <input
        ref={photoInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void handleSendAttachment(f, 'image');
        }}
        className="hidden"
      />
      <input
        ref={videoInputRef}
        type="file"
        accept="video/*"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void handleSendAttachment(f, 'video');
        }}
        className="hidden"
      />
      <input
        ref={fileInputRef}
        type="file"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void handleSendAttachment(f, 'file');
        }}
        className="hidden"
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void handleSendAttachment(f, 'image');
        }}
        className="hidden"
      />
      <input
        ref={wallpaperInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void handleWallpaperPick(f);
        }}
        className="hidden"
      />

      {/* Top WhatsApp Chat Bar */}
      <header className="relative z-20 flex items-center justify-between gap-2 px-2 sm:px-4 h-16 pt-[env(safe-area-inset-top)] bg-surface border-b border-hairline/70 shrink-0">
        <div className="flex items-center gap-1.5 min-w-0 flex-1">
          <button
            type="button"
            onClick={onBack}
            className="w-10 h-10 rounded-full hover:bg-surface-subtle text-ink flex items-center justify-center cursor-pointer shrink-0"
            aria-label="رجوع"
          >
            <ArrowRight className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={onOpenPeerProfile}
            className="flex items-center gap-2.5 min-w-0 flex-1 text-right py-1 px-1.5 rounded-xl hover:bg-surface-subtle/60 transition-colors cursor-pointer"
          >
            <div className="w-10 h-10 rounded-full overflow-hidden bg-surface-subtle border border-white/10 flex items-center justify-center shrink-0">
              {resolvedAvatar ? (
                <img
                  src={resolvedAvatar}
                  alt={peer.displayName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="text-sm font-bold text-ink">
                  {peer.displayName.slice(0, 1).toUpperCase()}
                </span>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-bold text-ink truncate leading-tight">
                {peer.displayName}
              </p>
              <p
                className={`text-[11px] truncate mt-0.5 ${
                  peerTyping || presenceLabel === 'متصل الآن'
                    ? 'text-accent-hover font-semibold'
                    : 'text-ink-muted'
                }`}
              >
                {presenceLabel}
              </p>
            </div>
          </button>
        </div>

        {/* Call Buttons + Overflow Menu */}
        <div className="flex items-center gap-0.5 shrink-0 relative">
          <button
            type="button"
            onClick={onStartVideoCall}
            className="w-10 h-10 rounded-full hover:bg-surface-subtle text-ink flex items-center justify-center cursor-pointer"
            aria-label="مكالمة فيديو"
            title="مكالمة فيديو مترجمة"
          >
            <Video className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={onStartAudioCall}
            className="w-10 h-10 rounded-full hover:bg-surface-subtle text-ink flex items-center justify-center cursor-pointer"
            aria-label="مكالمة صوتية"
            title="مكالمة صوتية مترجمة"
          >
            <Phone className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            className="w-10 h-10 rounded-full hover:bg-surface-subtle text-ink flex items-center justify-center cursor-pointer"
            aria-label="المزيد"
          >
            <MoreVertical className="w-5 h-5" />
          </button>

          {menuOpen && (
            <div className="absolute top-12 left-0 w-56 rounded-2xl bg-surface border border-hairline shadow-2xl py-1.5 z-40">
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setReportChecked(false);
                  setBlockDialogOpen(true);
                }}
                className="w-full px-4 py-2.5 text-right text-sm text-red-400 hover:bg-red-950/30 flex items-center gap-2.5 cursor-pointer"
              >
                <Ban className="w-4 h-4" />
                <span>حظر</span>
              </button>
              <button
                type="button"
                onClick={handleClearChat}
                className="w-full px-4 py-2.5 text-right text-sm text-red-400 hover:bg-red-950/30 flex items-center gap-2.5 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>مسح المحادثة</span>
              </button>
              <button
                type="button"
                onClick={() => wallpaperInputRef.current?.click()}
                className="w-full px-4 py-2.5 text-right text-sm hover:bg-surface-subtle flex items-center gap-2.5 cursor-pointer"
              >
                <ImageIcon className="w-4 h-4 text-accent-hover" />
                <span>تغيير الخلفية</span>
              </button>
              {wallpaperUrl && (
                <button
                  type="button"
                  onClick={() => {
                    saveChatWallpaper(chatId, '');
                    setWallpaperUrl('');
                    setMenuOpen(false);
                    onToast('تمت استعادة الخلفية الافتراضية');
                  }}
                  className="w-full px-4 py-2.5 text-right text-sm hover:bg-surface-subtle flex items-center gap-2.5 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4 text-ink-muted" />
                  <span>إعادة الخلفية الافتراضية</span>
                </button>
              )}
            </div>
          )}
        </div>
      </header>

      {/* Auto-translate active indicator bar */}
      {translatePref.autoTranslateOutgoing && (
        <div className="px-4 py-1.5 bg-[#0A332C] border-b border-accent/30 flex items-center justify-between gap-2 text-[11px] text-emerald-200 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Languages className="w-3.5 h-3.5 text-accent-hover shrink-0" />
            <span className="truncate">الترجمة اليدوية مفعّلة للرسائل الصادرة</span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <select
              value={translatePref.targetLang}
              onChange={(e) => updateTranslatePref({ targetLang: e.target.value })}
              className="bg-black/30 border border-white/15 rounded-lg px-2 py-0.5 text-[11px] text-white focus:outline-none"
            >
              {SUPPORTED_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code} className="bg-surface text-ink">
                  {l.nativeLabel}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => updateTranslatePref({ autoTranslateOutgoing: false })}
              className="p-0.5 rounded hover:bg-white/10 text-emerald-100 cursor-pointer"
              aria-label="إيقاف الترجمة"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Custom Wallpaper or Default WhatsApp Doodle Chat Body */}
      <div
        translate="no"
        data-no-translate="true"
        className={`notranslate flex-1 overflow-y-auto scrollbar-quiet px-3 sm:px-6 py-4 space-y-2 relative ${
          wallpaperUrl ? 'bg-cover bg-center bg-no-repeat' : 'wa-doodle-bg'
        }`}
        style={
          wallpaperUrl
            ? {
                backgroundImage: `linear-gradient(rgba(11,20,26,0.52), rgba(11,20,26,0.58)), url(${wallpaperUrl})`,
              }
            : undefined
        }
        onClick={() => {
          if (menuOpen) setMenuOpen(false);
          if (attachOpen) setAttachOpen(false);
          if (msgActionId) setMsgActionId(null);
        }}
      >
        {messages.length === 0 ? (
          <div className="my-10 mx-auto max-w-xs p-4 rounded-2xl bg-surface/90 border border-hairline text-center space-y-1.5 shadow-lg">
            <p className="text-xs font-bold text-accent-hover">محادثة خاصة مباشرة</p>
            <p className="text-[11px] text-ink-muted leading-relaxed">
              أرسل رسالة أو صورة أو فيديو أو ملف إلى {peer.displayName}، أو اضغط زر الاتصال لمكالمة مترجمة فوراً.
            </p>
          </div>
        ) : (
          messages.map((msg, idx) => {
            const isMine = msg.senderUid === currentUid;
            const mediaSrc = msg.mediaDataUrl || blobUrls[msg.id] || '';
            const manualTranslation = localTranslations[msg.id];
            const displayOnlyTranslation = Boolean(msg.autoTranslated && msg.translation);
            const emojiOnly = msg.kind === 'text' && isEmojiOnlyText(msg.text || '');
            const actionOpen = msgActionId === msg.id;
            const isSwipingThis = swipeVisual?.msgId === msg.id;
            const swipeOffset = isSwipingThis ? swipeVisual.offsetX : 0;
            const replyTriggerReady = swipeOffset <= -SWIPE_THRESHOLD;
            const forwardTriggerReady = swipeOffset >= SWIPE_THRESHOLD;
            const isHighlighted = highlightedMsgId === msg.id;
            const groupedReactions = msg.deletedForAll
              ? []
              : groupMessageReactions(msg.reactions, currentUid);

            return (
              <div
                key={msg.id}
                ref={(el) => {
                  msgElsRef.current[msg.id] = el;
                }}
              >
                {idx === firstUnreadIndex && (
                  <div className="my-3 flex items-center justify-center">
                    <span className="px-3.5 py-1 rounded-full bg-surface-subtle/95 border border-white/10 text-[11px] font-semibold text-accent-hover shadow">
                      رسائل غير مقروءة
                    </span>
                  </div>
                )}

                <div
                  className={`group/row flex items-end gap-1.5 ${isMine ? 'justify-start' : 'justify-end'} relative rounded-2xl transition-colors duration-500 ${
                    groupedReactions.length > 0 ? 'mb-3.5' : ''
                  } ${
                    isHighlighted ? 'bg-[#25D366]/20 ring-1 ring-[#25D366]/50' : ''
                  }`}
                >
                  {/* Swipe-LEFT indicator: Reply icon on the right side */}
                  {swipeOffset < -10 && (
                    <div
                      className={`pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full flex items-center justify-center transition-all ${
                        replyTriggerReady
                          ? 'bg-[#25D366] text-[#0B141A] scale-110 shadow-lg'
                          : 'bg-[#1F2C34]/90 text-[#25D366] scale-90'
                      }`}
                    >
                      <Reply className="w-4 h-4" />
                    </div>
                  )}

                  {/* Swipe-RIGHT indicator: Forward icon on the left side */}
                  {swipeOffset > 10 && (
                    <div
                      className={`pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full flex items-center justify-center transition-all ${
                        forwardTriggerReady
                          ? 'bg-sky-400 text-[#0B141A] scale-110 shadow-lg'
                          : 'bg-[#1F2C34]/90 text-sky-300 scale-90'
                      }`}
                    >
                      <Forward className="w-4 h-4" />
                    </div>
                  )}

                  <div
                    style={
                      swipeOffset !== 0
                        ? { transform: `translate3d(${swipeOffset}px, 0, 0)`, transition: 'none' }
                        : { transform: 'translate3d(0, 0, 0)', transition: 'transform 180ms ease-out' }
                    }
                    onClick={(e) => {
                      e.stopPropagation();
                      if (msg.deletedForAll) return;
                      if (gestureConsumedRef.current) {
                        gestureConsumedRef.current = false;
                        return;
                      }
                      const target = e.target as HTMLElement | null;
                      if (target?.closest('button, a, audio, video, input')) return;
                      setDeleteSubmenuOpen(false);
                      setReactMoreOpen(false);
                      setMsgActionId(msg.id);
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      cancelBubbleGesture();
                      setDeleteSubmenuOpen(false);
                      setReactMoreOpen(false);
                      setMsgActionId(actionOpen ? null : msg.id);
                    }}
                    onTouchStart={(e) => {
                      const target = e.target as HTMLElement | null;
                      if (target?.closest('audio, button, a')) return;
                      const touch = e.touches[0];
                      if (touch && !msg.deletedForAll) {
                        startBubbleGesture(msg, touch.clientX, touch.clientY);
                      }
                    }}
                    onTouchMove={(e) => {
                      const touch = e.touches[0];
                      if (touch) moveBubbleGesture(touch.clientX, touch.clientY);
                    }}
                    onTouchEnd={() => endBubbleGesture(msg)}
                    onTouchCancel={cancelBubbleGesture}
                    onPointerDown={(e) => {
                      const target = e.target as HTMLElement | null;
                      if (target?.closest('audio, button, a')) return;
                      if (e.pointerType === 'mouse' && e.button === 0 && !msg.deletedForAll) {
                        startBubbleGesture(msg, e.clientX, e.clientY);
                      }
                    }}
                    onPointerMove={(e) => {
                      if (e.pointerType === 'mouse') moveBubbleGesture(e.clientX, e.clientY);
                    }}
                    onPointerUp={() => endBubbleGesture(msg)}
                    onPointerLeave={cancelBubbleGesture}
                    className={`group select-none touch-pan-y max-w-[84%] sm:max-w-[68%] rounded-2xl px-3 py-2 shadow-sm space-y-1.5 relative cursor-pointer ${
                      msg.deletedForAll
                        ? isMine
                          ? 'bg-[#0A332C]/70 text-white/60 rounded-tr-sm border border-white/10 cursor-default'
                          : 'bg-[#182329]/80 text-white/60 rounded-tl-sm border border-white/10 cursor-default'
                        : emojiOnly
                        ? 'bg-transparent shadow-none px-1 py-1'
                        : isMine
                        ? 'bg-[#005C4B] text-[#E9EDEF] rounded-tr-sm'
                        : 'bg-[#1F2C34] text-[#E9EDEF] rounded-tl-sm'
                    }`}
                  >
                    {/* Forwarded label */}
                    {msg.forwarded && !msg.deletedForAll && (
                      <div className="flex items-center gap-1 text-[10.5px] italic text-white/65 -mt-0.5">
                        <Forward className="w-3 h-3 shrink-0" />
                        <span>مُعاد توجيهها</span>
                      </div>
                    )}

                    {/* Quoted Reply Block (tap to scroll to original message) */}
                    {msg.replyTo && !msg.deletedForAll && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          jumpToMessage(msg.replyTo!.id);
                        }}
                        className={`w-full text-right rounded-lg bg-black/25 hover:bg-black/35 px-2.5 py-1.5 border-r-[3px] transition-colors cursor-pointer ${
                          msg.replyTo.senderUid === currentUid
                            ? 'border-[#25D366]'
                            : 'border-sky-400'
                        }`}
                      >
                        <p
                          translate="no"
                          data-no-translate="true"
                          className={`notranslate text-[10.5px] font-bold truncate ${
                            msg.replyTo.senderUid === currentUid
                              ? 'text-[#25D366]'
                              : 'text-sky-300'
                          }`}
                        >
                          {msg.replyTo.senderUid === currentUid ? 'أنت' : msg.replyTo.senderName}
                        </p>
                        <p
                          dir="auto"
                          translate="no"
                          data-no-translate="true"
                          className="notranslate text-[11px] text-white/75 truncate mt-0.5"
                        >
                          {msg.replyTo.text}
                        </p>
                      </button>
                    )}

                    {/* Image Media */}
                    {msg.kind === 'image' && (
                      <button
                        type="button"
                        onClick={() => {
                          if (!mediaSrc) return;
                          setLightbox({
                            open: true,
                            src: mediaSrc,
                            kind: 'image',
                            title: msg.mediaName || peer.displayName,
                            fileName: msg.mediaName,
                          });
                        }}
                        className="block rounded-xl overflow-hidden bg-black/30 max-h-64 cursor-pointer"
                      >
                        {mediaSrc ? (
                          <img
                            src={mediaSrc}
                            alt={msg.mediaName || 'صورة'}
                            className="max-h-64 w-auto object-cover"
                          />
                        ) : (
                          <div className="px-6 py-8 text-xs text-white/70">صورة مرفقة</div>
                        )}
                      </button>
                    )}

                    {/* Video Media */}
                    {msg.kind === 'video' && (
                      <div className="rounded-xl overflow-hidden bg-black/40">
                        {mediaSrc ? (
                          <button
                            type="button"
                            onClick={() =>
                              setLightbox({
                                open: true,
                                src: mediaSrc,
                                kind: 'video',
                                title: msg.mediaName || 'فيديو',
                                fileName: msg.mediaName,
                              })
                            }
                            className="relative block w-56 h-36 bg-black/60 flex items-center justify-center cursor-pointer"
                          >
                            <video src={mediaSrc} className="w-full h-full object-cover opacity-80" />
                            <span className="absolute w-11 h-11 rounded-full bg-black/65 flex items-center justify-center text-white">
                              <Play className="w-5 h-5" />
                            </span>
                          </button>
                        ) : (
                          <div className="px-4 py-3 text-xs flex items-center gap-2 text-white/80">
                            <Video className="w-4 h-4 text-accent-hover" />
                            <span className="truncate">{msg.mediaName || 'فيديو مرفق'}</span>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Audio / Voice Note */}
                    {msg.kind === 'audio' && (
                      <div className="flex items-center gap-2 min-w-[200px]">
                        {mediaSrc ? (
                          <audio src={mediaSrc} controls className="h-9 max-w-[230px]" />
                        ) : (
                          <div className="flex items-center gap-2 text-xs py-1">
                            <Mic className="w-4 h-4 text-accent-hover" />
                            <span>{msg.mediaName || 'رسالة صوتية'}</span>
                          </div>
                        )}
                      </div>
                    )}

                    {/* File Attachment */}
                    {msg.kind === 'file' && (
                      <a
                        href={mediaSrc || '#'}
                        download={msg.mediaName || 'attachment'}
                        className="flex items-center gap-2.5 p-2.5 rounded-xl bg-black/20 hover:bg-black/30"
                      >
                        <FileText className="w-5 h-5 text-accent-hover shrink-0" />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold truncate">{msg.mediaName || 'ملف'}</p>
                          <p className="text-[10px] text-white/65 font-mono">
                            {Math.max(1, Math.round(msg.mediaSize / 1024))} KB
                          </p>
                        </div>
                        {mediaSrc && <Download className="w-4 h-4 text-white/75 shrink-0" />}
                      </a>
                    )}

                    {/* Deleted placeholder or Text Body */}
                    {msg.deletedForAll ? (
                      <p className="text-xs italic text-white/60 flex items-center gap-1.5 py-0.5">
                        <Ban className="w-3.5 h-3.5 shrink-0" />
                        <span>تم حذف هذه الرسالة</span>
                      </p>
                    ) : (
                      msg.text &&
                      (emojiOnly ? (
                        <p dir="auto" data-no-translate="true" className="text-4xl leading-tight emoji-pop-in emoji-3d select-none">
                          {msg.text}
                        </p>
                      ) : (
                        <p
                          dir="auto"
                          translate="no"
                          data-no-translate="true"
                          className="notranslate text-[14px] font-bold leading-relaxed whitespace-pre-wrap break-words"
                        >
                          {displayOnlyTranslation ? msg.translation : msg.text}
                        </p>
                      ))
                    )}

                    {/* One-tap Game Room Invite Action */}
                    {!msg.deletedForAll &&
                      msg.text &&
                      onJoinGameRoom &&
                      (() => {
                        const gameMatch =
                          msg.text.match(/[?&]game=([A-Z0-9]{4,16})/i) ||
                          msg.text.match(/\/game\/([A-Z0-9]{4,16})/i) ||
                          msg.text.match(/(?:Room\s*code|كود\s*الغرفة)[:\s]+([A-Z0-9]{4,16})/i);
                        const inviteCode = gameMatch?.[1]?.toUpperCase();
                        if (!inviteCode) return null;
                        return (
                          <button
                            type="button"
                            onClick={() => onJoinGameRoom(inviteCode)}
                            translate="no"
                            data-no-translate="true"
                            className="notranslate mt-1.5 w-full py-2 px-3 rounded-xl bg-[#25D366] hover:bg-[#1FB858] text-[#0B141A] text-xs font-black flex items-center justify-center gap-1.5 shadow cursor-pointer active:scale-[0.98]"
                          >
                            <span>🎮 دخول الغرفة ({inviteCode})</span>
                          </button>
                        );
                      })()}

                    {/* Manual Inline Translation Result (smaller beneath bold original) */}
                    {!msg.deletedForAll && !displayOnlyTranslation && (manualTranslation || msg.translation) && (
                      <p
                        dir="auto"
                        translate="no"
                        data-no-translate="true"
                        className="notranslate text-[11.5px] font-normal text-emerald-200/90 bg-black/20 rounded-lg px-2 py-1 border-r-2 border-accent-hover"
                      >
                        {manualTranslation || msg.translation}
                      </p>
                    )}

                    {/* Timestamp + Double Ticks + Translate Action (inline trash icon removed — use long press) */}
                    <div className="flex items-center justify-between gap-3 pt-0.5">
                      {!msg.deletedForAll && msg.text && !emojiOnly ? (
                        <button
                          type="button"
                          onClick={() => void handleTranslateBubble(msg)}
                          className="inline-flex items-center gap-1 text-[10px] text-white/70 hover:text-white cursor-pointer"
                          title="ترجمة الرسالة"
                        >
                          {translatingIds[msg.id] ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Languages className="w-3 h-3" />
                          )}
                          <span>ترجمة</span>
                        </button>
                      ) : (
                        <span />
                      )}

                      <div className="flex items-center gap-1 text-[10px] text-white/70 font-mono tabular-nums">
                        <span>{formatClockTime(msg.timestamp)}</span>
                        {isMine &&
                          (msg.status === 'read' ? (
                            <CheckCheck className="w-3.5 h-3.5 text-[#EF4444]" aria-label="تمت القراءة" />
                          ) : msg.status === 'delivered' ? (
                            <CheckCheck className="w-3.5 h-3.5 text-white/70" aria-label="تم التوصيل" />
                          ) : (
                            <Check className="w-3.5 h-3.5 text-white/70" aria-label="تم الإرسال" />
                          ))}
                      </div>
                    </div>
                    {/* Reaction Badges Row (tap any badge to toggle your reaction) */}
                    {groupedReactions.length > 0 && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className={`absolute -bottom-3.5 ${
                          isMine ? 'left-2' : 'right-2'
                        } flex items-center gap-1 z-10`}
                      >
                        {groupedReactions.map((r) => (
                          <button
                            key={r.emoji}
                            type="button"
                            onClick={() => void handleReactToMessage(msg, r.emoji)}
                            className={`inline-flex items-center gap-0.5 px-1.5 h-6 rounded-full border text-[13px] leading-none shadow-md cursor-pointer transition-transform active:scale-90 emoji-pop-in ${
                              r.mine
                                ? 'bg-[#0A332C] border-[#25D366]/70 text-emerald-100'
                                : 'bg-[#182329] border-white/15 text-ink hover:bg-[#22323A]'
                            }`}
                            title={r.mine ? 'إزالة تفاعلك' : 'التفاعل بنفس الرمز'}
                          >
                            <span data-no-translate="true">{r.emoji}</span>
                            {r.count > 1 && (
                              <span className="text-[10px] font-bold font-mono tabular-nums pl-0.5">
                                {r.count}
                              </span>
                            )}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Subtle desktop hover reaction button */}
                  {!msg.deletedForAll && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setDeleteSubmenuOpen(false);
                        setReactMoreOpen(false);
                        setMsgActionId(msg.id);
                      }}
                      className="hidden lg:flex w-7 h-7 rounded-full bg-[#182329]/90 border border-white/10 text-ink-muted hover:text-[#25D366] items-center justify-center opacity-0 group-hover/row:opacity-100 transition-opacity cursor-pointer shrink-0 mb-1"
                      aria-label="تفاعل مع الرسالة"
                      title="تفاعل مع الرسالة"
                    >
                      <Smile className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
        <div ref={endRef} />
      </div>

      {/* Unified Expandable Composer Options Sheet */}
      {attachOpen && (
        <div className="px-4 py-3.5 bg-surface border-t border-hairline space-y-3">
          <div className="grid grid-cols-5 gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex flex-col items-center gap-1.5 text-[11px] font-medium cursor-pointer"
            >
              <span className="w-11 h-11 rounded-2xl bg-sky-600/20 border border-sky-400/40 text-sky-300 flex items-center justify-center">
                <FileText className="w-5 h-5" />
              </span>
              <span>ملف</span>
            </button>

            <button
              type="button"
              onClick={() => photoInputRef.current?.click()}
              className="flex flex-col items-center gap-1.5 text-[11px] font-medium cursor-pointer"
            >
              <span className="w-11 h-11 rounded-2xl bg-violet-600/20 border border-violet-400/40 text-violet-300 flex items-center justify-center">
                <ImageIcon className="w-5 h-5" />
              </span>
              <span>صورة</span>
            </button>

            <button
              type="button"
              onClick={() => {
                updateTranslatePref({ autoTranslateOutgoing: !translatePref.autoTranslateOutgoing });
                setAttachOpen(false);
                onToast(
                  !translatePref.autoTranslateOutgoing
                    ? 'تم تفعيل الترجمة اليدوية للرسائل الصادرة'
                    : 'تم إيقاف الترجمة اليدوية'
                );
              }}
              className="flex flex-col items-center gap-1.5 text-[11px] font-medium cursor-pointer"
            >
              <span
                className={`w-11 h-11 rounded-2xl border flex items-center justify-center ${
                  translatePref.autoTranslateOutgoing
                    ? 'bg-emerald-500/25 border-accent-hover text-accent-hover'
                    : 'bg-emerald-600/15 border-emerald-400/35 text-emerald-300'
                }`}
              >
                <Languages className="w-5 h-5" />
              </span>
              <span className="truncate">ترجمة</span>
            </button>

            <button
              type="button"
              onClick={handleSendLocation}
              className="flex flex-col items-center gap-1.5 text-[11px] font-medium cursor-pointer"
            >
              <span className="w-11 h-11 rounded-2xl bg-amber-500/20 border border-amber-400/40 text-amber-300 flex items-center justify-center">
                <MapPin className="w-5 h-5" />
              </span>
              <span className="truncate">الموقع</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setAttachOpen(false);
                setContactPickerOpen(true);
              }}
              className="flex flex-col items-center gap-1.5 text-[11px] font-medium cursor-pointer"
            >
              <span className="w-11 h-11 rounded-2xl bg-teal-500/20 border border-teal-400/40 text-teal-300 flex items-center justify-center">
                <Users className="w-5 h-5" />
              </span>
              <span className="truncate">جهة اتصال</span>
            </button>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-hairline/70">
            <button
              type="button"
              onClick={() => videoInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface-subtle hover:bg-hairline text-[11px] font-medium cursor-pointer"
            >
              <Video className="w-3.5 h-3.5 text-rose-300" />
              <span>إرسال فيديو</span>
            </button>

            <div className="flex items-center gap-2">
              <span className="text-[11px] text-ink-muted">ترجمة إلى:</span>
              <select
                value={translatePref.targetLang}
                onChange={(e) => updateTranslatePref({ targetLang: e.target.value })}
                className="bg-surface-subtle border border-hairline rounded-lg px-2 py-1 text-[11px] text-ink"
              >
                {SUPPORTED_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.nativeLabel}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      )}

      {/* Categorized Telegram-style 3D Emoji Picker */}
      {emojiOpen && (
        <div className="bg-surface border-t border-hairline">
          <div className="flex items-center justify-between px-2 py-1.5 border-b border-hairline/60">
            <div className="flex items-center gap-1">
              {EMOJI_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setActiveEmojiCat(cat.id)}
                  className={`px-2.5 py-1 rounded-full text-xs font-medium flex items-center gap-1 cursor-pointer transition-colors ${
                    activeEmojiCat === cat.id
                      ? 'bg-accent-soft text-accent-hover'
                      : 'text-ink-muted hover:bg-surface-subtle'
                  }`}
                >
                  <span>{cat.icon}</span>
                  <span>{cat.label}</span>
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setEmojiOpen(false)}
              className="w-7 h-7 rounded-full hover:bg-surface-subtle flex items-center justify-center text-ink-muted cursor-pointer"
              aria-label="إغلاق لوحة الرموز"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="p-2.5 max-h-44 overflow-y-auto scrollbar-quiet grid grid-cols-8 gap-1.5">
            {currentCategory.items.map((em) => (
              <button
                key={em}
                type="button"
                onClick={() => appendEmojiToDraft(em)}
                title="إضافة إلى الرسالة"
                className="h-10 rounded-xl bg-surface-subtle/60 hover:bg-hairline active:scale-90 text-2xl flex items-center justify-center cursor-pointer emoji-3d transition-transform"
              >
                {em}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Active Reply Preview Bar Above Composer */}
      {replyToMsg && (
        <div className="px-3 pt-2 pb-1 bg-canvas border-t border-hairline/50 shrink-0">
          <div className="flex items-center gap-2 rounded-xl bg-[#1F2C34] border-r-[3px] border-[#25D366] px-3 py-2 shadow-sm">
            <div className="min-w-0 flex-1 text-right">
              <p className="text-[11px] font-bold text-[#25D366] truncate">
                رد على{' '}
                <span data-no-translate="true">
                  {replyToMsg.senderUid === currentUid ? 'نفسك' : replyToMsg.senderName || peer.displayName}
                </span>
              </p>
              <p
                dir="auto"
                data-no-translate="true"
                className="text-xs text-ink-muted truncate mt-0.5"
              >
                {getMessagePreviewText(replyToMsg)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setReplyToMsg(null)}
              className="w-7 h-7 rounded-full hover:bg-white/10 text-ink-muted hover:text-ink flex items-center justify-center shrink-0 cursor-pointer"
              aria-label="إلغاء الرد"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* WhatsApp Bottom Composer Bar */}
      <footer className="px-2.5 py-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] bg-canvas flex items-end gap-2 shrink-0 border-t border-hairline/40">
        <div className="flex-1 flex items-center gap-1 px-2 min-h-[46px] rounded-full bg-surface border border-hairline/70">
          <button
            type="button"
            onClick={() => {
              setAttachOpen(false);
              setEmojiOpen((v) => !v);
            }}
            className="w-9 h-9 rounded-full hover:bg-surface-subtle text-ink-muted hover:text-ink flex items-center justify-center cursor-pointer shrink-0"
            aria-label="رموز تعبيرية"
          >
            <Smile className="w-5 h-5" />
          </button>

          {recording ? (
            <div className="flex-1 flex items-center gap-2 text-xs font-mono text-red-400 px-2">
              <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
              <span>جاري تسجيل رسالة صوتية · {formatDuration(recordSec)}</span>
            </div>
          ) : (
            <input
              ref={composerInputRef}
              type="text"
              value={draft}
              onChange={(e) => handleDraftChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSendText();
                }
              }}
              placeholder={
                replyToMsg
                  ? 'اكتب ردك…'
                  : translatePref.autoTranslateOutgoing
                  ? 'اكتب لإرسال رسالة مترجمة…'
                  : 'رسالة'
              }
              dir="auto"
              translate="no"
              className="notranslate flex-1 bg-transparent text-sm text-ink placeholder:text-ink-muted focus:outline-none py-2 px-1"
            />
          )}

          <button
            type="button"
            onClick={() => {
              setEmojiOpen(false);
              setAttachOpen((v) => !v);
            }}
            className={`w-9 h-9 rounded-full flex items-center justify-center cursor-pointer shrink-0 transition-transform ${
              attachOpen
                ? 'bg-accent-soft text-accent-hover rotate-45'
                : 'hover:bg-surface-subtle text-ink-muted hover:text-ink'
            }`}
            aria-label="خيارات المرفقات والترجمة"
            title="خيارات المرفقات والترجمة"
          >
            <Plus className="w-5 h-5" />
          </button>

          {!draft.trim() && !recording && (
            <button
              type="button"
              onClick={() => cameraInputRef.current?.click()}
              className="w-9 h-9 rounded-full hover:bg-surface-subtle text-ink-muted hover:text-ink flex items-center justify-center cursor-pointer shrink-0"
              aria-label="التقاط صورة بالكاميرا"
            >
              <Camera className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Send OR Mic Button */}
        {draft.trim() ? (
          <button
            type="button"
            disabled={sending}
            onClick={() => void handleSendText()}
            className="w-12 h-12 rounded-full bg-accent-hover hover:bg-accent text-[#0B141A] flex items-center justify-center shadow-lg cursor-pointer shrink-0"
            aria-label="إرسال"
          >
            {sending ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void startVoiceRecord()}
            className={`w-12 h-12 rounded-full flex items-center justify-center shadow-lg cursor-pointer shrink-0 transition-colors ${
              recording
                ? 'bg-red-600 hover:bg-red-700 text-white'
                : 'bg-accent-hover hover:bg-accent text-[#0B141A]'
            }`}
            aria-label={recording ? 'إيقاف وإرسال الرسالة الصوتية' : 'تسجيل رسالة صوتية'}
          >
            {recording ? <Square className="w-4 h-4 fill-current" /> : <Mic className="w-5 h-5" />}
          </button>
        )}
      </footer>

      {/* Contact Picker Modal */}
      {contactPickerOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setContactPickerOpen(false)}
        >
          <div
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-surface border border-hairline p-4 space-y-3 max-h-[70vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">إرسال جهة اتصال</h3>
              <button
                type="button"
                onClick={() => setContactPickerOpen(false)}
                className="w-8 h-8 rounded-full hover:bg-surface-subtle flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {contacts.length === 0 ? (
              <p className="text-xs text-ink-muted py-6 text-center">لا توجد جهات اتصال محفوظة بعد.</p>
            ) : (
              <div className="overflow-y-auto scrollbar-quiet divide-y divide-hairline">
                {contacts.map((c) => (
                  <button
                    key={c.contactUid}
                    type="button"
                    onClick={() => handleSendContactCard(c)}
                    className="w-full py-2.5 px-2 flex items-center gap-3 hover:bg-surface-subtle rounded-xl text-right cursor-pointer"
                  >
                    <div className="w-10 h-10 rounded-full overflow-hidden bg-surface-subtle flex items-center justify-center shrink-0">
                      {resolveAvatarUrl(c.photoURL) ? (
                        <img src={resolveAvatarUrl(c.photoURL)} alt={c.displayName} className="w-full h-full object-cover" />
                      ) : (
                        <span className="text-sm font-bold">{c.displayName.slice(0, 1).toUpperCase()}</span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold truncate">{c.displayName}</p>
                      <p className="text-xs text-accent-hover font-mono text-right" dir="ltr">@{c.username}</p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <MediaLightboxModal
        open={lightbox.open}
        src={lightbox.src}
        kind={lightbox.kind}
        title={lightbox.title}
        fileName={lightbox.fileName}
        allowDownload={!blockScreenshots}
        onClose={() => setLightbox((prev) => ({ ...prev, open: false }))}
      />

      {/* Centered Message Context Menu (Long-Press / Right-Click) — Never Clips Off-Screen */}
      {msgActionId && (() => {
        const activeMsg = messages.find((m) => m.id === msgActionId);
        if (!activeMsg || activeMsg.deletedForAll) return null;
        const isSender = activeMsg.senderUid === currentUid;
        const showOnlyTrans = Boolean(activeMsg.autoTranslated && activeMsg.translation);
        const myReaction = activeMsg.reactions?.[currentUid] || '';
        return (
          <div
            className="fixed inset-0 z-[80] bg-black/55 backdrop-blur-[2px] flex flex-col items-center justify-center gap-3 p-5"
            onClick={() => {
              setMsgActionId(null);
              setDeleteSubmenuOpen(false);
              setReactMoreOpen(false);
            }}
          >
            {/* Floating Emoji Reaction Bar (Tap to react or remove your reaction) */}
            {!deleteSubmenuOpen && (
              <div
                dir="ltr"
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-[316px] flex flex-col items-center gap-2"
              >
                <div className="flex items-center justify-between gap-1 px-2.5 py-2 rounded-full bg-[#1F2C34] border border-white/10 shadow-2xl w-full">
                  {QUICK_REACTIONS.map((em) => {
                    const active = myReaction === em;
                    return (
                      <button
                        key={em}
                        type="button"
                        onClick={() => void handleReactToMessage(activeMsg, em)}
                        className={`w-10 h-10 rounded-full text-[22px] flex items-center justify-center transition-transform active:scale-90 cursor-pointer emoji-3d ${
                          active
                            ? 'bg-[#00A884]/30 ring-2 ring-[#25D366] scale-110'
                            : 'hover:bg-white/10'
                        }`}
                        aria-label={`تفاعل ${em}`}
                        title={active ? 'إزالة التفاعل' : 'تفاعل'}
                      >
                        <span data-no-translate="true">{em}</span>
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => setReactMoreOpen((v) => !v)}
                    className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                      reactMoreOpen
                        ? 'bg-[#25D366] text-[#0B141A]'
                        : 'bg-white/10 text-ink-muted hover:text-ink'
                    }`}
                    aria-label="المزيد من الرموز"
                    title="المزيد"
                  >
                    <Plus className={`w-5 h-5 transition-transform ${reactMoreOpen ? 'rotate-45' : ''}`} />
                  </button>
                </div>

                {reactMoreOpen && (
                  <div className="w-full rounded-2xl bg-[#1F2C34] border border-white/10 shadow-2xl p-2.5 grid grid-cols-6 gap-1.5">
                    {EXTENDED_REACTIONS.map((em) => {
                      const active = myReaction === em;
                      return (
                        <button
                          key={em}
                          type="button"
                          onClick={() => void handleReactToMessage(activeMsg, em)}
                          className={`h-10 rounded-xl text-[21px] flex items-center justify-center transition-transform active:scale-90 cursor-pointer ${
                            active
                              ? 'bg-[#00A884]/30 ring-1 ring-[#25D366]'
                              : 'hover:bg-white/10'
                          }`}
                          aria-label={`تفاعل ${em}`}
                        >
                          <span data-no-translate="true">{em}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            <div
              dir="rtl"
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[280px] rounded-2xl bg-[#1F2C34] border border-white/10 shadow-2xl overflow-hidden text-sm"
            >
              {activeMsg.text && (
                <div className="px-4 py-2.5 bg-[#111B21]/70 border-b border-white/5 text-xs text-ink-muted truncate">
                  {isEmojiOnlyText(activeMsg.text) ? activeMsg.text : activeMsg.text}
                </div>
              )}

              {!deleteSubmenuOpen ? (
                <div className="py-1.5">
                  <button
                    type="button"
                    onClick={() => startReplyTo(activeMsg)}
                    className="w-full px-4 py-3 text-right hover:bg-white/5 flex items-center gap-3 cursor-pointer text-ink font-semibold"
                  >
                    <Reply className="w-4 h-4 text-[#25D366]" />
                    <span>رد</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openForwardModal(activeMsg)}
                    className="w-full px-4 py-3 text-right hover:bg-white/5 flex items-center gap-3 cursor-pointer text-ink"
                  >
                    <Forward className="w-4 h-4 text-sky-400" />
                    <span>إعادة توجيه</span>
                  </button>
                  {activeMsg.text && !isEmojiOnlyText(activeMsg.text) && (
                    <button
                      type="button"
                      onClick={() => void handleTranslateBubble(activeMsg)}
                      className="w-full px-4 py-3 text-right hover:bg-white/5 flex items-center gap-3 cursor-pointer text-ink"
                    >
                      <Languages className="w-4 h-4 text-[#25D366]" />
                      <span>ترجمة</span>
                    </button>
                  )}
                  {activeMsg.text && (
                    <button
                      type="button"
                      onClick={async () => {
                        setMsgActionId(null);
                        const ok = await copyTextToClipboard(
                          showOnlyTrans ? activeMsg.translation : activeMsg.text
                        );
                        if (ok) onToast('تم نسخ النص');
                      }}
                      className="w-full px-4 py-3 text-right hover:bg-white/5 flex items-center gap-3 cursor-pointer text-ink"
                    >
                      <Copy className="w-4 h-4 text-ink-muted" />
                      <span>نسخ</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setDeleteSubmenuOpen(true)}
                    className="w-full px-4 py-3 text-right hover:bg-red-950/30 flex items-center gap-3 cursor-pointer text-red-400"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>حذف</span>
                  </button>
                </div>
              ) : (
                <div className="py-1.5">
                  <p className="px-4 py-2 text-xs text-ink-muted border-b border-white/5">
                    اختر طريقة الحذف
                  </p>
                  <button
                    type="button"
                    onClick={() => handleDeleteForMe(activeMsg.id)}
                    className="w-full px-4 py-3 text-right hover:bg-red-950/30 flex items-center gap-3 cursor-pointer text-red-400"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>الحذف لديّ</span>
                  </button>
                  {isSender && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteForEveryone(activeMsg.id)}
                      className="w-full px-4 py-3 text-right hover:bg-red-950/30 flex items-center gap-3 cursor-pointer text-red-400 font-semibold"
                    >
                      <Trash2 className="w-4 h-4" />
                      <span>الحذف لدى الجميع</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setDeleteSubmenuOpen(false)}
                    className="w-full px-4 py-2.5 text-center text-xs text-ink-muted hover:bg-white/5 cursor-pointer border-t border-white/5"
                  >
                    رجوع
                  </button>
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* WhatsApp-Style Block + Optional Report Confirmation Dialog */}
      {blockDialogOpen && (
        <div
          className="fixed inset-0 z-[85] bg-black/65 backdrop-blur-sm flex items-center justify-center p-5"
          onClick={() => !blockingUser && setBlockDialogOpen(false)}
        >
          <div
            dir="rtl"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[320px] rounded-3xl bg-[#1F2C34] border border-white/10 shadow-2xl p-6 text-right space-y-4"
          >
            <h3 className="text-lg font-bold text-[#E9EDEF]">
              حظر <span dir="auto">{peer.displayName}</span>؟
            </h3>
            <p className="text-xs text-[#8696A0] leading-relaxed">
              لن يتمكن هذا المستخدم من الاتصال بك أو مراسلتك. ولن يتم إشعاره بالحظر.
            </p>

            <label className="flex items-start gap-2.5 pt-1 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={reportChecked}
                onChange={(e) => setReportChecked(e.target.checked)}
                className="w-4 h-4 mt-0.5 accent-[#25D366] rounded cursor-pointer shrink-0"
              />
              <span className="text-xs text-[#E9EDEF] leading-relaxed">
                الإبلاغ عن هذا المستخدم إلى HUMMi
              </span>
            </label>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={blockingUser}
                onClick={() => setBlockDialogOpen(false)}
                className="px-4 py-2 rounded-full text-sm font-semibold text-[#25D366] hover:bg-white/5 cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={blockingUser}
                onClick={() => void handleConfirmBlock()}
                className="px-5 py-2 rounded-full text-sm font-bold text-[#0B141A] bg-[#25D366] hover:bg-[#00A884] disabled:opacity-60 inline-flex items-center gap-1.5 cursor-pointer"
              >
                {blockingUser && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>حظر</span>
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Forward Message Modal (Triggered by Swipe-Right or Context Menu) */}
      {forwardMsg && (
        <div
          className="fixed inset-0 z-[88] bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => !forwarding && setForwardMsg(null)}
        >
          <div
            dir="rtl"
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-[#182329] border border-white/10 shadow-2xl overflow-hidden max-h-[78vh] flex flex-col"
          >
            <div className="flex items-center justify-between px-4 py-3.5 bg-[#0F1C24] border-b border-white/5 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <Forward className="w-4 h-4 text-[#25D366] shrink-0" />
                <h3 className="text-sm font-bold text-ink truncate">إعادة توجيه إلى…</h3>
              </div>
              <button
                type="button"
                disabled={forwarding}
                onClick={() => setForwardMsg(null)}
                className="w-8 h-8 rounded-full hover:bg-white/10 text-ink-muted flex items-center justify-center cursor-pointer"
                aria-label="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-4 py-2 bg-[#111B21]/70 border-b border-white/5 text-xs text-ink-muted truncate">
              <span data-no-translate="true">{getMessagePreviewText(forwardMsg)}</span>
            </div>

            <div className="px-4 py-2.5 border-b border-white/5">
              <div className="relative">
                <Search className="w-4 h-4 text-ink-muted absolute top-1/2 -translate-y-1/2 right-3 pointer-events-none" />
                <input
                  type="text"
                  value={forwardQuery}
                  onChange={(e) => setForwardQuery(e.target.value)}
                  placeholder="ابحث عن الأصدقاء أو المحادثات…"
                  className="w-full h-9 pr-9 pl-3 rounded-xl bg-[#1F2C34] border border-white/10 text-xs text-ink focus:outline-none focus:ring-1 focus:ring-[#25D366]"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto scrollbar-quiet divide-y divide-white/5 px-2 py-1">
              {forwardTargets.length === 0 ? (
                <p className="text-xs text-ink-muted py-10 text-center">
                  لا توجد محادثات أو أصدقاء مطابقون.
                </p>
              ) : (
                forwardTargets.map((target) => {
                  const selected = selectedForwardUids.includes(target.uid);
                  const av = resolveAvatarUrl(target.photoURL);
                  return (
                    <button
                      key={target.uid}
                      type="button"
                      onClick={() => toggleForwardTarget(target.uid)}
                      className={`w-full px-3 py-2.5 rounded-xl flex items-center gap-3 text-right transition-colors cursor-pointer ${
                        selected ? 'bg-[#00A884]/15' : 'hover:bg-white/5'
                      }`}
                    >
                      <div className="w-10 h-10 rounded-full overflow-hidden bg-[#223039] flex items-center justify-center shrink-0">
                        {av ? (
                          <img
                            src={av}
                            alt={target.displayName}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span className="text-sm font-bold text-[#25D366]">
                            {target.displayName.slice(0, 1).toUpperCase()}
                          </span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p dir="auto" data-no-translate="true" className="text-sm font-semibold text-ink truncate">
                          {target.displayName}
                        </p>
                        {target.username && (
                          <p dir="ltr" data-no-translate="true" className="text-[11px] text-ink-muted font-mono text-right truncate">
                            @{target.username}
                          </p>
                        )}
                      </div>
                      <span
                        className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                          selected
                            ? 'bg-[#25D366] border-[#25D366] text-[#0B141A]'
                            : 'border-white/25 bg-transparent'
                        }`}
                      >
                        {selected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                      </span>
                    </button>
                  );
                })
              )}
            </div>

            <div className="px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] bg-[#0F1C24] border-t border-white/5 flex items-center justify-between gap-3 shrink-0">
              <span className="text-xs text-ink-muted">
                {selectedForwardUids.length > 0
                  ? `تم اختيار ${selectedForwardUids.length}`
                  : 'اختر شخصاً واحداً أو أكثر'}
              </span>
              <button
                type="button"
                disabled={selectedForwardUids.length === 0 || forwarding}
                onClick={() => void handleConfirmForward()}
                className="px-5 h-10 rounded-full bg-[#25D366] hover:bg-[#00A884] disabled:opacity-40 text-[#0B141A] text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
              >
                {forwarding ? <Loader2 className="w-4 h-4 animate-spin" /> : <Forward className="w-4 h-4" />}
                <span>إرسال</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
