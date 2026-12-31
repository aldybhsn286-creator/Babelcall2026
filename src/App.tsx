import { CSSProperties, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  Bell,
  Camera,
  Check,
  CheckCheck,
  Copy,
  Disc,
  Download,
  Gamepad2,
  Headphones,
  Languages,
  Layers,
  Link2,
  Loader2,
  MessageSquarePlus,
  MessageSquareText,
  MoreVertical,
  Phone,
  PhoneCall,
  PhoneMissed,
  Search,
  Server,
  Settings,
  Share2,
  Shield,
  Smartphone,
  User,
  UserCheck,
  Users,
  Video,
  X,
} from 'lucide-react';
import {
  CallDirection,
  CallHistoryRecord,
  CallLogGroup,
  CallMode,
  CallOutcome,
  CallSummary,
  getLanguage,
  NetworkSettings,
  SUPPORTED_LANGUAGES,
  UserProfile,
} from './shared/types';
import {
  formatArabicCallTime,
  formatCallDate,
  formatDuration,
  generateRoomCode,
  getInviteUrl,
  isCallRecordMissed,
  loadCallHistory,
  loadCallsLastSeenAt,
  loadProfile,
  saveCallHistory,
  saveCallsLastSeenAt,
  saveProfile,
} from './utils/storage';
import { loadNetworkSettings, saveNetworkSettings } from './utils/networkConfig';
import { CallSessionEndedPayload, useCallSession } from './hooks/useCallSession';
import { ActiveCallView } from './components/ActiveCallView';
import { AppMenuDrawer } from './components/AppMenuDrawer';
import { ArchitectureBlueprint } from './components/ArchitectureBlueprint';
import { ContactsView } from './components/ContactsView';
import { DirectChatView } from './components/DirectChatView';
import { HistoryDetailModal } from './components/HistoryDetailModal';
import { IncomingCallBanner } from './components/IncomingCallBanner';
import { MyProfileView } from './components/MyProfileView';
import { NetworkSettingsDrawer } from './components/NetworkSettingsDrawer';
import { NewCallSheet } from './components/NewCallSheet';
import { PeerProfileView } from './components/PeerProfileView';
import { ProfileModal } from './components/ProfileModal';
import { ShareAppModal } from './components/ShareAppModal';
import { WhatsAppSettingsView } from './components/WhatsAppSettingsView';
import { AdminDashboardView } from './components/AdminDashboardView';
import { BirdSplashScreen } from './components/BirdSplashScreen';
import { GamesHubView } from './components/games/GamesHubView';
import { StoryCameraModal } from './components/StoryCameraModal';
import { StoryViewerModal } from './components/StoryViewerModal';
import {
  StoryRecord,
  loadStories,
  addStory,
  deleteStory,
  hasUnseenStory,
} from './utils/storyStorage';
import { useAuth } from './contexts/AuthContext';
import {
  CallInviteRecord,
  derivePairRoomId,
  getProfileShareUrl,
  lookupByUsername,
  normalizeUsername,
  saveCallLogToCloud,
  SavedContactRecord,
  sendDirectCallInvite,
  updateCallInviteStatus,
  UsernameHandleRecord,
} from './lib/userService';
import {
  deriveDirectChatId,
  emitLocalChatUpdate,
  sendDirectMessage,
} from './lib/chatService';
import {
  GameRoomState,
  getGameInviteUrl,
  getGameLabelAr,
  normalizeGameRoomCode,
} from './lib/gameRoomService';
import {
  loadLocalDirectMessages,
  saveLocalDirectMessages,
} from './utils/chatStorage';
import { PeerProfileInfo } from './shared/types';
import { resolveAvatarUrl } from './utils/avatarPresets';
import { copyTextToClipboard } from './utils/share';
import { isUserOnline } from './utils/presence';
import {
  playBirdChirp,
  requestNotificationPermission,
} from './utils/notifications';
import { getLocaleStrings } from './utils/locale';
import { useAppLanguage } from './contexts/AppLanguageContext';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from './lib/firebase';

const SHOW_EXTRA_UPDATES_SECTIONS = false;

const CALLER_AVATAR = '/src/assets/images/avatar_caller_portrait_1798462570092.jpg';

type MainTab =
  | 'chats'
  | 'updates'
  | 'people'
  | 'calls'
  | 'games'
  | 'settings'
  | 'blueprint'
  | 'myprofile'
  | 'directChat'
  | 'peerProfile';
type FilterChip = 'all' | 'unread' | 'favorites' | 'friends' | 'missed' | 'completed' | 'video' | 'audio' | 'solo';

