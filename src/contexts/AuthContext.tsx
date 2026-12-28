import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  CallInviteRecord,
  CloudUserProfile,
  deleteContact,
  getOrCreateUserProfile,
  listContacts,
  saveContact,
  SavedContactRecord,
  updateCallInviteStatus,
  updateUserProfileAndHandle,
  UsernameHandleRecord,
} from '../lib/userService';
import { DuckMode, PresetVoice } from '../shared/types';
import { loadProfile } from '../utils/storage';

interface AuthContextValue {
  authReady: boolean;
  user: User | null;
  account: CloudUserProfile | null;
  accountLoading: boolean;
  authError: string | null;
  contacts: SavedContactRecord[];
  incomingInvite: CallInviteRecord | null;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  saveAccountUpdates: (updates: {
    username: string;
    displayName: string;
    bio: string;
    language: string;
    targetLanguage: string;
    voice: PresetVoice;
    duckMode: DuckMode;
  }) => Promise<CloudUserProfile>;
  addFriend: (target: UsernameHandleRecord) => Promise<void>;
  removeFriend: (contactUid: string) => Promise<void>;
  dismissIncomingInvite: (status: 'accepted' | 'declined') => Promise<void>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [account, setAccount] = useState<CloudUserProfile | null>(null);
  const [accountLoading, setAccountLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [contacts, setContacts] = useState<SavedContactRecord[]>([]);
  const [incomingInvite, setIncomingInvite] = useState<CallInviteRecord | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);

      if (!nextUser) {
        setAccount(null);
        setContacts([]);
        setIncomingInvite(null);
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
        const saved = await listContacts(nextUser.uid);
        setContacts(saved);
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Failed to load profile.');
      } finally {
        setAccountLoading(false);
      }
    });
    return unsub;
  }, []);

  // Listen in real time for direct incoming ringing invites addressed to this user
  const uid = user?.uid;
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

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (code === 'auth/popup-closed-by-user') return;
      if (code === 'auth/popup-blocked') {
        setAuthError('Popup was blocked. Allow popups for this site and try again.');
        return;
      }
      setAuthError(err instanceof Error ? err.message : 'Google sign-in failed.');
    }
  }, []);

  const signOutUser = useCallback(async () => {
    await signOut(auth);
  }, []);

  const saveAccountUpdates = useCallback(
    async (updates: {
      username: string;
      displayName: string;
      bio: string;
      language: string;
      targetLanguage: string;
      voice: PresetVoice;
      duckMode: DuckMode;
    }) => {
      if (!account) {
        throw new Error('Sign in with Google to save your profile.');
      }
      const updated = await updateUserProfileAndHandle(account, updates);
      setAccount(updated);
      return updated;
    },
    [account]
  );

  const addFriend = useCallback(
    async (target: UsernameHandleRecord) => {
      if (!account) throw new Error('Sign in first to save friends.');
      const saved = await saveContact(account.uid, target);
      setContacts((prev) =>
        prev.some((c) => c.contactUid === saved.contactUid)
          ? prev.map((c) => (c.contactUid === saved.contactUid ? saved : c))
          : [saved, ...prev]
      );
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
        accountLoading,
        authError,
        contacts,
        incomingInvite,
        signInWithGoogle,
        signOutUser,
        saveAccountUpdates,
        addFriend,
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
