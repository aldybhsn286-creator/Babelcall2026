import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { FirebaseAuthentication } from '@capacitor-firebase/authentication';
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithCredential,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  User,
} from 'firebase/auth';
import { collection, doc, limit, onSnapshot, query, serverTimestamp, updateDoc, where } from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  CallInviteRecord,
  CloudUserProfile,
  deleteContact,
  deleteFriendRequest,
  FriendRequestRecord,
  getOrCreateUserProfile,
  getPrivateAccountPhone,
  listContacts,
  lookupPeerProfile,
  registerEmailIndex,
  respondToFriendRequest,
  saveContact,
  SavedContactRecord,
  sendFriendRequest as sendFriendRequestDoc,
  updateCallInviteStatus,
  updatePrivateAccountPhone,
  updateUserProfileAndHandle,
  UsernameHandleRecord,
} from '../lib/userService';
import { BABELCALL_TYPING_EVENT, subscribeUserDirectChats } from '../lib/chatService';
import {
  AboutAudience,
  DirectChatSummary,
  DuckMode,
  PeerProfileInfo,
  PresetVoice,
} from '../shared/types';
import { loadProfile } from '../utils/storage';
import { loadLocalDirectChats, loadLocalProfileExtras } from '../utils/chatStorage';
import {
  initCapacitorPushNotifications,
  isChatCurrentlyVisible,
  playCallRingtone,
  playMessageChime,
  showPushNotification,
  stopCallRingtone,
} from '../utils/notifications';

interface AccountUpdatesInput {
  username: string;
  displayName: string;
  bio: string;
  photoURL?: string;
  coverURL?: string;
  aboutDuration?: string;
  aboutAudience?: AboutAudience;
  links?: string;
  phone?: string;
  language: string;
  targetLanguage: string;
  voice: PresetVoice;
  duckMode: DuckMode;
}

export interface FriendTargetInput {
  uid: string;
  username: string;
  displayName: string;
  language?: string;
  personalRoomId?: string;
  photoURL?: string;
}