export default function App() {
  const {
    user,
    account,
    phone,
    contacts,
    directChats,
    incomingInvite,
    incomingFriendRequests,
    outgoingFriendRequests,
    signInWithGoogle,
    signOutUser,
    saveAccountUpdates,
    sendFriendRequest,
    acceptFriendRequest,
    declineFriendRequest,
    removeFriend,
    dismissIncomingInvite,
    authError,
    clearAuthError,
  } = useAuth();
  const { appLanguage } = useAppLanguage();

  const [profile, setProfile] = useState<UserProfile>(() => loadProfile());
  const [networkSettings, setNetworkSettings] = useState<NetworkSettings>(() =>
    loadNetworkSettings()
  );
  const [history, setHistory] = useState<CallHistoryRecord[]>(() => loadCallHistory());
  const [activeTab, setActiveTab] = useState<MainTab>('chats');
  const [activeChip, setActiveChip] = useState<FilterChip>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [joinMode, setJoinMode] = useState<CallMode>('video');
  const [selectedRecord, setSelectedRecord] = useState<CallHistoryRecord | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [networkOpen, setNetworkOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [appMenuOpen, setAppMenuOpen] = useState(false);
  const [overflowOpen, setOverflowOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [newCallSheetOpen, setNewCallSheetOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [avatarImgFailed, setAvatarImgFailed] = useState(false);
  const [invitePrompt, setInvitePrompt] = useState<{ roomId: string; mode: CallMode } | null>(null);
  const [profileLinkUser, setProfileLinkUser] = useState<UsernameHandleRecord | null>(null);
  const [quickSearching, setQuickSearching] = useState(false);
  const [quickSearchError, setQuickSearchError] = useState<string | null>(null);
  const [copiedHandle, setCopiedHandle] = useState(false);
  const [activePeer, setActivePeer] = useState<PeerProfileInfo | null>(null);
  const [activeChatId, setActiveChatId] = useState<string>('');
  const [stories, setStories] = useState<StoryRecord[]>(() => loadStories());
  const [storyCameraOpen, setStoryCameraOpen] = useState(false);
  const [storyViewerOpen, setStoryViewerOpen] = useState(false);
  const [activeStoryOwnerUid, setActiveStoryOwnerUid] = useState<string>('');
  const [callsLastSeenAt, setCallsLastSeenAt] = useState<number>(() => loadCallsLastSeenAt());
  const [selectedGroup, setSelectedGroup] = useState<CallLogGroup | null>(null);
  const activeCallPeerRef = useRef<PeerProfileInfo | null>(null);
  const activeCallChatIdRef = useRef<string>('');
  const activeCallDirectionRef = useRef<CallDirection>('outgoing');
  const outgoingInviteUnsubRef = useRef<(() => void) | null>(null);
  const activeOutgoingInviteIdRef = useRef<string | null>(null);
  const [showSplash, setShowSplash] = useState(true);
  const [adminOpen, setAdminOpen] = useState(false);
  const [fabBirdsBurstId, setFabBirdsBurstId] = useState<number | null>(null);
  const [typingTick, setTypingTick] = useState<number>(() => Date.now());
  const [pendingGameRoomCode, setPendingGameRoomCode] = useState<string | null>(null);

  const handleJoinGameRoom = useCallback((roomCode: string) => {
    const clean = normalizeGameRoomCode(roomCode);
    if (!clean) return;
    setPendingGameRoomCode(clean);
    setActiveTab('games');
    setOverflowOpen(false);
    const nextUrl = `/?game=${encodeURIComponent(clean)}`;
    if (window.location.search !== `?game=${encodeURIComponent(clean)}`) {
      window.history.pushState({}, '', nextUrl);
    }
  }, []);

  const navigateToTab = useCallback((tab: MainTab) => {
    setActiveTab(tab);
    setOverflowOpen(false);
    if (tab === 'calls') {
      const now = Date.now();
      setCallsLastSeenAt(now);
      saveCallsLastSeenAt(now);
      setActiveChip('all');
    } else if (tab === 'chats') {
      setActiveChip('all');
    }
    const targetPath =
      tab === 'people'
        ? '/people'
        : tab === 'games'
        ? '/games'
        : tab === 'blueprint'
        ? '/plan'
        : tab === 'settings'
        ? '/settings'
        : tab === 'myprofile'
        ? '/profile'
        : '/';
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
  }, []);

  const openDirectChat = useCallback(
    (
      target:
        | PeerProfileInfo
        | UsernameHandleRecord
        | SavedContactRecord
        | {
            uid?: string;
            contactUid?: string;
            username: string;
            displayName: string;
            photoURL?: string;
            language?: string;
            personalRoomId?: string;
            bio?: string;
          }
    ) => {
      const currentUid = account?.uid || 'guest_local';
      const targetUid =
        'uid' in target && target.uid
          ? target.uid
          : 'contactUid' in target && target.contactUid
          ? target.contactUid
          : '';
      const cId = deriveDirectChatId(currentUid, targetUid);
      const peerInfo: PeerProfileInfo = {
        uid: targetUid,
        username: target.username,
        displayName: target.displayName,
        photoURL: target.photoURL || '',
        language: target.language || 'ar',
        personalRoomId: target.personalRoomId || '',
        bio: 'bio' in target && target.bio ? target.bio : '',
      };
      setActivePeer(peerInfo);
      setActiveChatId(cId);
      setActiveTab('directChat');
      setOverflowOpen(false);
      if (window.location.pathname !== `/u/${encodeURIComponent(target.username)}`) {
        window.history.pushState({}, '', `/u/${encodeURIComponent(target.username)}`);
      }
    },
    [account]
  );

  const openPeerProfile = useCallback(
    (
      target:
        | PeerProfileInfo
        | UsernameHandleRecord
        | SavedContactRecord
        | {
            uid?: string;
            contactUid?: string;
            username: string;
            displayName: string;
            photoURL?: string;
            language?: string;
            personalRoomId?: string;
            bio?: string;
          }
    ) => {
      const currentUid = account?.uid || 'guest_local';
      const targetUid =
        'uid' in target && target.uid
          ? target.uid
          : 'contactUid' in target && target.contactUid
          ? target.contactUid
          : '';
      const cId = deriveDirectChatId(currentUid, targetUid);
      const peerInfo: PeerProfileInfo = {
        uid: targetUid,
        username: target.username,
        displayName: target.displayName,
        photoURL: target.photoURL || '',
        language: target.language || 'ar',
        personalRoomId: target.personalRoomId || '',
        bio: 'bio' in target && target.bio ? target.bio : '',
      };
      setActivePeer(peerInfo);
      setActiveChatId(cId);
      setActiveTab('peerProfile');
      setOverflowOpen(false);
    },
    [account]
  );

  // Sync local defaults from signed-in account profile
  useEffect(() => {
    if (!account) return;
    const synced: UserProfile = {
      name: account.displayName,
      language: account.language,
      targetLanguage: account.targetLanguage,
      voice: account.voice,
      duckMode: account.duckMode,
    };
    setProfile(synced);
    saveProfile(synced);
  }, [account]);

  // Global document lang/dir is managed by AppLanguageProvider (Settings → App Language)

  // Reset broken-image flag whenever user changes avatar (gallery photo or cartoon preset)
  useEffect(() => {
    setAvatarImgFailed(false);
  }, [account?.photoURL]);

  // Periodically refresh typing indicator expiration while any friend has a recent typingAt
  useEffect(() => {
    const hasRecentTyping = directChats.some(
      (c) => c.typingUid && c.typingAt && Date.now() - c.typingAt < 8000
    );
    if (!hasRecentTyping) return;
    const timer = window.setInterval(() => {
      setTypingTick(Date.now());
    }, 2500);
    return () => window.clearInterval(timer);
  }, [directChats]);

  // Clean up outgoing invite listener on unmount
  useEffect(() => {
    return () => {
      outgoingInviteUnsubRef.current?.();
      outgoingInviteUnsubRef.current = null;
    };
  }, []);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 2800);
  }, []);

  const handleInviteFriendToGame = useCallback(
    async (contact: SavedContactRecord, room: GameRoomState) => {
      if (!account) {
        showToast('سجّل الدخول أولاً لإرسال دعوة لعبة.');
        return;
      }
      const chatId = deriveDirectChatId(account.uid, contact.contactUid);
      const url = getGameInviteUrl(room.roomId);
      const gameLabel = getGameLabelAr(room.gameType);
      await sendDirectMessage({
        chatId,
        senderUid: account.uid,
        senderName: account.displayName || profile.name,
        peerUid: contact.contactUid,
        peerUsername: contact.username,
        peerDisplayName: contact.displayName,
        peerPhotoURL: contact.photoURL || '',
        kind: 'text',
        text: `🎮 هيا نلعب ${gameLabel} معاً على HUMMi!\nكود الغرفة: ${room.roomId}\n${url}`,
        translation: '',
        autoTranslated: false,
        canSyncCloud: true,
        peerIsOnline: false,
      });
    },
    [account, profile.name, showToast]
  );

  const handleCallEnded = useCallback(
    (payload: CallSessionEndedPayload) => {
      outgoingInviteUnsubRef.current?.();
      outgoingInviteUnsubRef.current = null;
      const callPeer = activeCallPeerRef.current;
      const callChatId = activeCallChatIdRef.current;
      activeCallPeerRef.current = null;
      activeCallChatIdRef.current = '';

      // Skip any post-call/waiting screen: return straight to the peer's 1:1 chat (or home chats)
      if (callPeer && callPeer.uid) {
        if (payload.durationSec >= 2 && callChatId) {
          const existingLocal = loadLocalDirectMessages(callChatId);
          const now = Date.now();
          const endMsgId = `msg_callend_${now.toString(36)}`;
          saveLocalDirectMessages(callChatId, [
            ...existingLocal,
            {
              id: endMsgId,
              chatId: callChatId,
              senderUid: account?.uid || 'guest_local',
              senderName: account?.displayName || profile.name,
              kind: 'text',
              text: `📞 انتهت المكالمة (${formatDuration(payload.durationSec)})`,
              translation: '',
              mediaName: '',
              mediaMime: '',
              mediaSize: 0,
              mediaDataUrl: '',
              status: 'read',
              timestamp: now,
            },
          ]);
          emitLocalChatUpdate(callChatId);
        }
        openDirectChat(callPeer);
      } else {
        navigateToTab('chats');
      }

      if (
        payload.durationSec < 2 &&
        payload.transcripts.length === 0 &&
        payload.messages.length === 0
      ) {
        return;
      }
      const outcome: CallOutcome =
        payload.durationSec >= 2 || payload.transcripts.length > 0 || payload.messages.length > 0
          ? 'completed'
          : 'missed';
      const direction = activeCallDirectionRef.current;
      const record: CallHistoryRecord = {
        id: `call_${Date.now().toString(36)}`,
        roomId: payload.roomId,
        mode: payload.mode,
        peerUid: callPeer?.uid,
        peerUsername: callPeer?.username,
        peerPhotoURL: callPeer?.photoURL,
        peerName: callPeer?.displayName || payload.peerName,
        direction: direction === 'solo' ? 'solo' : direction,
        outcome,
        sourceLang: payload.sourceLang,
        targetLang: payload.targetLang,
        durationSec: payload.durationSec,
        startedAt: payload.startedAt,
        transcripts: payload.transcripts,
        messages: payload.messages,
      };
      setHistory((prev) => {
        const next = [record, ...prev].slice(0, 40);
        saveCallHistory(next);
        return next;
      });
      if (account) {
        saveCallLogToCloud(account.uid, {
          id: record.id,
          roomId: record.roomId,
          mode: record.mode,
          peerName: record.peerName,
          sourceLang: record.sourceLang,
          targetLang: record.targetLang,
          durationSec: record.durationSec,
          transcriptCount: record.transcripts.length,
          summaryTitle: '',
          startedAt: record.startedAt,
        }).catch(() => {});
      }
    },
    [account, navigateToTab, openDirectChat, profile.name]
  );

  const session = useCallSession(handleCallEnded);

  useEffect(() => {
    const handleMissedCallEvt = (e: Event) => {
      const custom = e as CustomEvent<{ invite: CallInviteRecord; timestamp: number }>;
      if (!custom.detail) return;
      const { invite, timestamp } = custom.detail;
      const record: CallHistoryRecord = {
        id: `missed_${invite.id}_${timestamp}`,
        roomId: invite.roomId,
        mode: invite.mode,
        peerUid: invite.callerUid,
        peerUsername: invite.callerUsername,
        peerName: invite.callerName,
        direction: 'incoming',
        outcome: 'missed',
        sourceLang: invite.callerLang || 'ar',
        targetLang: profile.targetLanguage,
        durationSec: 0,
        startedAt: timestamp,
        transcripts: [],
        messages: [],
      };
      setHistory((prev) => {
        if (prev.some((p) => p.id === record.id)) return prev;
        const next = [record, ...prev].slice(0, 50);
        saveCallHistory(next);
        return next;
      });
    };
    window.addEventListener('babelcall:missed-call', handleMissedCallEvt as EventListener);
    return () => {
      window.removeEventListener('babelcall:missed-call', handleMissedCallEvt as EventListener);
    };
  }, [profile.targetLanguage]);

  // Client-side SPA routing for deep links (/people, /plan, /u/handle, /room/code, /profile, /settings)
  const syncFromLocation = useCallback(() => {
    const pathname = window.location.pathname.replace(/\/+$/, '') || '/';
    const params = new URLSearchParams(window.location.search);
    const modeParam: CallMode = params.get('mode') === 'audio' ? 'audio' : 'video';

    const pathUserMatch = pathname.match(/^\/u\/([^/]+)$/i);
    const handleParam = pathUserMatch?.[1] || params.get('u');

    const pathRoomMatch = pathname.match(/^\/room\/([^/]+)$/i);
    const roomParam = pathRoomMatch?.[1] || params.get('room');

    const pathGameMatch = pathname.match(/^\/game\/([^/]+)$/i);
    const gameParam = pathGameMatch?.[1] || params.get('game');

    if (gameParam) {
      const cleanGameCode = normalizeGameRoomCode(decodeURIComponent(gameParam));
      if (cleanGameCode) {
        setPendingGameRoomCode(cleanGameCode);
      }
      setActiveTab('games');
    } else if (pathname === '/games') {
      setActiveTab('games');
    } else if (pathname === '/people' || pathname === '/friends') {
      setActiveTab('people');
    } else if (pathname === '/plan' || pathname === '/blueprint') {
      setActiveTab('blueprint');
    } else if (pathname === '/settings') {
      setActiveTab('settings');
    } else if (pathname === '/profile' || pathname === '/myprofile') {
      setActiveTab('myprofile');
    } else if (!pathname.startsWith('/u/')) {
      setActiveTab('chats');
    }

    if (roomParam) {
      const clean = decodeURIComponent(roomParam)
        .toUpperCase()
        .replace(/[^A-Z0-9-]/g, '')
        .slice(0, 16);
      if (clean) {
        setJoinCode(clean);
        setJoinMode(modeParam);
        setInvitePrompt({ roomId: clean, mode: modeParam });
      }
    }

    if (handleParam) {
      lookupByUsername(decodeURIComponent(handleParam))
        .then((found) => {
          if (found) {
            setProfileLinkUser(found);
            if (pathname.startsWith('/u/')) {
              openDirectChat(found);
            }
          } else {
            setQuickSearchError(
              `لا يوجد مستخدم بالمعرّف "${normalizeUsername(
                decodeURIComponent(handleParam)
              )}".`
            );
          }
        })
        .catch(() => {});
    }
  }, [openDirectChat]);

  useEffect(() => {
    syncFromLocation();
    window.addEventListener('popstate', syncFromLocation);
    return () => window.removeEventListener('popstate', syncFromLocation);
  }, [syncFromLocation]);

  // Capacitor Android hardware back button handling
  useEffect(() => {
    const capApp = (window as unknown as {
      Capacitor?: {
        Plugins?: {
          App?: {
            addListener?: (
              event: string,
              cb: () => void
            ) => Promise<{ remove: () => void }> | { remove: () => void };
          };
        };
      };
    }).Capacitor?.Plugins?.App;
    if (!capApp?.addListener) return;

    let handle: { remove: () => void } | null = null;
    const register = async () => {
      try {
        handle = await capApp.addListener!('backButton', () => {
          if (storyCameraOpen) {
            setStoryCameraOpen(false);
          } else if (storyViewerOpen) {
            setStoryViewerOpen(false);
          } else if (selectedRecord) {
            setSelectedRecord(null);
          } else if (newCallSheetOpen) {
            setNewCallSheetOpen(false);
          } else if (profileOpen) {
            setProfileOpen(false);
          } else if (networkOpen) {
            setNetworkOpen(false);
          } else if (appMenuOpen) {
            setAppMenuOpen(false);
          } else if (shareOpen) {
            setShareOpen(false);
          } else if (bellOpen) {
            setBellOpen(false);
          } else if (overflowOpen) {
            setOverflowOpen(false);
          } else if (activeTab === 'peerProfile') {
            setActiveTab('directChat');
          } else if (
            activeTab === 'directChat' ||
            activeTab === 'myprofile' ||
            activeTab === 'settings' ||
            activeTab === 'blueprint' ||
            activeTab === 'people' ||
            activeTab === 'updates' ||
            activeTab === 'calls'
          ) {
            navigateToTab('chats');
          }
        });
      } catch {
        // Ignore if plugin unavailable
      }
    };
    void register();
    return () => {
      handle?.remove?.();
    };
  }, [
    activeTab,
    appMenuOpen,
    bellOpen,
    navigateToTab,
    networkOpen,
    newCallSheetOpen,
    overflowOpen,
    profileOpen,
    selectedRecord,
    shareOpen,
    storyCameraOpen,
    storyViewerOpen,
  ]);

  useEffect(() => {
    const raw = searchQuery.trim();
    if (!raw || raw.includes('-')) return;
    const cleaned = normalizeUsername(raw);
    if (cleaned.length < 3) return;

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const found = await lookupByUsername(cleaned);
        if (cancelled) return;
        if (found) {
          setProfileLinkUser(found);
          setQuickSearchError(null);
        } else if (raw.startsWith('@')) {
          setProfileLinkUser(null);
        }
      } catch {
        // Ignore transient background search errors while typing
      }
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [searchQuery]);

  const handleQuickSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = searchQuery.trim();
    setQuickSearchError(null);
    if (!raw) return;

    // Detect room code format like K7M-9P2 or STD-X7J
    const roomCandidate = raw.toUpperCase().replace(/[^A-Z0-9-]/g, '');
    if (raw.includes('-') && roomCandidate.length >= 4 && roomCandidate.length <= 16) {
      handleJoinRoom(undefined, roomCandidate, joinMode);
      return;
    }

    const cleaned = normalizeUsername(raw);
    if (cleaned.length < 3) {
      setQuickSearchError('أدخل 3 أحرف أو أرقام على الأقل للبحث بالمعرّف.');
      return;
    }
    setQuickSearching(true);
    try {
      const found = await lookupByUsername(cleaned);
      if (!found) {
        setProfileLinkUser(null);
        setQuickSearchError(`لا يوجد مستخدم بالمعرّف "${cleaned}".`);
      } else {
        setProfileLinkUser(found);
      }
    } catch (err) {
      setQuickSearchError(err instanceof Error ? err.message : 'فشل البحث.');
    } finally {
      setQuickSearching(false);
    }
  };

  const updateProfile = useCallback((next: UserProfile) => {
    setProfile(next);
    saveProfile(next);
  }, []);

  const handleSwapLanguages = () => {
    updateProfile({
      ...profile,
      language: profile.targetLanguage,
      targetLanguage: profile.language,
    });
  };

  const updateNetworkSettings = useCallback(
    (next: NetworkSettings) => {
      setNetworkSettings(next);
      saveNetworkSettings(next);
      showToast('تم حفظ إعدادات الشبكة و TURN.');
    },
    [showToast]
  );

  const handleStartNewCall = (mode: CallMode) => {
    void requestNotificationPermission();
    activeCallPeerRef.current = null;
    activeCallChatIdRef.current = '';
    activeCallDirectionRef.current = 'outgoing';
    const roomId = generateRoomCode();
    setInvitePrompt(null);
    window.history.pushState({}, '', `/room/${encodeURIComponent(roomId)}?mode=${mode}`);
    session.startCall({
      roomId,
      mode,
      name: profile.name,
      uid: account?.uid,
      sourceLang: profile.language,
      targetLang: profile.targetLanguage,
      voice: profile.voice,
      duckMode: profile.duckMode,
      networkSettings,
    });
  };

  const handleStartSoloBooth = () => {
    activeCallPeerRef.current = null;
    activeCallChatIdRef.current = '';
    activeCallDirectionRef.current = 'solo';
    setInvitePrompt(null);
    session.startCall({
      roomId: 'BOOTH',
      mode: 'solo',
      name: profile.name,
      uid: account?.uid,
      sourceLang: profile.language,
      targetLang: profile.targetLanguage,
      voice: profile.voice,
      duckMode: profile.duckMode,
      networkSettings,
    });
  };

  const handleJoinRoom = (
    e?: React.FormEvent,
    explicitRoom?: string,
    explicitMode?: CallMode
  ) => {
    e?.preventDefault();
    const raw = (explicitRoom ?? joinCode)
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9-]/g, '');
    if (!raw) {
      showToast('أدخل كود الغرفة للانضمام.');
      return;
    }
    activeCallPeerRef.current = null;
    activeCallChatIdRef.current = '';
    activeCallDirectionRef.current = 'outgoing';
    const mode = explicitMode ?? joinMode;
    setInvitePrompt(null);
    window.history.pushState({}, '', `/room/${encodeURIComponent(raw)}?mode=${mode}`);
    session.startCall({
      roomId: raw,
      mode,
      name: profile.name,
      uid: account?.uid,
      sourceLang: profile.language,
      targetLang: profile.targetLanguage,
      voice: profile.voice,
      duckMode: profile.duckMode,
      networkSettings,
    });
  };

  const handleCallUser = async (
    target:
      | UsernameHandleRecord
      | PeerProfileInfo
      | {
          uid: string;
          username: string;
          displayName: string;
          language?: string;
          personalRoomId?: string;
          photoURL?: string;
        },
    mode: CallMode
  ) => {
    setProfileLinkUser(null);
    setInvitePrompt(null);
    const peerObj: PeerProfileInfo = {
      uid: target.uid,
      username: target.username,
      displayName: target.displayName,
      photoURL: target.photoURL || '',
      language: target.language || 'ar',
      personalRoomId: target.personalRoomId || '',
    };
    activeCallPeerRef.current = peerObj;
    activeCallChatIdRef.current = deriveDirectChatId(account?.uid || 'guest_local', target.uid);
    activeCallDirectionRef.current = 'outgoing';

    const fallbackRoom = target.personalRoomId || `ROOM-${target.uid.slice(0, 6).toUpperCase()}`;
    const roomId =
      account && account.uid !== target.uid
        ? derivePairRoomId(account.uid, target.uid)
        : fallbackRoom;

    outgoingInviteUnsubRef.current?.();
    outgoingInviteUnsubRef.current = null;
    activeOutgoingInviteIdRef.current = null;

    if (account && account.uid !== target.uid) {
      try {
        const inviteId = await sendDirectCallInvite(account, target, mode, roomId);
        activeOutgoingInviteIdRef.current = inviteId || null;
        showToast(`جارٍ الاتصال بـ ${target.displayName}…`);
        if (inviteId) {
          outgoingInviteUnsubRef.current = onSnapshot(
            doc(db, 'callInvites', inviteId),
            (snap) => {
              if (!snap.exists()) return;
              const data = snap.data() as { status?: string };
              if (data.status === 'declined') {
                outgoingInviteUnsubRef.current?.();
                outgoingInviteUnsubRef.current = null;
                activeOutgoingInviteIdRef.current = null;
                activeCallPeerRef.current = null;
                activeCallChatIdRef.current = '';
                session.cancelCall();
                if (window.location.pathname.startsWith('/room/')) {
                  window.history.pushState({}, '', '/');
                }
                showToast(getLocaleStrings(profile.language).callRejected || 'تم رفض المكالمة');
              } else if (data.status === 'accepted' || data.status === 'missed' || data.status === 'ended') {
                if (data.status === 'accepted') {
                  activeOutgoingInviteIdRef.current = null;
                }
                outgoingInviteUnsubRef.current?.();
                outgoingInviteUnsubRef.current = null;
              }
            },
            () => {
              outgoingInviteUnsubRef.current?.();
              outgoingInviteUnsubRef.current = null;
            }
          );
        }
      } catch {
        // Proceed joining the deterministic pair room
      }
    }
    window.history.pushState({}, '', `/room/${encodeURIComponent(roomId)}?mode=${mode}`);
    session.startCall({
      roomId,
      mode,
      name: profile.name,
      uid: account?.uid,
      sourceLang: profile.language,
      targetLang: target.language || profile.targetLanguage,
      voice: profile.voice,
      duckMode: profile.duckMode,
      networkSettings,
    });
  };

  const handleAcceptIncomingInvite = async (invite: CallInviteRecord) => {
    void requestNotificationPermission();
    const matchedContact = contacts.find((c) => c.contactUid === invite.callerUid);
    const peerObj: PeerProfileInfo = {
      uid: invite.callerUid,
      username: invite.callerUsername,
      displayName: matchedContact?.displayName || invite.callerName,
      photoURL: matchedContact?.photoURL || '',
      language: invite.callerLang || 'en',
      personalRoomId: matchedContact?.personalRoomId || '',
    };
    activeCallPeerRef.current = peerObj;
    activeCallChatIdRef.current = deriveDirectChatId(
      account?.uid || 'guest_local',
      invite.callerUid
    );
    activeCallDirectionRef.current = 'incoming';

    await dismissIncomingInvite('accepted');
    window.history.pushState(
      {},
      '',
      `/room/${encodeURIComponent(invite.roomId)}?mode=${invite.mode}`
    );
    session.startCall({
      roomId: invite.roomId,
      mode: invite.mode,
      name: profile.name,
      uid: account?.uid,
      sourceLang: profile.language,
      targetLang: invite.callerLang || profile.targetLanguage,
      voice: profile.voice,
      duckMode: profile.duckMode,
      networkSettings,
    });
  };

  const handleCopyInvite = async (url: string) => {
    const ok = await copyTextToClipboard(url);
    showToast(ok ? 'تم نسخ رابط الدعوة.' : 'تعذّر النسخ — شارك كود الغرفة الظاهر.');
  };

  const handleCopyMyHandle = async () => {
    if (!account) return;
    const ok = await copyTextToClipboard(account.username);
    if (ok) {
      setCopiedHandle(true);
      showToast(`تم نسخ المعرّف "${account.username}".`);
      window.setTimeout(() => setCopiedHandle(false), 1800);
    }
  };

  const handleDeleteHistory = (id: string) => {
    setHistory((prev) => {
      const next = prev.filter((item) => item.id !== id);
      saveCallHistory(next);
      return next;
    });
  };

  const handleSummarySaved = (id: string, summary: CallSummary) => {
    setHistory((prev) => {
      const next = prev.map((item) => (item.id === id ? { ...item, summary } : item));
      saveCallHistory(next);
      return next;
    });
    setSelectedRecord((prev) => (prev && prev.id === id ? { ...prev, summary } : prev));
  };

  const sourceInfo = getLanguage(profile.language);
  const targetInfo = getLanguage(profile.targetLanguage);
  const localeStr = getLocaleStrings(appLanguage.code);
  const lowerQuery = searchQuery.trim().toLowerCase();

  const chatsUnreadCount = useMemo(
    () => directChats.reduce((sum, c) => sum + (c.unreadCount || 0), 0),
    [directChats]
  );

  const missedCallsBadge = useMemo(
    () => history.filter((item) => isCallRecordMissed(item) && item.startedAt > callsLastSeenAt).length,
    [history, callsLastSeenAt]
  );

  const deduplicatedChats = useMemo(() => {
    const map = new Map<string, {
      peerUid: string;
      peerUsername: string;
      peerDisplayName: string;
      peerPhotoURL: string;
      peerLanguage: string;
      peerPersonalRoomId: string;
      peerLastSeen?: number;
      peerHideLastSeen?: boolean;
      lastMessageText: string;
      lastMessageKind: string;
      lastMessageAt: number;
      lastSenderUid: string;
      lastMessageStatus?: any;
      unreadCount: number;
      typingUid?: string;
      typingAt?: number;
    }>();

    for (const c of contacts) {
      map.set(c.contactUid || c.username, {
        peerUid: c.contactUid,
        peerUsername: c.username,
        peerDisplayName: c.displayName,
        peerPhotoURL: c.photoURL,
        peerLanguage: c.language,
        peerPersonalRoomId: c.personalRoomId,
        lastMessageText: `@${c.username}`,
        lastMessageKind: 'text',
        lastMessageAt: 0,
        lastSenderUid: '',
        unreadCount: 0,
      });
    }

    for (const dc of directChats) {
      const key = dc.peerUid || dc.peerUsername;
      const existing = map.get(key);
      map.set(key, {
        peerUid: dc.peerUid,
        peerUsername: dc.peerUsername,
        peerDisplayName: dc.peerDisplayName || existing?.peerDisplayName || dc.peerUsername,
        peerPhotoURL: dc.peerPhotoURL || existing?.peerPhotoURL || '',
        peerLanguage: dc.peerLanguage || existing?.peerLanguage || 'ar',
        peerPersonalRoomId: dc.peerPersonalRoomId || existing?.peerPersonalRoomId || '',
        peerLastSeen: dc.peerLastSeen ?? existing?.peerLastSeen,
        peerHideLastSeen: dc.peerHideLastSeen ?? existing?.peerHideLastSeen,
        lastMessageText: dc.lastMessageText || existing?.lastMessageText || '',
        lastMessageKind: dc.lastMessageKind || existing?.lastMessageKind || 'text',
        lastMessageAt: Math.max(dc.lastMessageAt || 0, existing?.lastMessageAt || 0),
        lastSenderUid: dc.lastSenderUid || existing?.lastSenderUid || '',
        lastMessageStatus: dc.lastMessageStatus || existing?.lastMessageStatus,
        unreadCount: (dc.unreadCount || 0) + (existing?.unreadCount || 0),
        typingUid: dc.typingUid || existing?.typingUid,
        typingAt: dc.typingAt ?? existing?.typingAt,
      });
    }

    const q = lowerQuery.replace(/^@/, '');
    const list = Array.from(map.values());
    return list
      .filter((c) => {
        if (activeChip === 'unread' && c.unreadCount === 0) return false;
        if (activeChip === 'favorites' && c.unreadCount === 0) return false;
        if (!q) return true;
        const nameLower = c.peerDisplayName.toLowerCase();
        const userLower = c.peerUsername.toLowerCase();
        const msgLower = c.lastMessageText.toLowerCase();
        const nameWords = nameLower.split(/\s+/);
        return (
          nameLower.startsWith(q) ||
          userLower.startsWith(q) ||
          nameWords.some((w) => w.startsWith(q)) ||
          nameLower.includes(q) ||
          userLower.includes(q) ||
          msgLower.includes(q)
        );
      })
      .sort((a, b) => {
        if (q) {
          const aPrefix =
            a.peerDisplayName.toLowerCase().startsWith(q) ||
            a.peerUsername.toLowerCase().startsWith(q)
              ? 1
              : 0;
          const bPrefix =
            b.peerDisplayName.toLowerCase().startsWith(q) ||
            b.peerUsername.toLowerCase().startsWith(q)
              ? 1
              : 0;
          if (aPrefix !== bPrefix) return bPrefix - aPrefix;
        }
        return b.lastMessageAt - a.lastMessageAt;
      });
  }, [contacts, directChats, activeChip, lowerQuery]);

  const activePeerTyping = useMemo(() => {
    if (!activePeer?.uid) return false;
    const myCurrentUid = account?.uid || 'guest_local';
    const row = directChats.find((c) => c.peerUid === activePeer.uid);
    return Boolean(
      row?.typingUid &&
        row.typingUid !== myCurrentUid &&
        row.typingAt &&
        typingTick - row.typingAt < 6500
    );
  }, [activePeer?.uid, account?.uid, directChats, typingTick]);

  const groupedCalls = useMemo(() => {
    const groupsMap = new Map<string, CallLogGroup>();

    for (const item of history) {
      const pKey = item.peerUid || item.peerUsername || item.peerName || item.roomId;
      let group = groupsMap.get(pKey);
      const isMissed = isCallRecordMissed(item);
      if (!group) {
        group = {
          key: pKey,
          peerUid: item.peerUid,
          peerUsername: item.peerUsername,
          peerPhotoURL: item.peerPhotoURL,
          peerName: item.peerName || 'مكالمة',
          calls: [],
          latest: item,
          totalCount: 0,
          missedCount: 0,
          completedCount: 0,
        };
        groupsMap.set(pKey, group);
      }
      group.calls.push(item);
      group.totalCount++;
      if (isMissed) {
        group.missedCount++;
      } else {
        group.completedCount++;
      }
      if (item.startedAt > group.latest.startedAt) {
        group.latest = item;
      }
    }

    const groups = Array.from(groupsMap.values());
    return groups.filter((g) => {
      if (activeChip === 'missed' && g.missedCount === 0) return false;
      if (activeChip === 'completed' && g.completedCount === 0) return false;
      if (activeChip === 'video' && !g.calls.some((c) => c.mode === 'video')) return false;
      if (activeChip === 'audio' && !g.calls.some((c) => c.mode === 'audio')) return false;
      if (!lowerQuery) return true;
      return (
        g.peerName.toLowerCase().includes(lowerQuery) ||
        (g.peerUsername && g.peerUsername.toLowerCase().includes(lowerQuery))
      );
    }).sort((a, b) => b.latest.startedAt - a.latest.startedAt);
  }, [history, activeChip, lowerQuery]);

  // Full-screen call experience when active
  if (session.sessionMode !== 'idle') {
    return (
      <>
        <ActiveCallView
          sessionMode={session.sessionMode}
          callPhase={session.callPhase}
          roomId={session.roomId}
          connectionState={session.connectionState}
          translateState={session.translateState}
          translateStatus={session.translateStatus}
          translateEnabled={session.translateEnabled}
          translateError={session.translateError}
          mediaPermissionState={session.mediaPermissionState}
          mediaError={session.mediaError}
          diagnostics={session.diagnostics}
          muted={session.muted}
          videoEnabled={session.videoEnabled}
          facingMode={session.facingMode}
          beautyFilter={session.beautyFilter}
          videoFilterSettings={session.videoFilterSettings}
          onSetVideoFilterSettings={session.setVideoFilterSettings}
          applyFilterToOutgoing={session.applyFilterToOutgoing}
          translatorMode={session.translatorMode}
          sourceLang={session.sourceLang}
          targetLang={session.targetLang}
          voice={session.voice}
          duckMode={session.duckMode}
          displayName={session.displayName}
          peerDisplayName={activeCallPeerRef.current?.displayName}
          localStream={session.localStream}
          remoteStream={session.remoteStream}
          remoteVideoVersion={session.remoteVideoVersion}
          remotePeer={session.remotePeer}
          localMicLevel={session.localMicLevel}
          isTranslatorSpeaking={session.isTranslatorSpeaking}
          durationSec={session.durationSec}
          messages={session.messages}
          transcripts={session.transcripts}
          liveCaption={session.liveCaption}
          summary={session.summary}
          summaryLoading={session.summaryLoading}
          callNotice={session.callNotice}
          onDismissNotice={() => session.setCallNotice(null)}
          onEndCall={() => {
            outgoingInviteUnsubRef.current?.();
            outgoingInviteUnsubRef.current = null;
            const pendingInviteId = activeOutgoingInviteIdRef.current;
            activeOutgoingInviteIdRef.current = null;
            if (pendingInviteId) {
              // Immediately stop callee ringing if caller hangs up before answer
              void updateCallInviteStatus(pendingInviteId, 'ended').catch(() => {});
            }
            session.endCall();
            if (window.location.pathname.startsWith('/room/')) {
              window.history.pushState({}, '', '/');
            }
          }}
          onRetryIce={() => void session.retryIce()}
          onRetryTranslate={session.retryTranslate}
          onRetryPermissions={() => void session.retryMediaPermissions()}
          bluetoothEnabled={session.bluetoothEnabled}
          hasBluetoothDevice={session.hasBluetoothDevice}
          audioRouteMode={session.audioRouteMode}
          selectedAudioOutputId={session.selectedAudioOutputId}
          onToggleBluetoothAudio={() => void session.toggleBluetoothAudio()}
          onSetAutoplayBlocked={session.setAutoplayBlocked}
          onUnlockAudio={session.unlockAudio}
          onToggleMute={session.toggleMute}
          onToggleVideo={session.toggleVideo}
          onFlipCamera={() => void session.flipCamera()}
          onSetBeautyFilter={session.setBeautyFilter}
          onSetApplyFilterToOutgoing={session.setApplyFilterToOutgoing}
          onSetTranslatorMode={session.setTranslatorMode}
          onUpdateLanguages={session.updateLanguages}
          onUpdateVoice={session.updateVoice}
          onSetDuckMode={(m) => {
            session.setDuckMode(m);
            updateProfile({ ...profile, duckMode: m });
          }}
          onSendChat={session.sendChatMessage}
          onGenerateSummary={session.generateSummary}
          onCopyInvite={handleCopyInvite}
        />
        {networkOpen && (
          <NetworkSettingsDrawer
            settings={networkSettings}
            isSignedIn={Boolean(account)}
            onSave={updateNetworkSettings}
            onClose={() => setNetworkOpen(false)}
          />
        )}
        {toast && (
          <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-[80] px-4 py-2 rounded-xl bg-surface-subtle text-ink text-xs font-medium shadow-xl border border-hairline">
            {toast}
          </div>
        )}
      </>
    );
  }

  const isMobileDetailView =
    activeTab === 'games' ||
    activeTab === 'settings' ||
    activeTab === 'blueprint' ||
    activeTab === 'myprofile' ||
    activeTab === 'directChat' ||
    activeTab === 'peerProfile';

  return (
    <div dir={appLanguage.dir} className="h-screen flex flex-col lg:flex-row bg-canvas text-ink overflow-hidden">
      {/* RIGHT COLUMN (in RTL): WhatsApp Android-style Primary Shell */}
      <div
        className={`relative w-full lg:w-[400px] xl:w-[430px] h-full flex flex-col bg-canvas lg:border-l border-hairline shrink-0 ${
          isMobileDetailView ? 'hidden lg:flex' : 'flex'
        }`}
      >
        {/* Top HUMMi Header (Matching Reference Screenshot) */}
        <header className="relative z-30 flex items-center justify-between px-4 min-h-14 pt-[env(safe-area-inset-top)] bg-[#0F1C24] border-b border-white/5 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => navigateToTab('chats')}
              className="text-[22px] font-extrabold tracking-tight text-[#25D366] whitespace-nowrap cursor-pointer"
            >
              HUMMi
            </button>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setStoryCameraOpen(true)}
              className="relative w-10 h-10 rounded-full hover:bg-white/10 active:bg-white/15 text-ink flex items-center justify-center transition-colors cursor-pointer"
              aria-label="كاميرا الحالة"
              title="كاميرا الحالة والقصص"
            >
              <Camera className="w-5 h-5" />
              <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-[#25D366] ring-2 ring-[#0F1C24]" />
            </button>
            {/* Notification Bell for Incoming Friend Requests */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setOverflowOpen(false);
                  setBellOpen((prev) => !prev);
                }}
                className="relative w-11 h-11 rounded-full hover:bg-surface-subtle active:bg-white/10 text-ink flex items-center justify-center transition-colors cursor-pointer"
                aria-label="إشعارات طلبات الصداقة"
                title="طلبات الصداقة"
              >
                <Bell className="w-5 h-5" />
                {incomingFriendRequests.length > 0 && (
                  <span className="absolute top-1.5 right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#EF4444] text-white text-[10px] font-bold flex items-center justify-center tabular-nums ring-2 ring-canvas">
                    {Math.min(99, incomingFriendRequests.length)}
                  </span>
                )}
              </button>

              {bellOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setBellOpen(false)}
                  />
                  <div
                    role="dialog"
                    aria-label="طلبات الصداقة"
                    className="absolute left-0 top-12 z-40 w-80 max-w-[calc(100vw-24px)] rounded-2xl bg-[#1F2C34] border border-white/10 shadow-2xl text-ink overflow-hidden"
                  >
                    <div className="px-4 py-3 border-b border-hairline flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Bell className="w-4 h-4 text-accent-hover" />
                        <span className="text-sm font-bold">طلبات الصداقة</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setBellOpen(false)}
                        className="w-7 h-7 rounded-full hover:bg-white/10 flex items-center justify-center text-ink-muted cursor-pointer"
                        aria-label="إغلاق"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="max-h-80 overflow-y-auto divide-y divide-hairline/60">
                      {incomingFriendRequests.length === 0 ? (
                        <div className="px-4 py-8 text-center text-xs text-ink-muted">
                          لا توجد طلبات صداقة معلّقة
                        </div>
                      ) : (
                        incomingFriendRequests.map((req) => {
                          const avatar = resolveAvatarUrl(req.fromPhotoURL);
                          return (
                            <div key={req.id} className="px-4 py-3 flex items-center gap-3">
                              <div className="w-10 h-10 rounded-full overflow-hidden bg-surface-subtle flex items-center justify-center shrink-0">
                                {avatar ? (
                                  <img
                                    src={avatar}
                                    alt={req.fromDisplayName}
                                    referrerPolicy="no-referrer"
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <span className="text-sm font-bold text-ink">
                                    {req.fromDisplayName.slice(0, 1).toUpperCase()}
                                  </span>
                                )}
                              </div>

                              <div className="min-w-0 flex-1">
                                <p className="text-xs font-bold text-ink truncate">
                                  {req.fromDisplayName}
                                </p>
                                <p dir="ltr" className="text-[11px] font-mono text-accent-hover truncate">
                                  @{req.fromUsername}
                                </p>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      await acceptFriendRequest(req);
                                      showToast(`أصبحتما صديقين مع ${req.fromDisplayName}`);
                                    } catch (err) {
                                      showToast(err instanceof Error ? err.message : 'تعذّر قبول الطلب');
                                    }
                                  }}
                                  className="px-3 h-8 rounded-full bg-accent-hover hover:bg-accent text-[#0B141A] text-[11px] font-bold cursor-pointer transition-colors"
                                >
                                  قبول
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      await declineFriendRequest(req);
                                      showToast('تم رفض طلب الصداقة');
                                    } catch {
                                      // Ignore
                                    }
                                  }}
                                  className="px-2.5 h-8 rounded-full bg-surface-subtle hover:bg-red-950/50 text-ink-muted hover:text-red-300 text-[11px] font-semibold cursor-pointer transition-colors"
                                >
                                  رفض
                                </button>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setBellOpen(false);
                  setOverflowOpen((prev) => !prev);
                }}
                className="w-10 h-10 rounded-full hover:bg-white/10 active:bg-white/15 text-ink flex items-center justify-center transition-colors cursor-pointer"
                aria-label="المزيد من الخيارات"
                title="القائمة"
              >
                <MoreVertical className="w-5 h-5" />
              </button>

              {/* Floating 3-Dot Dark Menu (Exact reference screenshot) */}
              {overflowOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setOverflowOpen(false)}
                  />
                  <div
                    role="menu"
                    className="absolute left-0 top-12 z-40 w-60 py-1.5 rounded-2xl bg-[#222E35] border border-white/10 shadow-2xl text-ink text-[15px] overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setOverflowOpen(false);
                        navigateToTab('myprofile');
                      }}
                      className="w-full min-h-[48px] px-5 py-3 text-right hover:bg-white/5 active:bg-white/10 flex items-center gap-3.5 transition-colors cursor-pointer"
                    >
                      <User className="w-5 h-5 text-[#00A884] shrink-0" />
                      <span className="font-medium">الملف الشخصي</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setOverflowOpen(false);
                        setShareOpen(true);
                      }}
                      className="w-full min-h-[48px] px-5 py-3 text-right hover:bg-white/5 active:bg-white/10 flex items-center gap-3.5 transition-colors cursor-pointer"
                    >
                      <Share2 className="w-5 h-5 text-[#25D366] shrink-0" />
                      <span className="font-medium">دعوة صديق إلى HUMMi</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setOverflowOpen(false);
                        setAppMenuOpen(true);
                      }}
                      className="w-full min-h-[48px] px-5 py-3 text-right hover:bg-white/5 active:bg-white/10 flex items-center gap-3.5 transition-colors cursor-pointer"
                    >
                      <Download className="w-5 h-5 text-[#25D366] shrink-0" />
                      <span className="font-medium">تحميل التطبيق (APK)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setOverflowOpen(false);
                        navigateToTab('settings');
                      }}
                      className="w-full min-h-[48px] px-5 py-3 text-right hover:bg-white/5 active:bg-white/10 flex items-center gap-3.5 transition-colors cursor-pointer"
                    >
                      <Settings className="w-5 h-5 text-[#00A884] shrink-0" />
                      <span className="font-medium">الإعدادات</span>
                    </button>
                    <div className="border-t border-white/10 mt-1 px-5 py-2.5 flex items-center gap-2.5 text-xs text-ink-muted">
                      <Shield className="w-4 h-4 text-[#00A884] shrink-0" />
                      <span className="truncate">مشفر بالكامل بين الطرفين</span>
                    </div>
                  </div>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => navigateToTab('myprofile')}
              className="w-9 h-9 rounded-full overflow-hidden bg-surface-subtle ring-2 ring-[#00A884]/55 flex items-center justify-center shrink-0 cursor-pointer active:scale-95 transition-transform mr-1"
              title="الملف الشخصي"
              aria-label="الملف الشخصي"
            >
              {(() => {
                const headerAvatar = resolveAvatarUrl(account?.photoURL);
                if (headerAvatar && !avatarImgFailed) {
                  return (
                    <img
                      src={headerAvatar}
                      alt={account?.displayName || profile.name}
                      referrerPolicy="no-referrer"
                      onError={() => setAvatarImgFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  );
                }
                const initial = (account?.displayName || profile.name || 'U').trim().slice(0, 1).toUpperCase();
                return (
                  <span className="text-xs font-bold text-[#25D366]">{initial}</span>
                );
              })()}
            </button>
          </div>
        </header>

        {/* Scrollable WhatsApp Content Area */}
        <div className="flex-1 overflow-y-auto scrollbar-quiet pb-24">
          {activeTab === 'people' ? (
            <div className="lg:hidden">
              <ContactsView
                onOpenProfile={() => navigateToTab('myprofile')}
                onCallUser={handleCallUser}
                onOpenChat={(target) => openDirectChat(target)}
                onToast={showToast}
              />
            </div>
          ) : activeTab === 'updates' ? (
            <div className="px-4 py-4 space-y-6">
              {/* Status / Stories Section */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-bold text-ink">الحالة</h2>
                  <button
                    type="button"
                    onClick={() => setStoryCameraOpen(true)}
                    className="text-xs font-semibold text-accent-hover hover:underline cursor-pointer"
                  >
                    + إضافة حالة
                  </button>
                </div>

                {/* Horizontal Scrollable Stories Avatars Row */}
                {(() => {
                  const myUid = account?.uid || 'guest_local';
                  const myStories = stories.filter((s) => s.ownerUid === myUid);
                  const friendOwners = Array.from(
                    new Set(stories.filter((s) => s.ownerUid !== myUid).map((s) => s.ownerUid))
                  );
                  return (
                    <div className="flex items-center gap-3.5 overflow-x-auto scrollbar-quiet pb-1">
                      {/* My Story Ring */}
                      <div className="flex flex-col items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            if (myStories.length > 0) {
                              setActiveStoryOwnerUid(myUid);
                              setStoryViewerOpen(true);
                            } else {
                              setStoryCameraOpen(true);
                            }
                          }}
                          className={`relative w-14 h-14 rounded-full p-0.5 cursor-pointer ${
                            myStories.length > 0
                              ? 'border-2 border-[#EF4444]'
                              : 'border-2 border-dashed border-accent-hover'
                          }`}
                        >
                          <div className="w-full h-full rounded-full overflow-hidden bg-surface-subtle flex items-center justify-center">
                            {account?.photoURL ? (
                              <img
                                src={resolveAvatarUrl(account.photoURL)}
                                alt="حالتي"
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <span className="text-base font-bold text-ink">
                                {profile.name.slice(0, 1)}
                              </span>
                            )}
                          </div>
                          <span
                            onClick={(e) => {
                              e.stopPropagation();
                              setStoryCameraOpen(true);
                            }}
                            className="absolute -bottom-0.5 -left-0.5 w-5 h-5 rounded-full bg-accent-hover text-[#0B141A] text-xs font-bold flex items-center justify-center ring-2 ring-canvas"
                            title="إضافة حالة"
                          >
                            +
                          </span>
                        </button>
                        <span className="text-[11px] font-medium text-ink truncate max-w-[64px]">
                          حالتي
                        </span>
                      </div>

                      {/* Friends Story Rings */}
                      {friendOwners.map((ownerUid) => {
                        const ownerStories = stories.filter((s) => s.ownerUid === ownerUid);
                        const latest = ownerStories[0];
                        if (!latest) return null;
                        const unseen = hasUnseenStory(ownerUid, myUid, stories);
                        const avatar = resolveAvatarUrl(latest.ownerAvatar);
                        return (
                          <button
                            key={ownerUid}
                            type="button"
                            onClick={() => {
                              setActiveStoryOwnerUid(ownerUid);
                              setStoryViewerOpen(true);
                            }}
                            className="flex flex-col items-center gap-1.5 shrink-0 cursor-pointer"
                          >
                            <div
                              className={`w-14 h-14 rounded-full p-0.5 ${
                                unseen ? 'border-2 border-[#EF4444]' : 'border-2 border-white/30'
                              }`}
                            >
                              <div className="w-full h-full rounded-full overflow-hidden bg-surface-subtle flex items-center justify-center">
                                {avatar ? (
                                  <img
                                    src={avatar}
                                    alt={latest.ownerName}
                                    referrerPolicy="no-referrer"
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <span className="text-sm font-bold text-ink">
                                    {latest.ownerName.slice(0, 1).toUpperCase()}
                                  </span>
                                )}
                              </div>
                            </div>
                            <span className="text-[11px] text-ink-muted truncate max-w-[64px]">
                              {latest.ownerName.split(' ')[0]}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  );
                })()}

                {/* My Status Row */}
                <div className="w-full p-3 rounded-2xl bg-surface border border-hairline flex items-center gap-3.5">
                  <button
                    type="button"
                    onClick={() => {
                      const myUid = account?.uid || 'guest_local';
                      const hasMine = stories.some((s) => s.ownerUid === myUid);
                      if (hasMine) {
                        setActiveStoryOwnerUid(myUid);
                        setStoryViewerOpen(true);
                      } else {
                        setStoryCameraOpen(true);
                      }
                    }}
                    className="flex items-center gap-3.5 min-w-0 flex-1 text-right cursor-pointer"
                  >
                    <div
                      className={`relative w-12 h-12 rounded-full overflow-hidden bg-surface-subtle flex items-center justify-center shrink-0 border-2 ${
                        stories.some((s) => s.ownerUid === (account?.uid || 'guest_local'))
                          ? 'border-[#EF4444]'
                          : 'border-dashed border-accent-hover'
                      }`}
                    >
                      {account?.photoURL ? (
                        <img
                          src={resolveAvatarUrl(account.photoURL)}
                          alt="حالتي"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-base font-bold text-ink">
                          {profile.name.slice(0, 1)}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-ink">حالتي</p>
                      <p className="text-xs text-ink-muted truncate">
                        {stories.some((s) => s.ownerUid === (account?.uid || 'guest_local'))
                          ? 'اضغط لعرض حالتك أو استخدم الكاميرا لإضافة تحديث'
                          : 'اضغط لإضافة تحديث حالة (صورة أو فيديو)'}
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setStoryCameraOpen(true)}
                    className="w-9 h-9 rounded-full bg-accent-soft text-accent-hover flex items-center justify-center shrink-0 cursor-pointer"
                    aria-label="إضافة حالة جديدة"
                    title="إضافة حالة جديدة"
                  >
                    <Camera className="w-4 h-4" />
                  </button>
                </div>

                {/* Recent Statuses (Friends Stories) */}
                <div className="space-y-2 pt-2">
                  <p className="text-xs font-semibold text-ink-muted tracking-wider">التحديثات الأخيرة</p>
                  {stories
                    .filter((s) => s.ownerUid !== (account?.uid || 'guest_local'))
                    .map((st) => {
                      const unseen = hasUnseenStory(
                        st.ownerUid,
                        account?.uid || 'guest_local',
                        stories
                      );
                      const avatar = resolveAvatarUrl(st.ownerAvatar);
                      return (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => {
                            setActiveStoryOwnerUid(st.ownerUid);
                            setStoryViewerOpen(true);
                          }}
                          className="w-full p-3 rounded-2xl bg-surface hover:bg-surface-subtle border border-hairline flex items-center gap-3.5 transition-colors text-right cursor-pointer"
                        >
                          <div
                            className={`w-12 h-12 rounded-full overflow-hidden p-0.5 shrink-0 ${
                              unseen ? 'border-2 border-[#EF4444]' : 'border-2 border-white/30'
                            }`}
                          >
                            <div className="w-full h-full rounded-full overflow-hidden bg-surface-subtle flex items-center justify-center">
                              {avatar ? (
                                <img
                                  src={avatar}
                                  alt={st.ownerName}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <span className="text-sm font-bold text-ink">
                                  {st.ownerName.slice(0, 1).toUpperCase()}
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-sm font-bold text-ink truncate">{st.ownerName}</p>
                              {unseen && (
                                <span className="w-2 h-2 rounded-full bg-[#EF4444] shrink-0" />
                              )}
                            </div>
                            <p className="text-xs text-ink-muted truncate">
                              {new Date(st.createdAt).toLocaleTimeString('ar-EG', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                              {st.caption ? ` · ${st.caption}` : ''}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                </div>
              </div>

              {SHOW_EXTRA_UPDATES_SECTIONS && (
                <>
                  {/* Channels Section */}
                  <div className="space-y-3 pt-2 border-t border-hairline">
                    <div className="flex items-center justify-between">
                      <h2 className="text-lg font-bold text-ink">Channels</h2>
                      <span className="text-xs text-ink-muted">Explore more</span>
                    </div>
                    <div className="p-4 rounded-2xl bg-surface border border-hairline space-y-2">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-accent-soft text-accent-hover flex items-center justify-center font-bold">
                          🎧
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-bold text-ink">قناة تحديثات HUMMi</p>
                          <p className="text-xs text-ink-muted truncate">
                            آخر تحديثات الترجمة الفورية وإصدارات تطبيق أندرويد
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setAppMenuOpen(true)}
                    className="w-full p-4 rounded-2xl bg-surface border border-hairline hover:bg-surface-subtle/60 flex items-center gap-3.5 text-right transition-colors cursor-pointer"
                  >
                    <div className="w-12 h-12 rounded-full bg-accent-soft text-accent-hover flex items-center justify-center shrink-0">
                      <Smartphone className="w-6 h-6" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-ink">تحميل تطبيق أندرويد (APK)</p>
                      <p className="text-xs text-ink-muted mt-0.5">
                        حمّل أحدث إصدار مباشر من التطبيق وثبّته على هاتفك
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShareOpen(true)}
                    className="w-full p-4 rounded-2xl bg-surface border border-hairline hover:bg-surface-subtle/60 flex items-center gap-3.5 text-right transition-colors cursor-pointer"
                  >
                    <div className="w-12 h-12 rounded-full bg-surface-subtle text-ink flex items-center justify-center shrink-0">
                      <Share2 className="w-5 h-5 text-accent-hover" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-ink">مشاركة HUMMi</p>
                      <p className="text-xs text-ink-muted mt-0.5">
                        شارك رابط التطبيق العام أو رابط معرّفك الشخصي
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => navigateToTab('blueprint')}
                    className="w-full p-4 rounded-2xl bg-surface border border-hairline hover:bg-surface-subtle/60 flex items-center gap-3.5 text-right transition-colors cursor-pointer"
                  >
                    <div className="w-12 h-12 rounded-full bg-surface-subtle text-ink flex items-center justify-center shrink-0">
                      <Layers className="w-5 h-5 text-accent-hover" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-ink">System Architecture (Plan)</p>
                      <p className="text-xs text-ink-muted mt-0.5">
                        Inspect WebRTC signaling, live translation flow, and latency
                      </p>
                    </div>
                  </button>
                </>
              )}
            </div>
          ) : null}

          {(activeTab === 'chats' || activeTab === 'calls' || (activeTab === 'people' && typeof window !== 'undefined')) && (
            <div className={activeTab === 'people' ? 'hidden lg:block' : 'block'}>
              {/* Pill Search Bar */}
              <form onSubmit={handleQuickSearchSubmit} className="px-4 pt-1 pb-2.5">
                <div className="relative flex items-center h-11 rounded-full bg-surface-subtle px-4 gap-2.5">
                  <button
                    type="submit"
                    disabled={quickSearching}
                    className="text-ink-muted hover:text-ink cursor-pointer shrink-0"
                    aria-label="بحث"
                  >
                    {quickSearching ? (
                      <Loader2 className="w-4 h-4 animate-spin text-accent-hover" />
                    ) : (
                      <Search className="w-4 h-4" />
                    )}
                  </button>
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSearchQuery(val);
                      setQuickSearchError(null);
                      if (!val.trim()) {
                        setProfileLinkUser(null);
                      }
                    }}
                    placeholder={localeStr.searchPlaceholder}
                    className="flex-1 bg-transparent text-sm text-ink placeholder:text-ink-muted focus:outline-none min-w-0"
                  />
                  {searchQuery && (
                    <button
                      type="submit"
                      className="text-[11px] font-semibold text-accent-hover hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {searchQuery.includes('-') ? 'انضمام' : 'بحث'}
                    </button>
                  )}
                </div>
                {quickSearchError && (
                  <p className="text-xs text-red-400 mt-1.5 px-2">{quickSearchError}</p>
                )}
              </form>

              {/* Filter Chips Row */}
              <div className="px-4 pb-2 flex items-center gap-2 overflow-x-auto scrollbar-quiet">
                {(activeTab === 'calls'
                  ? [
                      { id: 'all', label: localeStr.all },
                      { id: 'missed', label: missedCallsBadge ? `${localeStr.missed} ${missedCallsBadge}` : localeStr.missed },
                      { id: 'completed', label: localeStr.completed },
                      { id: 'video', label: localeStr.video },
                      { id: 'audio', label: localeStr.audio },
                    ]
                  : [
                      { id: 'all', label: localeStr.all },
                      { id: 'unread', label: chatsUnreadCount ? `${localeStr.unread} ${chatsUnreadCount}` : localeStr.unread },
                      { id: 'favorites', label: localeStr.favorites },
                      { id: 'friends', label: contacts.length ? `${localeStr.friends} ${contacts.length}` : localeStr.friends },
                    ]
                ).map((chip) => {
                  const active = activeChip === chip.id;
                  return (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={() => setActiveChip(chip.id as FilterChip)}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap shrink-0 transition-all active:scale-95 cursor-pointer tabular-nums ${
                        active
                          ? 'bg-accent-soft text-accent-hover border border-accent/40'
                          : 'bg-transparent text-ink-muted border border-hairline hover:bg-surface-subtle/50 hover:text-ink'
                      }`}
                    >
                      {chip.label}
                    </button>
                  );
                })}
              </div>

              {/* Calls Tab Exact Summary Card Header (Matching Reference Screenshot) */}
              {activeTab === 'calls' && (
                <div className="px-4 pt-3 pb-2">
                  <div className="rounded-2xl bg-[#182329] border border-white/5 px-4 py-4 flex items-center justify-between gap-3 shadow-lg">
                    <div className="min-w-0 text-right">
                      <h2 className="text-[17px] font-bold text-ink truncate">
                        سجل المكالمات والترجمة الفورية
                      </h2>
                      <p className="text-xs text-ink-muted mt-1 tabular-nums">
                        المكالمات الفائتة:{' '}
                        <span className="font-bold text-[#EF4444]">
                          {history.filter((item) => isCallRecordMissed(item)).length}
                        </span>
                      </p>
                    </div>
                    <div className="w-11 h-11 rounded-full bg-[#00A884]/12 text-[#25D366] flex items-center justify-center shrink-0">
                      <Phone className="w-5 h-5" />
                    </div>
                  </div>
                </div>
              )}

              {/* Pinned top rows only on Chats tab (keeps Calls tab ultra-clean) */}
              <div className={activeTab === 'calls' ? 'px-4 pt-1 space-y-3 pb-4' : 'divide-y divide-hairline/40'}>
                {activeTab === 'chats' && (
                  <>
                    <div className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-surface/60 transition-colors">
                  <button
                    type="button"
                    onClick={() => navigateToTab('settings')}
                    className="flex items-center gap-3.5 min-w-0 flex-1 text-right cursor-pointer"
                  >
                    <div className="w-10 h-10 rounded-full flex items-center justify-center text-ink-muted shrink-0">
                      <Archive className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[14px] font-semibold text-ink truncate">
                        الترجمة: {sourceInfo.nativeLabel} ← {targetInfo.nativeLabel}
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={handleSwapLanguages}
                    className="px-2.5 py-1 rounded-full bg-surface-subtle hover:bg-hairline text-accent-hover text-xs font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                    title="تبديل اتجاه الترجمة"
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5" />
                    <span>تبديل</span>
                  </button>
                </div>

                {/* Google Sign-in / Copyable Handle quick row */}
                {account ? (
                  <div className="px-4 py-2.5 flex items-center justify-between gap-3 bg-surface/40">
                    <div className="flex items-center gap-2 text-xs text-ink-muted min-w-0">
                      <UserCheck className="w-4 h-4 text-accent-hover shrink-0" />
                      <span className="truncate">
                        معرّفك:{' '}
                        <span dir="ltr" className="font-mono font-semibold text-ink">
                          {account.username}
                        </span>
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleCopyMyHandle()}
                        className="px-2.5 py-1 rounded-full bg-accent-soft text-accent-hover text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        {copiedHandle ? (
                          <Check className="w-3 h-3" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        <span>{copiedHandle ? 'تم النسخ' : 'نسخ'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setAppMenuOpen(true)}
                        className="px-2.5 py-1 rounded-full bg-surface-subtle text-ink text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Download className="w-3 h-3 text-accent-hover" />
                        <span>APK</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="px-4 py-2.5 flex items-center justify-between gap-3 bg-surface/40">
                    <span className="text-xs text-ink-muted truncate">
                      سجّل بجوجل للحصول على معرّف خاص بدون @
                    </span>
                    <button
                      type="button"
                      onClick={() => void signInWithGoogle()}
                      className="px-3 py-1.5 rounded-full bg-accent-hover hover:bg-accent text-[#0B141A] text-[11px] font-bold whitespace-nowrap cursor-pointer shrink-0"
                    >
                      دخول جوجل
                    </button>
                  </div>
                )}
                {authError && (
                  <div
                    role="alert"
                    className="mx-3 my-2 px-3 py-2.5 rounded-xl bg-rose-950/75 text-rose-100 text-[11.5px] leading-relaxed flex items-start justify-between gap-2"
                  >
                    <span className="break-words min-w-0 flex-1">{authError}</span>
                    <button
                      type="button"
                      onClick={clearAuthError}
                      className="p-0.5 rounded-full hover:bg-rose-900/70 text-rose-200 cursor-pointer shrink-0"
                      aria-label="إغلاق الرسالة"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
                  </>
                )}

                {networkSettings.signalingMode === 'local' && activeTab === 'chats' && (
                  <div className="px-4 py-2.5 flex items-center justify-between gap-2 bg-amber-950/45 text-xs text-amber-100">
                    <span className="truncate">وضع المعاينة المحلية نشط (بدون جهاز ثانٍ)</span>
                    <button
                      type="button"
                      onClick={() => setNetworkOpen(true)}
                      className="text-amber-300 font-semibold underline shrink-0 cursor-pointer"
                    >
                      تفعيل Firebase
                    </button>
                  </div>
                )}

                {/* Deep-link or @username search-matched user row */}
                {profileLinkUser && (
                  <div className="px-4 py-3 bg-accent-soft/45 flex items-center justify-between gap-2.5">
                    <button
                      type="button"
                      onClick={() => openPeerProfile(profileLinkUser)}
                      className="flex items-center gap-3 min-w-0 flex-1 text-right cursor-pointer rounded-xl p-1 -m-1 hover:bg-surface/40 transition-colors"
                      title="عرض الملف الشخصي"
                    >
                      <div className="w-12 h-12 rounded-full overflow-hidden bg-surface-subtle flex items-center justify-center shrink-0">
                        {resolveAvatarUrl(profileLinkUser.photoURL) ? (
                          <img
                            src={resolveAvatarUrl(profileLinkUser.photoURL)}
                            alt={profileLinkUser.displayName}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span className="text-base font-bold">
                            {profileLinkUser.displayName.slice(0, 1).toUpperCase()}
                          </span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <p dir="auto" className="text-[15px] font-semibold text-ink truncate text-right">
                          {profileLinkUser.displayName}
                        </p>
                        <p className="text-xs text-accent-hover font-mono truncate" dir="ltr">
                          @{profileLinkUser.username} · {getLanguage(profileLinkUser.language).label}
                        </p>
                      </div>
                    </button>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => openDirectChat(profileLinkUser)}
                        className="w-11 h-11 rounded-full bg-surface-subtle hover:bg-hairline text-accent-hover flex items-center justify-center cursor-pointer transition-colors"
                        aria-label={`مراسلة ${profileLinkUser.displayName}`}
                        title="محادثة مباشرة"
                      >
                        <MessageSquareText className="w-5 h-5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCallUser(profileLinkUser, 'audio')}
                        className="w-11 h-11 rounded-full bg-surface-subtle hover:bg-hairline text-accent-hover flex items-center justify-center cursor-pointer transition-colors"
                        aria-label={`مكالمة صوتية مع ${profileLinkUser.displayName}`}
                        title="مكالمة صوتية"
                      >
                        <Phone className="w-5 h-5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCallUser(profileLinkUser, 'video')}
                        className="w-11 h-11 rounded-full bg-accent-hover hover:bg-accent text-[#0B141A] flex items-center justify-center cursor-pointer transition-colors"
                        aria-label={`مكالمة فيديو مع ${profileLinkUser.displayName}`}
                        title="مكالمة فيديو"
                      >
                        <Video className="w-5 h-5" />
                      </button>
                    </div>
                  </div>
                )}

                {/* Deep-link room invite prompt */}
                {invitePrompt && (
                  <div className="px-4 py-3.5 bg-accent-soft/50 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-ink">
                        دعوة للانضمام إلى الغرفة{' '}
                        <span dir="ltr" className="font-mono text-accent-hover">
                          {invitePrompt.roomId}
                        </span>
                      </p>
                      <p className="text-xs text-ink-muted">
                        مكالمة {invitePrompt.mode === 'audio' ? 'صوتية' : 'فيديو'} مع ترجمة فورية
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        handleJoinRoom(undefined, invitePrompt.roomId, invitePrompt.mode)
                      }
                      className="h-9 px-4 rounded-full bg-accent-hover text-[#0B141A] text-xs font-bold shrink-0 cursor-pointer"
                    >
                      انضمام
                    </button>
                  </div>
                )}

                {/* 1:1 Direct Chats (Clean WhatsApp Conversations) */}
                {activeTab === 'chats' &&
                  deduplicatedChats.map((chat) => {
                    const myUid = account?.uid || 'guest_local';
                    const avatarSrc = resolveAvatarUrl(chat.peerPhotoURL);
                    const unseenStory = hasUnseenStory(chat.peerUid, myUid, stories);
                    const hasAnyStory = stories.some((s) => s.ownerUid === chat.peerUid);
                    const peerOnline = isUserOnline(chat.peerLastSeen, chat.peerHideLastSeen);
                    return (
                      <div
                        key={chat.peerUid || chat.peerUsername}
                        className="px-4 py-3 flex items-center gap-3.5 hover:bg-surface/75 active:bg-surface-subtle/60 transition-colors"
                      >
                        {/* Story Ring / Avatar */}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (hasAnyStory) {
                              setActiveStoryOwnerUid(chat.peerUid);
                              setStoryViewerOpen(true);
                            } else {
                              openDirectChat({
                                uid: chat.peerUid,
                                username: chat.peerUsername,
                                displayName: chat.peerDisplayName,
                                photoURL: chat.peerPhotoURL,
                                language: chat.peerLanguage,
                                personalRoomId: chat.peerPersonalRoomId,
                                lastSeen: chat.peerLastSeen,
                                hideLastSeen: chat.peerHideLastSeen,
                              });
                            }
                          }}
                          className={`relative rounded-full p-0.5 shrink-0 cursor-pointer ${
                            unseenStory
                              ? 'border-2 border-[#EF4444]'
                              : hasAnyStory
                              ? 'border-2 border-white/30'
                              : ''
                          }`}
                          title={hasAnyStory ? 'عرض الحالة' : chat.peerDisplayName}
                        >
                          <div className="w-12 h-12 rounded-full overflow-hidden bg-surface-subtle flex items-center justify-center">
                            {avatarSrc ? (
                              <img
                                src={avatarSrc}
                                alt={chat.peerDisplayName}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <span className="text-base font-bold text-ink">
                                {chat.peerDisplayName.slice(0, 1).toUpperCase()}
                              </span>
                            )}
                          </div>
                          {peerOnline && (
                            <span
                              className="absolute bottom-0.5 left-0.5 w-3 h-3 rounded-full bg-[#25D366] ring-2 ring-canvas"
                              title="متصل الآن"
                            />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            openDirectChat({
                              uid: chat.peerUid,
                              username: chat.peerUsername,
                              displayName: chat.peerDisplayName,
                              photoURL: chat.peerPhotoURL,
                              language: chat.peerLanguage,
                              personalRoomId: chat.peerPersonalRoomId,
                              lastSeen: chat.peerLastSeen,
                              hideLastSeen: chat.peerHideLastSeen,
                            })
                          }
                          className="flex items-center gap-3.5 min-w-0 flex-1 text-right cursor-pointer"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <p
                                dir="auto"
                                translate="no"
                                data-no-translate="true"
                                className="notranslate text-[15px] font-semibold text-ink truncate text-right min-w-0 flex-1"
                              >
                                {chat.peerDisplayName}
                              </p>
                              <span className="text-[11px] text-ink-muted tabular-nums shrink-0">
                                {chat.lastMessageAt ? formatCallDate(chat.lastMessageAt) : ''}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-2 mt-0.5">
                              <p className="text-xs text-ink-muted truncate flex items-center gap-1.5">
                                {chat.typingUid &&
                                chat.typingUid !== myUid &&
                                chat.typingAt &&
                                typingTick - chat.typingAt < 6500 ? (
                                  <span className="text-accent-hover font-semibold truncate">
                                    {localeStr.typing}
                                  </span>
                                ) : (
                                  <>
                                    {chat.lastSenderUid === myUid &&
                                      (chat.lastMessageStatus === 'read' ? (
                                        <CheckCheck className="w-3.5 h-3.5 text-[#EF4444] shrink-0" />
                                      ) : chat.lastMessageStatus === 'delivered' ? (
                                        <CheckCheck className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                                      ) : (
                                        <Check className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                                      ))}
                                    <span translate="no" data-no-translate="true" className="notranslate truncate">
                                      {chat.lastMessageText || `@${chat.peerUsername}`}
                                    </span>
                                  </>
                                )}
                              </p>
                              {(chat.unreadCount ?? 0) > 0 && (
                                <span className="w-5 h-5 rounded-full bg-accent-hover text-[#0B141A] text-[10px] font-bold flex items-center justify-center tabular-nums shrink-0">
                                  {chat.unreadCount}
                                </span>
                              )}
                            </div>
                          </div>
                        </button>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              handleCallUser(
                                {
                                  uid: chat.peerUid,
                                  username: chat.peerUsername,
                                  displayName: chat.peerDisplayName,
                                  language: chat.peerLanguage,
                                  personalRoomId: chat.peerPersonalRoomId,
                                  photoURL: chat.peerPhotoURL,
                                },
                                'audio'
                              )
                            }
                            className="w-10 h-10 rounded-full hover:bg-surface-subtle text-accent-hover flex items-center justify-center cursor-pointer"
                            aria-label={`مكالمة صوتية ${chat.peerDisplayName}`}
                            title="مكالمة صوتية"
                          >
                            <Phone className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleCallUser(
                                {
                                  uid: chat.peerUid,
                                  username: chat.peerUsername,
                                  displayName: chat.peerDisplayName,
                                  language: chat.peerLanguage,
                                  personalRoomId: chat.peerPersonalRoomId,
                                  photoURL: chat.peerPhotoURL,
                                },
                                'video'
                              )
                            }
                            className="w-10 h-10 rounded-full hover:bg-surface-subtle text-accent-hover flex items-center justify-center cursor-pointer"
                            aria-label={`مكالمة فيديو ${chat.peerDisplayName}`}
                            title="مكالمة فيديو"
                          >
                            <Video className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}

                {/* Dedicated Calls History Tab ("Calls") */}
                {activeTab === 'calls' &&
                  groupedCalls.map((group) => {
                    const latest = group.latest;
                    const isMissed = isCallRecordMissed(latest) || latest.outcome === 'missed';
                    const avatarSrc = resolveAvatarUrl(group.peerPhotoURL);
                    const durationMins = Math.max(1, Math.round((latest.durationSec || 0) / 60));
                    const durationLabel = latest.durationSec >= 60 ? `${durationMins} د` : `${Math.max(0, Math.round(latest.durationSec || 0))} ث`;
                    return (
                      <div
                        key={group.key}
                        onClick={() => setSelectedGroup(group)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedGroup(group);
                          }
                        }}
                        className="w-full rounded-2xl bg-[#182329] hover:bg-[#1E2B32] border border-white/5 px-4 py-3.5 flex items-center gap-3.5 transition-colors text-right cursor-pointer shadow-sm"
                      >
                        <div className="w-12 h-12 rounded-full overflow-hidden bg-[#223039] flex items-center justify-center shrink-0">
                          {avatarSrc ? (
                            <img
                              src={avatarSrc}
                              alt={group.peerName}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <span className="text-base font-bold text-ink">
                              {group.peerName.slice(0, 1).toUpperCase()}
                            </span>
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 min-w-0">
                            <p dir="auto" className="text-[16px] font-bold text-ink truncate text-right min-w-0">
                              {group.peerName}
                            </p>
                            {group.totalCount > 1 && (
                              <span className="text-[11px] font-mono bg-white/10 px-1.5 py-0.5 rounded-full text-ink-muted shrink-0">
                                ({group.totalCount})
                              </span>
                            )}
                          </div>
                          <p
                            className={`text-xs truncate flex items-center gap-1.5 mt-1 ${
                              isMissed ? 'text-[#EF4444]' : 'text-ink-muted'
                            }`}
                          >
                            {isMissed ? (
                              <PhoneMissed className="w-3.5 h-3.5 text-[#EF4444] shrink-0" />
                            ) : latest.mode === 'video' ? (
                              <PhoneCall className="w-3.5 h-3.5 text-[#25D366] shrink-0" />
                            ) : (
                              <PhoneCall className="w-3.5 h-3.5 text-[#25D366] shrink-0" />
                            )}
                            <span className="truncate">
                              {isMissed
                                ? 'مكالمة فائتة'
                                : latest.mode === 'video'
                                ? `مكالمة فيديو (${durationLabel})`
                                : `مكالمة صوتية (${durationLabel})`}
                            </span>
                          </p>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <span className="text-[11px] text-ink-muted tabular-nums whitespace-nowrap">
                            {formatArabicCallTime(latest.startedAt)}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (group.peerUid) {
                                handleCallUser(
                                  {
                                    uid: group.peerUid,
                                    username: group.peerUsername || '',
                                    displayName: group.peerName,
                                    photoURL: group.peerPhotoURL,
                                  },
                                  latest.mode === 'video' ? 'video' : 'audio'
                                );
                              } else {
                                handleJoinRoom(undefined, latest.roomId, latest.mode === 'video' ? 'video' : 'audio');
                              }
                            }}
                            className={`w-10 h-10 rounded-full flex items-center justify-center transition-transform active:scale-95 cursor-pointer shrink-0 ${
                              isMissed
                                ? 'bg-[#EF4444]/15 hover:bg-[#EF4444]/25 text-[#EF4444]'
                                : 'bg-[#00A884]/15 hover:bg-[#00A884]/25 text-[#25D366]'
                            }`}
                            title="إعادة الاتصال"
                            aria-label="إعادة الاتصال"
                          >
                            {isMissed ? (
                              <Phone className="w-4 h-4" />
                            ) : latest.mode === 'video' ? (
                              <Video className="w-4 h-4" />
                            ) : (
                              <Phone className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })}

                {/* Helpful Empty State when no chats/calls yet */}
                {deduplicatedChats.length === 0 && groupedCalls.length === 0 && (
                  <div className="px-6 py-12 text-center space-y-3">
                    <div className="w-14 h-14 rounded-full bg-surface-subtle mx-auto flex items-center justify-center text-accent-hover">
                      <Phone className="w-6 h-6" />
                    </div>
                    <div className="space-y-1">
                      <p className="text-sm font-semibold text-ink">لا توجد مكالمات أو محادثات بعد</p>
                      <p className="text-xs text-ink-muted leading-relaxed max-w-xs mx-auto">
                        اضغط الزر الأخضر بالأسفل لبدء مكالمة فيديو أو صوت مترجمة، أو ابحث بالمعرّف في الأعلى.
                      </p>
                    </div>
                    <div className="flex items-center justify-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleStartNewCall('video')}
                        className="h-10 px-4 rounded-full bg-accent-hover hover:bg-accent text-[#0B141A] text-xs font-bold cursor-pointer"
                      >
                        مكالمة فيديو جديدة
                      </button>
                      <button
                        type="button"
                        onClick={handleStartSoloBooth}
                        className="h-10 px-4 rounded-full bg-surface-subtle hover:bg-hairline text-ink text-xs font-medium cursor-pointer"
                      >
                        جرّب المترجم الفوري
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Floating Action Buttons (bottom-left in RTL, exact Screenshot 1 placement) */}
        <div className="absolute left-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-20 flex flex-col items-center gap-3">
          <button
            type="button"
            onClick={handleStartSoloBooth}
            className="w-11 h-11 rounded-xl bg-surface-subtle hover:bg-hairline border border-white/10 shadow-xl flex items-center justify-center text-accent-hover transition-transform active:scale-95 cursor-pointer"
            aria-label="المترجم الفوري"
            title="المترجم الفوري"
          >
            <Headphones className="w-5 h-5" />
          </button>

          <div className="relative">
            {fabBirdsBurstId !== null && (
              <div
                key={fabBirdsBurstId}
                aria-hidden="true"
                className="pointer-events-none fixed inset-0 z-50 overflow-hidden"
              >
                {[
                  { tx: '36vw', ty: '-72vh', rot: '-20deg', delay: '0ms', dur: '1900ms', sc: 1.15, flip: false },
                  { tx: '64vw', ty: '-54vh', rot: '14deg', delay: '50ms', dur: '2050ms', sc: 0.95, flip: false },
                  { tx: '18vw', ty: '-84vh', rot: '-32deg', delay: '90ms', dur: '1800ms', sc: 1.05, flip: false },
                  { tx: '82vw', ty: '-36vh', rot: '22deg', delay: '30ms', dur: '2100ms', sc: 0.9, flip: false },
                  { tx: '48vw', ty: '-80vh', rot: '-12deg', delay: '120ms', dur: '1950ms', sc: 1.2, flip: false },
                  { tx: '72vw', ty: '-70vh', rot: '8deg', delay: '70ms', dur: '2000ms', sc: 1.0, flip: false },
                  { tx: '24vw', ty: '-48vh', rot: '-26deg', delay: '140ms', dur: '1750ms', sc: 0.88, flip: false },
                  { tx: '56vw', ty: '-32vh', rot: '18deg', delay: '160ms', dur: '1850ms', sc: 0.92, flip: false },
                  { tx: '90vw', ty: '-62vh', rot: '26deg', delay: '110ms', dur: '2150ms', sc: 1.08, flip: false },
                  { tx: '10vw', ty: '-66vh', rot: '-38deg', delay: '60ms', dur: '1900ms', sc: 0.96, flip: true },
                  { tx: '42vw', ty: '-60vh', rot: '-8deg', delay: '180ms', dur: '2050ms', sc: 0.85, flip: false },
                  { tx: '66vw', ty: '-84vh', rot: '10deg', delay: '200ms', dur: '2100ms', sc: 1.02, flip: false },
                ].map((p, idx) => (
                  <span
                    key={idx}
                    style={
                      {
                        left: '34px',
                        bottom: '92px',
                        '--tx': p.tx,
                        '--ty': p.ty,
                        '--rot': p.rot,
                        '--dur': p.dur,
                        '--sc': p.sc,
                        animationDelay: p.delay,
                      } as CSSProperties
                    }
                    className="fixed select-none fab-bird-particle"
                  >
                    <span
                      className="fab-bird-flap"
                      style={{
                        animationDelay: `${(idx * 45) % 210}ms`,
                        transform: p.flip ? 'scaleX(-1)' : undefined,
                      }}
                    >
                      <svg
                        width="38"
                        height="30"
                        viewBox="0 0 42 32"
                        fill="none"
                        className="drop-shadow-[0_4px_10px_rgba(37,211,102,0.55)]"
                      >
                        {/* Long tail feathers */}
                        <path d="M12 20L1 27L6 18L2 22L10 17Z" fill="#15803D" />
                        {/* Upper raised wing */}
                        <path d="M18 14C16 6 9 2 4 3C8 8 11 13 15 16Z" fill="#0F766E" />
                        {/* Body */}
                        <path
                          d="M11 19C13 12 20 8 28 10C32 11 34 14 33 18C31 23 24 25 16 23C13 22 11 21 11 19Z"
                          fill="#4ADE80"
                        />
                        {/* Lower inner wing detail */}
                        <path d="M16 18C18 13 23 11 27 14C24 18 19 20 16 18Z" fill="#16A34A" />
                        {/* Red parakeet beak */}
                        <path d="M33 12C36 12 38 14 36 17C35 16 33.5 15.5 32.5 15Z" fill="#EF4444" />
                        {/* Eye */}
                        <circle cx="29.5" cy="13" r="1.4" fill="#0B141A" />
                        <circle cx="30" cy="12.5" r="0.45" fill="#FFFFFF" />
                      </svg>
                    </span>
                  </span>
                ))}
              </div>
            )}
            <button
              type="button"
              onClick={() => {
                const burstId = Date.now();
                setFabBirdsBurstId(burstId);
                playBirdChirp();
                window.setTimeout(() => {
                  setFabBirdsBurstId((prev) => (prev === burstId ? null : prev));
                }, 2350);
              }}
              className="w-14 h-14 rounded-2xl bg-[#25D366] hover:bg-[#00A884] text-[#0B141A] shadow-2xl flex items-center justify-center transition-transform active:scale-90 cursor-pointer"
              aria-label="إطلاق الطيور الخضراء"
              title="اضغط لصوت العصفور"
            >
              <MessageSquarePlus className="w-6 h-6" />
            </button>
          </div>
        </div>

        {/* Fixed 5-Tab Bottom Navigation Bar */}
        <nav
          aria-label="التنقل الرئيسي"
          className="min-h-16 pb-[env(safe-area-inset-bottom)] bg-canvas border-t border-hairline grid grid-cols-5 items-center px-1 shrink-0 z-20"
        >
          {(
            [
              {
                id: 'chats',
                label: localeStr.chats,
                icon: MessageSquareText,
                badge: chatsUnreadCount || undefined,
              },
              {
                id: 'updates',
                label: localeStr.updates,
                icon: Disc,
                dot: true,
              },
              { id: 'people', label: localeStr.friends, icon: Users },
              {
                id: 'games',
                label: localeStr.games,
                icon: Gamepad2,
              },
              {
                id: 'calls',
                label: localeStr.calls,
                icon: Phone,
                badge: missedCallsBadge || undefined,
                badgeClassName: 'bg-[#EF4444] text-white',
              },
            ] as {
              id: MainTab;
              label: string;
              icon: typeof MessageSquareText;
              badge?: number;
              dot?: boolean;
            }[]
          ).map((tab: any) => {
            const Icon = tab.icon;
            const active =
              activeTab === tab.id ||
              ((activeTab === 'settings' ||
                activeTab === 'myprofile' ||
                activeTab === 'directChat' ||
                activeTab === 'peerProfile') &&
                tab.id === 'chats') ||
              (activeTab === 'blueprint' && tab.id === 'updates');
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => navigateToTab(tab.id)}
                className="flex flex-col items-center justify-center gap-1 py-1.5 cursor-pointer min-h-[48px] active:scale-95 transition-transform"
              >
                <span
                  className={`relative px-2.5 sm:px-3 py-1 rounded-full transition-colors ${
                    active ? 'bg-accent-soft text-accent-hover' : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  {tab.badge ? (
                    <span className={`absolute -top-1 left-1 min-w-[17px] h-[17px] px-1 rounded-full text-[10px] font-bold flex items-center justify-center tabular-nums ${tab.badgeClassName || 'bg-accent-hover text-[#0B141A]'}`}>
                      {Math.min(99, tab.badge)}
                    </span>
                  ) : tab.dot ? (
                    <span
                      className="absolute top-0.5 left-2.5 w-2.5 h-2.5 rounded-full bg-accent-hover ring-2 ring-canvas"
                      aria-hidden="true"
                    />
                  ) : null}
                </span>
                <span
                  className={`text-[11px] font-semibold tracking-tight whitespace-nowrap ${
                    active ? 'text-ink' : 'text-ink-muted'
                  }`}
                >
                  {tab.label}
                </span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* LEFT COLUMN (in RTL) / Desktop Main Workspace + Mobile Detail Views */}
      <main
        className={`flex-1 min-w-0 h-full overflow-y-auto bg-surface ${
          isMobileDetailView ? 'block' : 'hidden lg:block'
        }`}
      >
        {activeTab === 'myprofile' ? (
          <MyProfileView
            profile={profile}
            account={account}
            cloudPhone={phone}
            onBack={() => navigateToTab('chats')}
            onUpdateLocalProfile={updateProfile}
            onSaveCloudAccount={saveAccountUpdates}
            onSignInGoogle={signInWithGoogle}
            onToast={showToast}
          />
        ) : activeTab === 'directChat' && activePeer ? (
          <DirectChatView
            chatId={activeChatId}
            cloudChatExists={Boolean(account)}
            currentUid={account?.uid || 'guest_local'}
            currentName={account?.displayName || profile.name}
            currentLang={profile.language}
            peer={activePeer}
            contacts={contacts}
            recentChats={directChats}
            peerTyping={activePeerTyping}
            canSyncCloud={Boolean(account)}
            onBack={() => navigateToTab('chats')}
            onOpenPeerProfile={() => setActiveTab('peerProfile')}
            onStartAudioCall={() => handleCallUser(activePeer, 'audio')}
            onStartVideoCall={() => handleCallUser(activePeer, 'video')}
            onJoinGameRoom={handleJoinGameRoom}
            onToast={showToast}
          />
        ) : activeTab === 'peerProfile' && activePeer ? (
          <PeerProfileView
            chatId={activeChatId}
            currentUid={account?.uid}
            peer={activePeer}
            isSavedContact={Boolean(contacts.some((c) => c.contactUid === activePeer.uid))}
            pendingOutgoingRequest={outgoingFriendRequests.some(
              (r) => r.toUid === activePeer.uid && r.status === 'pending'
            )}
            incomingRequestFromPeer={
              incomingFriendRequests.find(
                (r) => r.fromUid === activePeer.uid && r.status === 'pending'
              ) || null
            }
            onBackToChat={() => setActiveTab('directChat')}
            onStartAudioCall={() => handleCallUser(activePeer, 'audio')}
            onStartVideoCall={() => handleCallUser(activePeer, 'video')}
            onSaveContact={async () => {
              const outcome = await sendFriendRequest(activePeer);
              showToast(
                outcome === 'accepted'
                  ? `أصبحتما صديقين مع ${activePeer.displayName}`
                  : `تم إرسال طلب صداقة إلى ${activePeer.displayName}`
              );
            }}
            onAcceptIncomingRequest={async () => {
              const req = incomingFriendRequests.find(
                (r) => r.fromUid === activePeer.uid && r.status === 'pending'
              );
              if (req) {
                await acceptFriendRequest(req);
                showToast(`أصبحتما صديقين مع ${activePeer.displayName}`);
              }
            }}
            onRemoveContact={async () => {
              await removeFriend(activePeer.uid);
              showToast('تمت إزالة الصديق');
            }}
            onToast={showToast}
          />
        ) : activeTab === 'games' ? (
          <GamesHubView
            userUid={account?.uid || ''}
            userName={account?.displayName || profile.name}
            isSignedIn={Boolean(account)}
            contacts={contacts}
            initialRoomCode={pendingGameRoomCode}
            onClearInitialRoomCode={() => setPendingGameRoomCode(null)}
            onSignIn={signInWithGoogle}
            onInviteFriend={handleInviteFriendToGame}
            onToast={showToast}
            onBack={() => navigateToTab('chats')}
          />
        ) : activeTab === 'settings' ? (
          <WhatsAppSettingsView
            profile={profile}
            account={account}
            accountEmail={user?.email}
            onBack={() => navigateToTab('chats')}
            onOpenProfileModal={() => setProfileOpen(true)}
            onOpenMyProfile={() => navigateToTab('myprofile')}
            onOpenNetworkSettings={() => setNetworkOpen(true)}
            onOpenAppMenu={() => setAppMenuOpen(true)}
            onOpenShareModal={() => setShareOpen(true)}
            onOpenBlueprint={() => navigateToTab('blueprint')}
            onOpenPeopleSearch={() => navigateToTab('people')}
            onOpenAdminDashboard={() => setAdminOpen(true)}
            onUpdateProfile={updateProfile}
            onSignInGoogle={signInWithGoogle}
            onSignOut={signOutUser}
            onToast={showToast}
          />
        ) : activeTab === 'blueprint' ? (
          <div className="min-h-full bg-canvas">
            <div className="px-5 pt-4 flex items-center gap-3 border-b border-hairline pb-3">
              <button
                type="button"
                onClick={() => navigateToTab('chats')}
                className="w-10 h-10 rounded-full hover:bg-surface-subtle flex items-center justify-center text-ink cursor-pointer"
                aria-label="رجوع"
              >
                <ArrowRight className="w-5 h-5" />
              </button>
              <span className="text-sm font-semibold">معمارية النظام</span>
            </div>
            <div dir="ltr">
              <ArchitectureBlueprint />
            </div>
          </div>
        ) : activeTab === 'people' ? (
          <ContactsView
            onOpenProfile={() => navigateToTab('myprofile')}
            onCallUser={handleCallUser}
            onOpenChat={(target) => openDirectChat(target)}
            onOpenPeerProfile={(target) => openPeerProfile(target)}
            onToast={showToast}
          />
        ) : activePeer ? (
          <DirectChatView
            chatId={activeChatId}
            cloudChatExists={Boolean(account)}
            currentUid={account?.uid || 'guest_local'}
            currentName={account?.displayName || profile.name}
            currentLang={profile.language}
            peer={activePeer}
            contacts={contacts}
            peerTyping={activePeerTyping}
            canSyncCloud={Boolean(account)}
            onBack={() => setActivePeer(null)}
            onOpenPeerProfile={() => setActiveTab('peerProfile')}
            onStartAudioCall={() => handleCallUser(activePeer, 'audio')}
            onStartVideoCall={() => handleCallUser(activePeer, 'video')}
            onJoinGameRoom={handleJoinGameRoom}
            onToast={showToast}
          />
        ) : (
          /* Desktop WhatsApp Web Workspace Stage */
          <div className="min-h-full wa-doodle-bg flex flex-col justify-center p-8 xl:p-12">
            <div className="max-w-3xl mx-auto w-full space-y-6">
              {/* Language Pair & Quick Toolbar */}
              <div className="p-6 rounded-3xl bg-surface/95 backdrop-blur-md border border-hairline space-y-5 shadow-2xl">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-1">
                    <h1 className="text-2xl font-bold tracking-tight text-ink">
                      مكالمات صوت وفيديو مع ترجمة فورية
                    </h1>
                    <p className="text-xs sm:text-sm text-ink-muted leading-relaxed">
                      تحدّث بلغتك الطبيعية بينما يراك الطرف الآخر عبر WebRTC ويسمع كلماتك مترجمة لحظياً.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setAppMenuOpen(true)}
                      className="h-10 px-4 rounded-full bg-surface-subtle hover:bg-hairline border border-hairline text-xs font-semibold text-ink inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5 text-accent-hover" />
                      <span>تطبيق Android APK</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShareOpen(true)}
                      className="h-10 px-4 rounded-full bg-accent-hover hover:bg-accent text-[#0B141A] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>مشاركة</span>
                    </button>
                  </div>
                </div>

                {/* Language selector row */}
                <div className="flex flex-wrap items-center gap-2.5 pt-4 border-t border-hairline">
                  <label className="flex items-center gap-2 text-xs text-ink-muted">
                    <Languages className="w-4 h-4 text-accent-hover" />
                    <span>أتحدث</span>
                    <select
                      value={profile.language}
                      onChange={(e) => updateProfile({ ...profile, language: e.target.value })}
                      className="h-10 px-3 rounded-xl bg-surface-subtle border border-hairline text-xs font-medium text-ink focus:outline-none focus:ring-2 focus:ring-accent/40"
                    >
                      {SUPPORTED_LANGUAGES.map((l) => (
                        <option key={l.code} value={l.code}>
                          {l.nativeLabel} ({l.label})
                        </option>
                      ))}
                    </select>
                  </label>

                  <button
                    type="button"
                    onClick={handleSwapLanguages}
                    className="w-10 h-10 rounded-xl bg-surface-subtle border border-hairline flex items-center justify-center text-accent-hover hover:bg-hairline transition-colors cursor-pointer"
                    aria-label="تبديل اللغات"
                  >
                    <ArrowLeftRight className="w-4 h-4" />
                  </button>

                  <label className="flex items-center gap-2 text-xs text-ink-muted">
                    <span>ترجمة إلى</span>
                    <select
                      value={profile.targetLanguage}
                      onChange={(e) =>
                        updateProfile({ ...profile, targetLanguage: e.target.value })
                      }
                      className="h-10 px-3 rounded-xl bg-surface-subtle border border-hairline text-xs font-medium text-ink focus:outline-none focus:ring-2 focus:ring-accent/40"
                    >
                      {SUPPORTED_LANGUAGES.map((l) => (
                        <option key={l.code} value={l.code}>
                          {l.nativeLabel} ({l.label})
                        </option>
                      ))}
                    </select>
                  </label>

                  <button
                    type="button"
                    onClick={() => navigateToTab('settings')}
                    className="mr-auto text-xs font-medium text-accent-hover hover:underline cursor-pointer"
                  >
                    إعدادات الحساب والشبكة ←
                  </button>
                </div>

                {/* 3 Primary Launch Cards */}
                <div className="grid grid-cols-3 gap-3.5 pt-2">
                  <button
                    type="button"
                    onClick={() => handleStartNewCall('video')}
                    className="p-4 rounded-2xl bg-accent-hover hover:bg-accent text-[#0B141A] text-right transition-colors cursor-pointer flex flex-col justify-between min-h-[120px]"
                  >
                    <Video className="w-5 h-5" />
                    <div>
                      <p className="text-sm font-bold">مكالمة فيديو</p>
                      <p className="text-[11px] opacity-80 mt-0.5">
                        فيديو ثنائي الاتجاه + ترجمة فورية
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleStartNewCall('audio')}
                    className="p-4 rounded-2xl bg-surface-subtle hover:bg-hairline border border-hairline text-ink text-right transition-colors cursor-pointer flex flex-col justify-between min-h-[120px]"
                  >
                    <Phone className="w-5 h-5 text-accent-hover" />
                    <div>
                      <p className="text-sm font-bold">مكالمة صوتية</p>
                      <p className="text-[11px] text-ink-muted mt-0.5">
                        صوت نقي مع خفض ذكي للصوت الأصلي
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={handleStartSoloBooth}
                    className="p-4 rounded-2xl bg-surface-subtle hover:bg-hairline border border-hairline text-ink text-right transition-colors cursor-pointer flex flex-col justify-between min-h-[120px]"
                  >
                    <Headphones className="w-5 h-5 text-accent-hover" />
                    <div>
                      <p className="text-sm font-bold">المترجم الفوري</p>
                      <p className="text-[11px] text-ink-muted mt-0.5">
                        جرّب {sourceInfo.nativeLabel} ← {targetInfo.nativeLabel}
                      </p>
                    </div>
                  </button>
                </div>

                {/* Join Room Code Bar */}
                <form
                  onSubmit={(e) => handleJoinRoom(e)}
                  className="pt-4 border-t border-hairline flex items-center gap-2.5"
                >
                  <input
                    type="text"
                    dir="ltr"
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    placeholder="أدخل كود الغرفة مثل K7M-9P2"
                    maxLength={16}
                    className="flex-1 h-11 px-4 rounded-xl bg-canvas border border-hairline font-mono text-sm text-ink placeholder:text-ink-muted/60 focus:outline-none focus:ring-2 focus:ring-accent/40 text-right"
                  />
                  <div className="flex items-center gap-1 p-1 rounded-xl bg-canvas border border-hairline">
                    <button
                      type="button"
                      onClick={() => setJoinMode('video')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                        joinMode === 'video'
                          ? 'bg-accent-soft text-accent-hover'
                          : 'text-ink-muted hover:text-ink'
                      }`}
                    >
                      فيديو
                    </button>
                    <button
                      type="button"
                      onClick={() => setJoinMode('audio')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                        joinMode === 'audio'
                          ? 'bg-accent-soft text-accent-hover'
                          : 'text-ink-muted hover:text-ink'
                      }`}
                    >
                      صوت
                    </button>
                  </div>
                  <button
                    type="submit"
                    className="h-11 px-5 rounded-xl bg-accent-hover hover:bg-accent text-[#0B141A] text-xs font-bold cursor-pointer shrink-0"
                  >
                    انضمام للغرفة
                  </button>
                </form>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Modals & Drawers */}
      {newCallSheetOpen && (
        <NewCallSheet
          initialRoomCode={joinCode}
          currentUid={account?.uid || ''}
          currentName={account?.displayName || profile.name}
          onStartNewCall={handleStartNewCall}
          onStartSoloBooth={handleStartSoloBooth}
          onJoinRoom={(code, mode) => handleJoinRoom(undefined, code, mode)}
          onCallUser={(target, mode) => void handleCallUser(target, mode)}
          onToast={showToast}
          onClose={() => setNewCallSheetOpen(false)}
        />
      )}

      {selectedRecord && (
        <HistoryDetailModal
          record={selectedRecord}
          onClose={() => setSelectedRecord(null)}
          onDelete={handleDeleteHistory}
          onRedial={(room, mode) => {
            if (mode === 'solo') {
              handleStartSoloBooth();
            } else {
              handleJoinRoom(undefined, room, mode);
            }
          }}
          onSummarySaved={handleSummarySaved}
        />
      )}

      {selectedGroup && (
        <HistoryDetailModal
          group={selectedGroup}
          onClose={() => setSelectedGroup(null)}
          onDelete={handleDeleteHistory}
          onRedial={(room, mode) => {
            if (mode === 'solo') {
              handleStartSoloBooth();
            } else {
              handleJoinRoom(undefined, room, mode);
            }
          }}
          onSummarySaved={handleSummarySaved}
          onCallUser={(peer, mode) => handleCallUser(peer, mode)}
        />
      )}

      {incomingInvite && (
        <IncomingCallBanner
          invite={incomingInvite}
          onAccept={handleAcceptIncomingInvite}
          onDecline={() => dismissIncomingInvite('declined')}
        />
      )}

      {adminOpen && (
        <div className="fixed inset-0 z-[90] bg-[#0B141A] overflow-y-auto">
          <AdminDashboardView
            currentEmail={user?.email}
            onBack={() => setAdminOpen(false)}
            onToast={showToast}
          />
        </div>
      )}

      {showSplash && <BirdSplashScreen onDone={() => setShowSplash(false)} />}

      {profileOpen && (
        <ProfileModal
          profile={profile}
          account={account}
          onSaveLocal={updateProfile}
          onSaveCloud={saveAccountUpdates}
          onSignInGoogle={signInWithGoogle}
          onSignOut={signOutUser}
          onClose={() => setProfileOpen(false)}
        />
      )}

      {networkOpen && (
        <NetworkSettingsDrawer
          settings={networkSettings}
          isSignedIn={Boolean(account)}
          onSave={updateNetworkSettings}
          onClose={() => setNetworkOpen(false)}
        />
      )}

      {appMenuOpen && (
        <AppMenuDrawer
          account={account}
          onOpenShareModal={() => setShareOpen(true)}
          onClose={() => setAppMenuOpen(false)}
          onToast={showToast}
        />
      )}

      {shareOpen && (
        <ShareAppModal
          account={account}
          onSendFriendRequest={sendFriendRequest}
          onOpenChat={openDirectChat}
          onClose={() => setShareOpen(false)}
          onToast={showToast}
        />
      )}

      {storyCameraOpen && (
        <StoryCameraModal
          currentUserName={account?.displayName || profile.name}
          currentUserUid={account?.uid || 'guest_local'}
          currentUserAvatar={account?.photoURL || ''}
          onPublishStory={(mediaUrl, mediaType, caption) => {
            addStory({
              ownerUid: account?.uid || 'guest_local',
              ownerName: account?.displayName || profile.name,
              ownerAvatar: account?.photoURL || '',
              mediaUrl,
              mediaType,
              caption,
            });
            setStories(loadStories());
          }}
          onClose={() => setStoryCameraOpen(false)}
          onToast={showToast}
        />
      )}

      {storyViewerOpen && (
        <StoryViewerModal
          stories={stories}
          initialOwnerUid={activeStoryOwnerUid || stories[0]?.ownerUid || ''}
          currentUserId={account?.uid || 'guest_local'}
          currentUserName={account?.displayName || profile.name}
          onQuickReply={(ownerUid, ownerName, text) => {
            const myUid = account?.uid || 'guest_local';
            const myName = account?.displayName || profile.name;
            const contactMatch = contacts.find((c) => c.contactUid === ownerUid);
            const peerUsername =
              contactMatch?.username || ownerName.toLowerCase().replace(/[^a-z0-9_]/g, '_') || 'user';
            const cId = deriveDirectChatId(myUid, ownerUid);
            void sendDirectMessage({
              chatId: cId,
              senderUid: myUid,
              senderName: myName,
              peerUid: ownerUid,
              peerUsername,
              peerDisplayName: contactMatch?.displayName || ownerName,
              peerPhotoURL: contactMatch?.photoURL || '',
              kind: 'text',
              text: `رد على الحالة: ${text}`,
              canSyncCloud: Boolean(account && !ownerUid.startsWith('uid_m')),
            });
            openDirectChat({
              uid: ownerUid,
              username: peerUsername,
              displayName: contactMatch?.displayName || ownerName,
              photoURL: contactMatch?.photoURL || '',
              language: contactMatch?.language || 'ar',
              personalRoomId: contactMatch?.personalRoomId || '',
            });
            showToast('تم إرسال الرد على الحالة في المحادثة');
          }}
          onDeleteStory={(storyId) => {
            setStories(deleteStory(storyId));
          }}
          onClose={() => {
            setStoryViewerOpen(false);
            setStories(loadStories());
          }}
          onToast={showToast}
        />
      )}

      {toast && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-[80] px-4 py-2.5 rounded-xl bg-surface-subtle text-ink border border-hairline text-xs font-medium shadow-2xl">
          {toast}
        </div>
      )}
    </div>
  );
}
