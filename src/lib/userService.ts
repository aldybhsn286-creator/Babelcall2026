import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { CallMode, DuckMode, PresetVoice } from '../shared/types';
import { generateRoomCode } from '../utils/storage';
import { getPublicAppUrl } from '../config/appConfig';

export interface CloudUserProfile {
  uid: string;
  username: string;
  displayName: string;
  bio: string;
  photoURL: string;
  language: string;
  targetLanguage: string;
  voice: PresetVoice;
  duckMode: DuckMode;
  personalRoomId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface UsernameHandleRecord {
  username: string;
  uid: string;
  displayName: string;
  personalRoomId: string;
  language: string;
  photoURL: string;
}

export interface SavedContactRecord {
  contactUid: string;
  username: string;
  displayName: string;
  language: string;
  personalRoomId: string;
  photoURL: string;
}

export interface CallInviteRecord {
  id: string;
  callerUid: string;
  callerName: string;
  callerUsername: string;
  callerLang: string;
  calleeUid: string;
  calleeUsername: string;
  roomId: string;
  mode: CallMode;
  status: 'ringing' | 'accepted' | 'declined' | 'missed' | 'ended';
}

export interface CloudCallLogRecord {
  id: string;
  ownerId: string;
  roomId: string;
  mode: CallMode | 'solo';
  peerName: string;
  sourceLang: string;
  targetLang: string;
  durationSec: number;
  transcriptCount: number;
  summaryTitle: string;
  startedAt: number;
}

const USERNAME_REGEX = /^[a-z0-9_]{3,24}$/;

export function normalizeUsername(raw: string): string {
  let value = raw.trim();
  // Support pasting full profile deep links like https://.../u/alex482 or ?u=alex482
  if (value.includes('/u/') || value.includes('?u=') || value.includes('&u=')) {
    try {
      const parsed = new URL(value.startsWith('http') ? value : `https://example.com/${value.replace(/^\/+/, '')}`);
      const queryHandle = parsed.searchParams.get('u');
      if (queryHandle) {
        value = queryHandle;
      } else {
        const match = parsed.pathname.match(/\/u\/([^/?#]+)/i);
        if (match?.[1]) value = match[1];
      }
    } catch {
      const match = value.match(/\/u\/([^/?#]+)/i);
      if (match?.[1]) value = match[1];
    }
  }
  return value
    .replace(/^@+/, '')
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, 24);
}

export function isValidUsernameFormat(handle: string): boolean {
  return USERNAME_REGEX.test(handle);
}

export function suggestUsername(displayName: string | null, email: string | null): string {
  const source = (displayName || (email ? email.split('@')[0] : '') || 'user')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
  const prefix = source.length >= 3 ? source.slice(0, 12) : 'caller';
  const digits = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}${digits}`.slice(0, 20);
}

function sanitizePhotoUrl(url: string | null | undefined): string {
  if (!url) return '';
  const clean = url.trim().slice(0, 500);
  return clean.startsWith('https://') ? clean : '';
}

function sanitizeDisplayName(raw: string | null | undefined): string {
  const clean = (raw || '').trim().slice(0, 48);
  return clean || 'Caller';
}

function sanitizeLang(raw: string | null | undefined, fallback: string): string {
  const clean = (raw || '').trim().toLowerCase();
  return /^[a-z]{2,8}$/.test(clean) ? clean : fallback;
}

export function getProfileShareUrl(username: string): string {
  const clean = normalizeUsername(username);
  return `${getPublicAppUrl()}/u/${encodeURIComponent(clean)}`;
}

export async function lookupByUsername(raw: string): Promise<UsernameHandleRecord | null> {
  const handle = normalizeUsername(raw);
  if (!isValidUsernameFormat(handle)) return null;
  const path = `usernames/${handle}`;
  try {
    const snap = await getDoc(doc(db, 'usernames', handle));
    if (!snap.exists()) return null;
    return snap.data() as UsernameHandleRecord;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function getOrCreateUserProfile(
  user: User,
  defaults: { language: string; targetLanguage: string; voice: PresetVoice; duckMode: DuckMode }
): Promise<CloudUserProfile> {
  const userPath = `users/${user.uid}`;
  try {
    const existingSnap = await getDoc(doc(db, 'users', user.uid));
    if (existingSnap.exists()) {
      return existingSnap.data() as CloudUserProfile;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  const baseHandle = suggestUsername(user.displayName, user.email);
  const displayName = sanitizeDisplayName(user.displayName || user.email?.split('@')[0]);
  const photoURL = sanitizePhotoUrl(user.photoURL);
  const language = sanitizeLang(defaults.language, 'ar');
  const targetLanguage = sanitizeLang(defaults.targetLanguage, 'en');
  const personalRoomId = generateRoomCode();

  for (let attempt = 0; attempt < 6; attempt++) {
    const suffix = attempt === 0 ? '' : `${Math.floor(100 + Math.random() * 899)}`;
    const candidate = `${baseHandle.slice(0, 24 - suffix.length)}${suffix}`;

    try {
      const created = await runTransaction(db, async (tx) => {
        const handleRef = doc(db, 'usernames', candidate);
        const userRef = doc(db, 'users', user.uid);
        const privateRef = doc(db, 'users', user.uid, 'private', 'account');

        const [handleSnap, userSnap] = await Promise.all([tx.get(handleRef), tx.get(userRef)]);
        if (userSnap.exists()) {
          return userSnap.data() as CloudUserProfile;
        }
        if (handleSnap.exists()) {
          return null;
        }

        const profilePayload: Omit<CloudUserProfile, 'createdAt' | 'updatedAt'> & {
          createdAt: ReturnType<typeof serverTimestamp>;
          updatedAt: ReturnType<typeof serverTimestamp>;
        } = {
          uid: user.uid,
          username: candidate,
          displayName,
          bio: '',
          photoURL,
          language,
          targetLanguage,
          voice: defaults.voice,
          duckMode: defaults.duckMode,
          personalRoomId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };

        tx.set(handleRef, {
          username: candidate,
          uid: user.uid,
          displayName,
          personalRoomId,
          language,
          photoURL,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        tx.set(userRef, profilePayload);

        tx.set(privateRef, {
          uid: user.uid,
          email: (user.email || '').slice(0, 254),
          updatedAt: serverTimestamp(),
        });

        return {
          uid: user.uid,
          username: candidate,
          displayName,
          bio: '',
          photoURL,
          language,
          targetLanguage,
          voice: defaults.voice,
          duckMode: defaults.duckMode,
          personalRoomId,
        } as CloudUserProfile;
      });

      if (created) return created;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, userPath);
    }
  }

  throw new Error('Could not reserve a unique username automatically. Please choose one manually.');
}

export async function updateUserProfileAndHandle(
  current: CloudUserProfile,
  updates: {
    username: string;
    displayName: string;
    bio: string;
    language: string;
    targetLanguage: string;
    voice: PresetVoice;
    duckMode: DuckMode;
  }
): Promise<CloudUserProfile> {
  const newHandle = normalizeUsername(updates.username);
  if (!isValidUsernameFormat(newHandle)) {
    throw new Error('Username must be 3–24 characters using lowercase letters, numbers, or underscores.');
  }

  const displayName = sanitizeDisplayName(updates.displayName);
  const bio = updates.bio.trim().slice(0, 160);
  const language = sanitizeLang(updates.language, current.language);
  const targetLanguage = sanitizeLang(updates.targetLanguage, current.targetLanguage);
  const oldHandle = current.username;
  const changingHandle = newHandle !== oldHandle;
  const userPath = `users/${current.uid}`;

  try {
    await runTransaction(db, async (tx) => {
      const userRef = doc(db, 'users', current.uid);
      const newHandleRef = doc(db, 'usernames', newHandle);

      if (changingHandle) {
        const targetSnap = await tx.get(newHandleRef);
        if (targetSnap.exists() && targetSnap.data()?.uid !== current.uid) {
          throw new Error('USERNAME_TAKEN');
        }
        tx.set(newHandleRef, {
          username: newHandle,
          uid: current.uid,
          displayName,
          personalRoomId: current.personalRoomId,
          language,
          photoURL: sanitizePhotoUrl(current.photoURL),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        tx.delete(doc(db, 'usernames', oldHandle));
      } else {
        tx.update(newHandleRef, {
          displayName,
          personalRoomId: current.personalRoomId,
          language,
          photoURL: sanitizePhotoUrl(current.photoURL),
          updatedAt: serverTimestamp(),
        });
      }

      tx.update(userRef, {
        username: newHandle,
        displayName,
        bio,
        photoURL: sanitizePhotoUrl(current.photoURL),
        language,
        targetLanguage,
        voice: updates.voice,
        duckMode: updates.duckMode,
        updatedAt: serverTimestamp(),
      });
    });

    return {
      ...current,
      username: newHandle,
      displayName,
      bio,
      language,
      targetLanguage,
      voice: updates.voice,
      duckMode: updates.duckMode,
    };
  } catch (error) {
    if (error instanceof Error && error.message === 'USERNAME_TAKEN') {
      throw new Error(`Handle "${newHandle}" is already taken. Try another handle.`);
    }
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }
}

export async function listContacts(ownerUid: string): Promise<SavedContactRecord[]> {
  const path = `users/${ownerUid}/contacts`;
  try {
    const snap = await getDocs(query(collection(db, 'users', ownerUid, 'contacts'), limit(50)));
    return snap.docs.map((d) => d.data() as SavedContactRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveContact(
  ownerUid: string,
  target: UsernameHandleRecord
): Promise<SavedContactRecord> {
  if (target.uid === ownerUid) {
    throw new Error('You cannot add yourself as a contact.');
  }
  const path = `users/${ownerUid}/contacts/${target.uid}`;
  const payload: SavedContactRecord = {
    contactUid: target.uid,
    username: target.username,
    displayName: sanitizeDisplayName(target.displayName),
    language: sanitizeLang(target.language, 'en'),
    personalRoomId: target.personalRoomId,
    photoURL: sanitizePhotoUrl(target.photoURL),
  };
  try {
    await setDoc(doc(db, 'users', ownerUid, 'contacts', target.uid), {
      ...payload,
      createdAt: serverTimestamp(),
    });
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteContact(ownerUid: string, contactUid: string): Promise<void> {
  const path = `users/${ownerUid}/contacts/${contactUid}`;
  try {
    await deleteDoc(doc(db, 'users', ownerUid, 'contacts', contactUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function derivePairRoomId(uidA: string, uidB: string): string {
  const pair = [uidA.trim(), uidB.trim()].sort().join(':');
  // Deterministic 32-bit FNV-1a hash encoded into base36 uppercase
  let hash = 0x811c9dc5;
  for (let i = 0; i < pair.length; i++) {
    hash ^= pair.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  const code = (hash >>> 0).toString(36).toUpperCase().padStart(6, '0').slice(0, 6);
  return `DM-${code}`;
}

export async function sendDirectCallInvite(
  caller: CloudUserProfile,
  callee: Pick<UsernameHandleRecord, 'uid' | 'username' | 'personalRoomId'>,
  mode: CallMode,
  roomIdOverride?: string
): Promise<string> {
  const inviteId = `inv_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const path = `callInvites/${inviteId}`;
  const roomId = (roomIdOverride || derivePairRoomId(caller.uid, callee.uid))
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 16);
  try {
    await setDoc(doc(db, 'callInvites', inviteId), {
      callerUid: caller.uid,
      callerName: sanitizeDisplayName(caller.displayName),
      callerUsername: caller.username,
      callerLang: sanitizeLang(caller.language, 'en'),
      calleeUid: callee.uid,
      calleeUsername: callee.username,
      roomId,
      mode,
      status: 'ringing',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return inviteId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCallInviteStatus(
  inviteId: string,
  status: 'accepted' | 'declined' | 'missed' | 'ended'
): Promise<void> {
  const path = `callInvites/${inviteId}`;
  try {
    await updateDoc(doc(db, 'callInvites', inviteId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveCallLogToCloud(
  ownerUid: string,
  entry: Omit<CloudCallLogRecord, 'ownerId'>
): Promise<void> {
  const path = `users/${ownerUid}/callLogs/${entry.id}`;
  try {
    await setDoc(doc(db, 'users', ownerUid, 'callLogs', entry.id), {
      ownerId: ownerUid,
      roomId: entry.roomId.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 16) || 'ROOM',
      mode: entry.mode,
      peerName: entry.peerName.slice(0, 64) || 'Call',
      sourceLang: sanitizeLang(entry.sourceLang, 'en'),
      targetLang: sanitizeLang(entry.targetLang, 'ar'),
      durationSec: Math.min(86400, Math.max(0, Math.floor(entry.durationSec))),
      transcriptCount: Math.min(1000, Math.max(0, entry.transcriptCount)),
      summaryTitle: entry.summaryTitle.slice(0, 160),
      startedAt: entry.startedAt,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listCallLogs(ownerUid: string): Promise<CloudCallLogRecord[]> {
  const path = `users/${ownerUid}/callLogs`;
  try {
    const snap = await getDocs(
      query(
        collection(db, 'users', ownerUid, 'callLogs'),
        orderBy('startedAt', 'desc'),
        limit(30)
      )
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CloudCallLogRecord, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