interface AuthContextValue {
  authReady: boolean;
  user: User | null;
  account: CloudUserProfile | null;
  phone: string;
  accountLoading: boolean;
  authError: string | null;
  contacts: SavedContactRecord[];
  directChats: DirectChatSummary[];
  incomingInvite: CallInviteRecord | null;
  incomingFriendRequests: FriendRequestRecord[];
  outgoingFriendRequests: FriendRequestRecord[];
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  saveAccountUpdates: (updates: AccountUpdatesInput) => Promise<CloudUserProfile>;
  addFriend: (target: UsernameHandleRecord | PeerProfileInfo | FriendTargetInput) => Promise<void>;
  sendFriendRequest: (
    target: UsernameHandleRecord | PeerProfileInfo | FriendTargetInput
  ) => Promise<'pending' | 'accepted'>;
  acceptFriendRequest: (req: FriendRequestRecord) => Promise<void>;
  declineFriendRequest: (req: FriendRequestRecord) => Promise<void>;
  removeFriend: (contactUid: string) => Promise<void>;
  dismissIncomingInvite: (status: 'accepted' | 'declined') => Promise<void>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const formatAuthError = (err: unknown): string => {
  const code = (err as { code?: string })?.code || '';
  const message = err instanceof Error ? err.message : String(err || '');
  if (code === 'auth/unauthorized-domain') {
    return 'النطاق غير مصرح به في Firebase Auth (auth/unauthorized-domain). أضف localhost ضمن Authorized domains في Firebase Console.';
  }
  if (code === 'auth/network-request-failed') {
    return 'تعذر الاتصال بخدمة جوجل. تحقق من الإنترنت وحاول مرة أخرى (auth/network-request-failed).';
  }
  if (code === 'auth/operation-not-supported-in-this-environment') {
    return 'تسجيل الدخول داخل متصفح التطبيق غير مدعوم في هذه البيئة (auth/operation-not-supported-in-this-environment).';
  }
  if (message.includes('CREDENTIAL_NOT_AVAILABLE') || message.includes('reauth failed') || message.includes('[16]')) {
    return 'لم يتم العثور على حساب Google متوافق أو بصمة SHA-1 غير مضافة في Firebase Console. انسخ SHA-1 من ملخص GitHub Actions وأضفه في إعدادات تطبيق أندرويد بـ Firebase.';
  }
  if (message.toLowerCase().includes('missing initial state')) {
    return 'متصفح التطبيق الداخلي (WebView) فقد جلسة التحقق أثناء التحويل.';
  }
  if (message.toLowerCase().includes('invalid') && message.toLowerCase().includes('action')) {
    return 'رابط التحقق غير صالح داخل WebView (The requested action is invalid).';
  }
  if (code) {
    return `تعذر تسجيل الدخول بحساب جوجل (${code}): ${message}`;
  }
  return message || 'تعذر إكمال تسجيل الدخول بجوجل داخل تطبيق أندرويد.';
};

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [account, setAccount] = useState<CloudUserProfile | null>(null);
  const [phone, setPhone] = useState('');
  const [accountLoading, setAccountLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [contacts, setContacts] = useState<SavedContactRecord[]>([]);
  const [directChats, setDirectChats] = useState<DirectChatSummary[]>(() => loadLocalDirectChats());
  const [incomingInvite, setIncomingInvite] = useState<CallInviteRecord | null>(null);
  const [incomingFriendRequests, setIncomingFriendRequests] = useState<FriendRequestRecord[]>([]);
  const [outgoingFriendRequests, setOutgoingFriendRequests] = useState<FriendRequestRecord[]>([]);
  const peerCacheRef = useRef<Map<string, { profile: PeerProfileInfo; fetchedAt: number }>>(new Map());
  const contactsRef = useRef<SavedContactRecord[]>([]);
  const lastNotifiedMsgMapRef = useRef<Map<string, number>>(new Map());
  const chatsInitializedRef = useRef(false);
  const notifiedFriendReqIdsRef = useRef<Set<string>>(new Set());
  const friendReqsInitializedRef = useRef(false);

  useEffect(() => {
    contactsRef.current = contacts;
  }, [contacts]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);

      if (!nextUser) {
        setAccount(null);
        setPhone('');
        setContacts([]);
        setDirectChats(loadLocalDirectChats());
        setIncomingInvite(null);
        setIncomingFriendRequests([]);
        setOutgoingFriendRequests([]);
        return;
      }

      setAccountLoading(true);
      setAuthError(null);
      try {
        const localDefaults = loadProfile();
        const profile = await getOrCreateUserProfile(nextUser, {
          language: localDefaults.language,
          targetLanguage: localDefaults.targetLanguage,
          voice: localDefaults.voice,
          duckMode: localDefaults.duckMode,
        });
        setAccount(profile);
        void registerEmailIndex(nextUser, profile);
        const [saved, savedPhone] = await Promise.all([
          listContacts(nextUser.uid),
          getPrivateAccountPhone(nextUser.uid).catch(() => ''),
        ]);
        setContacts(saved);
        setPhone(savedPhone);
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'تعذر تحميل الملف الشخصي.');
      } finally {
        setAccountLoading(false);
      }
    });
    return unsub;
  }, []);

  // Listen in real time for direct incoming ringing invites addressed to this user
  const uid = user?.emailVerified ? user.uid : undefined;
  useEffect(() => {
    if (!authReady || !uid) {
      setIncomingInvite(null);
      return;
    }

    const invitesPath = 'callInvites';
    const q = query(
      collection(db, invitesPath),
      where('calleeUid', '==', uid),
      where('status', '==', 'ringing'),
      limit(5)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const active = snapshot.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<CallInviteRecord, 'id'>) }))
          .find((inv) => inv.status === 'ringing');
        setIncomingInvite(active ?? null);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, invitesPath);
      }
    );

    return unsubscribe;
  }, [authReady, uid]);

  // Trigger ringtone + push notification for incoming call invites
  useEffect(() => {
    if (!incomingInvite) {
      stopCallRingtone();
      return;
    }
    playCallRingtone();
    if (document.visibilityState === 'hidden' || document.hasFocus() === false) {
      showPushNotification(
        `Incoming ${incomingInvite.mode === 'video' ? 'video' : 'audio'} call`,
        `From ${incomingInvite.callerName} (@${incomingInvite.callerUsername})`,
        {
          dedupKey: `invite:${incomingInvite.id}`,
          tag: `babelcall-invite-${incomingInvite.id}`,
        }
      );
    }
    return () => {
      stopCallRingtone();
    };
  }, [incomingInvite]);

  // Register Capacitor Push Notifications (Android FCM) when running inside native APK
  useEffect(() => {
    if (!authReady || !uid) return;
    void initCapacitorPushNotifications(
      (_fcmToken) => {
        // Token registered for native FCM delivery
      },
      (payload) => {
        if (payload.title || payload.body) {
          playMessageChime();
          const chatId =
            typeof payload.data?.chatId === 'string' ? payload.data.chatId : undefined;
          showPushNotification(payload.title || 'HUMMi', payload.body || 'New message', {
            chatId,
            dedupKey: chatId && payload.body ? `fcm:${chatId}:${payload.body}` : undefined,
          });
        }
      }
    );
  }, [authReady, uid]);

  // Listen in real time for incoming & outgoing friend requests
  useEffect(() => {
    if (!authReady || !uid) {
      friendReqsInitializedRef.current = false;
      notifiedFriendReqIdsRef.current.clear();
      setIncomingFriendRequests([]);
      setOutgoingFriendRequests([]);
      return;
    }

    const reqPath = 'friendRequests';
    const incomingQ = query(
      collection(db, reqPath),
      where('toUid', '==', uid),
      where('status', '==', 'pending'),
      limit(30)
    );
    const outgoingQ = query(
      collection(db, reqPath),
      where('fromUid', '==', uid),
      limit(30)
    );

    const unsubIncoming = onSnapshot(
      incomingQ,
      (snapshot) => {
        const list = snapshot.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<FriendRequestRecord, 'id'>) }))
          .filter((r) => r.status === 'pending');

        if (friendReqsInitializedRef.current) {
          for (const req of list) {
            if (!notifiedFriendReqIdsRef.current.has(req.id)) {
              playMessageChime();
              if (document.visibilityState === 'hidden') {
                showPushNotification(
                  'New friend request',
                  `${req.fromDisplayName} (@${req.fromUsername}) wants to add you`
                );
              }
            }
          }
        }
        for (const req of list) {
          notifiedFriendReqIdsRef.current.add(req.id);
        }
        friendReqsInitializedRef.current = true;
        setIncomingFriendRequests(list);
      },
      (error) => {
        console.warn('Incoming friend requests warning:', error);
      }
    );

    const unsubOutgoing = onSnapshot(
      outgoingQ,
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<FriendRequestRecord, 'id'>),
        }));
        setOutgoingFriendRequests(list);

        // Mutual friendship sync: when the recipient accepts, save them to our contacts automatically
        for (const req of list) {
          if (req.status === 'accepted') {
            const alreadySaved = contactsRef.current.some((c) => c.contactUid === req.toUid);
            if (!alreadySaved) {
              const handleRec: UsernameHandleRecord = {
                uid: req.toUid,
                username: req.toUsername,
                displayName: req.toDisplayName,
                language: req.toLanguage || 'en',
                personalRoomId:
                  req.toPersonalRoomId || `ROOM-${req.toUid.slice(0, 6).toUpperCase()}`,
                photoURL: req.toPhotoURL || '',
              };
              void saveContact(uid, handleRec)
                .then((saved) => {
                  setContacts((prev) =>
                    prev.some((c) => c.contactUid === saved.contactUid)
                      ? prev
                      : [saved, ...prev]
                  );
                  void deleteFriendRequest(req.id).catch(() => {});
                })
                .catch(() => {});
            } else {
              void deleteFriendRequest(req.id).catch(() => {});
            }
          }
        }
      },
      (error) => {
        console.warn('Outgoing friend requests warning:', error);
      }
    );

    return () => {
      unsubIncoming();
      unsubOutgoing();
    };
  }, [authReady, uid]);

  // Listen in real time for 1:1 direct chats involving this user (non-blocking)
  useEffect(() => {
    if (!authReady || !uid) {
      chatsInitializedRef.current = false;
      setDirectChats(loadLocalDirectChats());
      return;
    }

    let disposed = false;

    const buildMergedChats = (
      cloudRows: Awaited<Parameters<Parameters<typeof subscribeUserDirectChats>[1]>[0]>
    ) => {
      const localRows = loadLocalDirectChats();
      const localByChat = new Map(localRows.map((c) => [c.chatId, c]));
      const contactByUid = new Map(contactsRef.current.map((c) => [c.contactUid, c]));

      const enriched: DirectChatSummary[] = cloudRows.map((row) => {
        const knownContact = contactByUid.get(row.peerUid);
        const localMatch = localByChat.get(row.chatId);
        const cached = peerCacheRef.current.get(row.peerUid)?.profile;

        const resolvedName =
          knownContact?.displayName ||
          cached?.displayName ||
          localMatch?.peerDisplayName ||
          'HUMMi User';

        return {
          ...row,
          peerUsername:
            knownContact?.username ||
            cached?.username ||
            localMatch?.peerUsername ||
            row.peerUid.slice(0, 10),
          peerDisplayName: resolvedName,
          peerPhotoURL:
            knownContact?.photoURL || cached?.photoURL || localMatch?.peerPhotoURL || '',
          peerLanguage:
            knownContact?.language || cached?.language || localMatch?.peerLanguage || 'en',
          peerPersonalRoomId:
            knownContact?.personalRoomId ||
            cached?.personalRoomId ||
            localMatch?.peerPersonalRoomId ||
            '',
          peerLastSeen: cached?.lastSeen ?? localMatch?.peerLastSeen,
          peerHideLastSeen: cached?.hideLastSeen ?? localMatch?.peerHideLastSeen,
        };
      });

      const cloudIds = new Set(enriched.map((c) => c.chatId));
      return [
        ...enriched,
        ...localRows.filter((c) => !cloudIds.has(c.chatId) && (c.participantUids || []).includes(uid)),
      ].sort((a, b) => b.lastMessageAt - a.lastMessageAt);
    };

    const unsub = subscribeUserDirectChats(uid, (cloudRows) => {
      const contactByUid = new Map(contactsRef.current.map((c) => [c.contactUid, c]));
      const localByChat = new Map(loadLocalDirectChats().map((c) => [c.chatId, c]));
      const now = Date.now();

      // Immediately push chat list synchronously so new messages show with 0ms lag
      const immediateMerged = buildMergedChats(cloudRows);
      setDirectChats(immediateMerged);

      // Fire chime + push notification whenever recipient is NOT viewing this chat or app is backgrounded
      for (const row of immediateMerged) {
        const prevSeenAt = lastNotifiedMsgMapRef.current.get(row.chatId) ?? 0;
        if (
          chatsInitializedRef.current &&
          row.lastSenderUid !== uid &&
          row.lastMessageAt > prevSeenAt &&
          row.unreadCount &&
          row.unreadCount > 0
        ) {
          if (!isChatCurrentlyVisible(row.chatId)) {
            playMessageChime();
            showPushNotification(row.peerDisplayName, row.lastMessageText || 'New message', {
              chatId: row.chatId,
              dedupKey: `msg:${row.chatId}:${row.lastMessageAt}`,
            });
          }
        }
        lastNotifiedMsgMapRef.current.set(row.chatId, Math.max(prevSeenAt, row.lastMessageAt));
      }
      chatsInitializedRef.current = true;

      // Refresh stale peer profiles & online presence asynchronously in background
      const stalePeers = cloudRows.filter((row) => {
        const entry = peerCacheRef.current.get(row.peerUid);
        return !entry || now - entry.fetchedAt > 20000;
      });
      if (stalePeers.length > 0) {
        void Promise.all(
          stalePeers.map(async (row) => {
            const knownContact = contactByUid.get(row.peerUid);
            const localMatch = localByChat.get(row.chatId);
            const fetched = await lookupPeerProfile(
              row.peerUid,
              knownContact?.username || localMatch?.peerUsername
            );
            if (fetched) {
              peerCacheRef.current.set(row.peerUid, { profile: fetched, fetchedAt: Date.now() });
            }
          })
        ).then(() => {
          if (!disposed) {
            setDirectChats(buildMergedChats(cloudRows));
          }
        });
      }
    });

    const onLocalChatEvent = () => {
      const localRows = loadLocalDirectChats().filter((c) => (c.participantUids || []).includes(uid));
      setDirectChats((prev) => {
        const map = new Map(prev.map((c) => [c.chatId, c]));
        for (const loc of localRows) {
          const existing = map.get(loc.chatId);
          if (!existing || loc.lastMessageAt >= existing.lastMessageAt) {
            map.set(loc.chatId, {
              ...existing,
              ...loc,
              peerLastSeen: existing?.peerLastSeen ?? loc.peerLastSeen,
              peerHideLastSeen: existing?.peerHideLastSeen ?? loc.peerHideLastSeen,
              typingUid: existing?.typingUid ?? loc.typingUid,
              typingAt: existing?.typingAt ?? loc.typingAt,
            });
          }
        }
        return Array.from(map.values()).sort((a, b) => b.lastMessageAt - a.lastMessageAt);
      });
    };

    const onTypingEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<{ chatId?: string; typingUid?: string; typingAt?: number }>).detail;
      if (!detail?.chatId) return;
      setDirectChats((prev) =>
        prev.map((c) =>
          c.chatId === detail.chatId
            ? { ...c, typingUid: detail.typingUid || '', typingAt: detail.typingAt || 0 }
            : c
        )
      );
    };

    window.addEventListener('babelcall:local-chat-update', onLocalChatEvent);
    window.addEventListener(BABELCALL_TYPING_EVENT, onTypingEvent);

    return () => {
      disposed = true;
      window.removeEventListener('babelcall:local-chat-update', onLocalChatEvent);
      window.removeEventListener(BABELCALL_TYPING_EVENT, onTypingEvent);
      unsub();
    };
  }, [authReady, uid]);

  // Presence Heartbeat (numeric epoch ms + privacy hideLastSeen flag)
  useEffect(() => {
    if (!user || !account) return;

    const writePresence = async (offlineOffsetMs = 0) => {
      try {
        const extras = loadLocalProfileExtras();
        await updateDoc(doc(db, 'users', user.uid), {
          lastSeen: Date.now() - offlineOffsetMs,
          hideLastSeen: extras.hideLastSeen,
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Ignore transient offline / network errors
      }
    };

    void writePresence(0);
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        void writePresence(0);
      }
    }, 25000);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void writePresence(0);
      } else {
        void writePresence(60000);
      }
    };

    const handlePageHide = () => {
      void writePresence(60000);
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [user, account]);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    if (Capacitor.isNativePlatform()) {
      try {
        const result = await FirebaseAuthentication.signInWithGoogle();
        const idToken = result.credential?.idToken;
        if (!idToken) {
          setAuthError('لم يصل رمز التحقق من Google (idToken). تأكد من إضافة بصمة SHA-1 في Firebase Console.');
          return;
        }
        const credential = GoogleAuthProvider.credential(idToken);
        await signInWithCredential(auth, credential);
      } catch (err: unknown) {
        const code = (err as { code?: string })?.code || '';
        const msg = err instanceof Error ? err.message : String(err || '');
        if (
          code === 'auth/popup-closed-by-user' ||
          code === 'auth/cancelled-popup-request' ||
          msg.includes('SIGN_IN_CANCELED') ||
          msg.toLowerCase().includes('cancelled by user')
        ) {
          return;
        }
        if (code === 'UNIMPLEMENTED' || msg.includes('not implemented on android')) {
          let diag = '';
          try {
            const bridge = (window as unknown as {
              HummiPrivacyBridge?: { getFirebaseAuthDiag?: () => string };
            }).HummiPrivacyBridge;
            diag = bridge?.getFirebaseAuthDiag?.() || '';
          } catch {
            diag = '';
          }
          setAuthError(
            diag
              ? `إضافة دخول جوجل الأصلي لم تُحمّل (${diag})`
              : formatAuthError(err)
          );
          return;
        }
        setAuthError(formatAuthError(err));
      }
      return;
    }

    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return;
      if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
        try {
          await signInWithRedirect(auth, googleProvider);
          return;
        } catch (redirectErr) {
          setAuthError(formatAuthError(redirectErr));
          return;
        }
      }
      setAuthError(formatAuthError(err));
    }
  }, []);

  const signOutUser = useCallback(async () => {
    if (Capacitor.isNativePlatform()) {
      try {
        await FirebaseAuthentication.signOut();
      } catch {
        // Continue signing out of Firebase JS SDK
      }
    }
    await signOut(auth);
  }, []);

  const saveAccountUpdates = useCallback(
    async (updates: AccountUpdatesInput) => {
      if (!account) {
        throw new Error('سجّل الدخول أولاً لحفظ ملفك الشخصي.');
      }
      const updated = await updateUserProfileAndHandle(account, updates);
      setAccount(updated);
      if (user) {
        void registerEmailIndex(user, updated);
      }
      if (typeof updates.phone === 'string') {
        const savedPhone = await updatePrivateAccountPhone(
          account.uid,
          user?.email || '',
          updates.phone
        );
        setPhone(savedPhone);
      }
      return updated;
    },
    [account, user]
  );

  const addFriend = useCallback(
    async (target: UsernameHandleRecord | PeerProfileInfo | FriendTargetInput) => {
      if (!account) throw new Error('Sign in first to add friends.');
      const handleRecord: UsernameHandleRecord = {
        uid: target.uid,
        username: target.username,
        displayName: target.displayName,
        language: target.language || 'en',
        personalRoomId: target.personalRoomId || `ROOM-${target.uid.slice(0, 6).toUpperCase()}`,
        photoURL: target.photoURL || '',
      };
      const saved = await saveContact(account.uid, handleRecord);
      setContacts((prev) =>
        prev.some((c) => c.contactUid === saved.contactUid)
          ? prev.map((c) => (c.contactUid === saved.contactUid ? saved : c))
          : [saved, ...prev]
      );
    },
    [account]
  );

  const sendFriendRequest = useCallback(
    async (
      target: UsernameHandleRecord | PeerProfileInfo | FriendTargetInput
    ): Promise<'pending' | 'accepted'> => {
      if (!account) throw new Error('Sign in first to send a friend request.');
      const result = await sendFriendRequestDoc(account, target);
      if (result === 'accepted') {
        await addFriend(target);
      }
      return result;
    },
    [account, addFriend]
  );

  const acceptFriendRequest = useCallback(
    async (req: FriendRequestRecord) => {
      if (!account) throw new Error('Sign in first to accept this friend request.');
      setIncomingFriendRequests((prev) => prev.filter((item) => item.id !== req.id));
      await addFriend({
        uid: req.fromUid,
        username: req.fromUsername,
        displayName: req.fromDisplayName,
        language: req.fromLanguage,
        personalRoomId: req.fromPersonalRoomId,
        photoURL: req.fromPhotoURL,
      });
      await respondToFriendRequest(req.id, 'accepted');
    },
    [account, addFriend]
  );

  const declineFriendRequest = useCallback(
    async (req: FriendRequestRecord) => {
      if (!account) return;
      setIncomingFriendRequests((prev) => prev.filter((item) => item.id !== req.id));
      await respondToFriendRequest(req.id, 'declined');
    },
    [account]
  );

  const removeFriend = useCallback(
    async (contactUid: string) => {
      if (!account) return;
      await deleteContact(account.uid, contactUid);
      setContacts((prev) => prev.filter((c) => c.contactUid !== contactUid));
    },
    [account]
  );

  const dismissIncomingInvite = useCallback(
    async (status: 'accepted' | 'declined') => {
      if (!incomingInvite) return;
      const targetId = incomingInvite.id;
      setIncomingInvite(null);
      await updateCallInviteStatus(targetId, status);
    },
    [incomingInvite]
  );

  return (
    <AuthContext.Provider
      value={{
        authReady,
        user,
        account,
        phone,
        accountLoading,
        authError,
        contacts,
        directChats,
        incomingInvite,
        incomingFriendRequests,
        outgoingFriendRequests,
        signInWithGoogle,
        signOutUser,
        saveAccountUpdates,
        addFriend,
        sendFriendRequest,
        acceptFriendRequest,
        declineFriendRequest,
        removeFriend,
        dismissIncomingInvite,
        clearAuthError: () => setAuthError(null),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
