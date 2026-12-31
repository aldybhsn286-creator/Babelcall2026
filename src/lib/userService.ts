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
import { AboutAudience, CallMode, DuckMode, PeerProfileInfo, PresetVoice } from '../shared/types';
import { generateRoomCode } from '../utils/storage';
import { getPublicAppUrl } from '../config/appConfig';

export interface CloudUserProfile {
  uid: string;
  username: string;
  displayName: string;
  bio: string;
  aboutDuration?: string;
  aboutAudience?: AboutAudience;
  links?: string;
  photoURL: string;
  coverURL?: string;
  language: string;
  targetLanguage: string;
  voice: PresetVoice;
  duckMode: DuckMode;
  personalRoomId: string;
  lastSeen?: number;
  hideLastSeen?: boolean;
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
  bio?: string;
  lastSeen?: number;
  hideLastSeen?: boolean;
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

export type FriendRequestStatus = 'pending' | 'accepted' | 'declined';

export interface FriendRequestRecord {
  id: string;
  fromUid: string;
  fromUsername: string;
  fromDisplayName: string;
  fromLanguage: string;
  fromPersonalRoomId: string;
  fromPhotoURL: string;
  toUid: string;
  toUsername: string;
  toDisplayName: string;
  toLanguage?: string;
  toPersonalRoomId?: string;
  toPhotoURL?: string;
  status: FriendRequestStatus;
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

export function sanitizePhotoUrl(url: string | null | undefined): string {
  if (!url) return '';
  const clean = url.trim();
  if (clean.startsWith('preset:')) {
    return /^preset:[a-z0-9_-]{1,50}$/.test(clean) ? clean : '';
  }
  if (clean.startsWith('data:image/')) {
    return /^data:image\/(jpeg|jpg|png|webp);base64,/.test(clean) && clean.length <= 45000 ? clean : '';
  }
  if (clean.startsWith('https://')) {
    return clean.slice(0, 500);
  }
  return '';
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

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase().slice(0, 254);
}

export function isValidEmailAddress(raw: string): boolean {
  const clean = normalizeEmail(raw);
  return clean.length >= 5 && clean.length <= 254 && EMAIL_REGEX.test(clean);
}

export async function hashEmailSha256(rawEmail: string): Promise<string> {
  const clean = normalizeEmail(rawEmail);
  if (!isValidEmailAddress(clean)) return '';
  if (typeof crypto === 'undefined' || !crypto.subtle) return '';
  const data = new TextEncoder().encode(clean);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function buildMailtoHref(toEmail: string, subject: string, body: string): string {
  const cleanTo = normalizeEmail(toEmail);
  return `mailto:${encodeURIComponent(cleanTo)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export async function registerEmailIndex(
  user: Pick<User, 'uid' | 'email' | 'emailVerified'>,
  profile: CloudUserProfile
): Promise<void> {
  if (!user.email || !user.emailVerified) return;
  const emailHash = await hashEmailSha256(user.email);
  if (!emailHash) return;
  try {
    await setDoc(doc(db, 'emailIndex', emailHash), {
      emailHash,
      uid: user.uid,
      username: profile.username,
      displayName: sanitizeDisplayName(profile.displayName),
      personalRoomId: sanitizePersonalRoom(profile.personalRoomId, user.uid),
      language: sanitizeLang(profile.language, 'ar'),
      photoURL: sanitizePhotoUrl(profile.photoURL),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    // Non-blocking: don't interrupt login if offline or hash index already claimed
    console.warn('Email index sync skipped:', err);
  }
}

export async function lookupByEmail(rawEmail: string): Promise<UsernameHandleRecord | null> {
  const clean = normalizeEmail(rawEmail);
  if (!isValidEmailAddress(clean)) return null;
  const emailHash = await hashEmailSha256(clean);
  if (!emailHash) return null;
  const path = `emailIndex/${emailHash}`;
  try {
    const snap = await getDoc(doc(db, 'emailIndex', emailHash));
    if (!snap.exists()) return null;
    const data = snap.data() as {
      uid: string;
      username: string;
      displayName: string;
      personalRoomId: string;
      language: string;
      photoURL: string;
    };
    return {
      uid: data.uid,
      username: data.username,
      displayName: data.displayName,
      personalRoomId: data.personalRoomId,
      language: data.language,
      photoURL: data.photoURL || '',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function lookupPeerProfile(
  uid?: string | null,
  username?: string | null
): Promise<PeerProfileInfo | null> {
  if (uid) {
    const path = `users/${uid}`;
    try {
      const snap = await getDoc(doc(db, 'users', uid));
      if (snap.exists()) {
        const data = snap.data() as CloudUserProfile;
        return {
          uid: data.uid,
          username: data.username,
          displayName: data.displayName,
          bio: data.bio || '',
          aboutDuration: data.aboutDuration,
          aboutAudience: data.aboutAudience,
          links: data.links,
          photoURL: data.photoURL || '',
          coverURL: data.coverURL || '',
          language: data.language,
          personalRoomId: data.personalRoomId,
          lastSeen: typeof data.lastSeen === 'number' ? data.lastSeen : undefined,
          hideLastSeen: Boolean(data.hideLastSeen),
        };
      }
    } catch {
      // Fallback gracefully to public username registry below
    }
  }

  if (username) {
    const handleRec = await lookupByUsername(username);
    if (handleRec) {
      return {
        uid: handleRec.uid,
        username: handleRec.username,
        displayName: handleRec.displayName,
        bio: handleRec.bio || '',
        photoURL: handleRec.photoURL || '',
        language: handleRec.language,
        personalRoomId: handleRec.personalRoomId,
      };
    }
  }

  return null;
}

export async function getPrivateAccountPhone(uid: string): Promise<string> {
  const path = `users/${uid}/private/account`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'private', 'account'));
    if (!snap.exists()) return '';
    const data = snap.data() as { phone?: unknown };
    return typeof data.phone === 'string' ? data.phone : '';
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function updatePrivateAccountPhone(
  uid: string,
  email: string,
  phone: string
): Promise<string> {
  const cleanPhone = phone.trim().slice(0, 32);
  const cleanEmail = (email || '').trim().slice(0, 254);
  const path = `users/${uid}/private/account`;
  try {
    await setDoc(
      doc(db, 'users', uid, 'private', 'account'),
      {
        uid,
        email: cleanEmail,
        phone: cleanPhone,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    return cleanPhone;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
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
  const displayName = sanitizeDisplayName(
    user.displayName || user.email?.split('@')[0] || 'مستخدم HUMMi'
  );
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
          aboutDuration: 'دائماً',
          aboutAudience: 'everyone',
          links: '',
          photoURL,
          language,
          targetLanguage,
          voice: defaults.voice,
          duckMode: defaults.duckMode,
          personalRoomId,
          lastSeen: Date.now(),
          hideLastSeen: false,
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
          bio: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        tx.set(userRef, profilePayload);

        tx.set(privateRef, {
          uid: user.uid,
          email: (user.email || '').slice(0, 254),
          phone: '',
          updatedAt: serverTimestamp(),
        });

        return {
          uid: user.uid,
          username: candidate,
          displayName,
          bio: '',
          aboutDuration: 'دائماً',
          aboutAudience: 'everyone',
          links: '',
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
    photoURL?: string;
    coverURL?: string;
    aboutDuration?: string;
    aboutAudience?: AboutAudience;
    links?: string;
    language: string;
    targetLanguage: string;
    voice: PresetVoice;
    duckMode: DuckMode;
  }
): Promise<CloudUserProfile> {
  const newHandle = normalizeUsername(updates.username);
  if (!isValidUsernameFormat(newHandle)) {
    throw new Error('Username must be 3 to 24 lowercase letters, numbers, or underscores.');
  }

  const displayName = sanitizeDisplayName(updates.displayName);
  const bio = updates.bio.trim().slice(0, 160);
  const photoURL = sanitizePhotoUrl(updates.photoURL !== undefined ? updates.photoURL : current.photoURL);
  const coverURL = sanitizePhotoUrl(updates.coverURL !== undefined ? updates.coverURL : current.coverURL);
  const aboutDuration = (updates.aboutDuration ?? current.aboutDuration ?? 'دائماً').slice(0, 32);
  const aboutAudience: AboutAudience =
    updates.aboutAudience ?? current.aboutAudience ?? 'everyone';
  const links = (updates.links ?? current.links ?? '').trim().slice(0, 300);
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
          photoURL,
          bio,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        tx.delete(doc(db, 'usernames', oldHandle));
      } else {
        tx.update(newHandleRef, {
          displayName,
          personalRoomId: current.personalRoomId,
          language,
          photoURL,
          bio,
          updatedAt: serverTimestamp(),
        });
      }

      const userUpdate: Record<string, unknown> = {
        username: newHandle,
        displayName,
        bio,
        aboutDuration,
        aboutAudience,
        links,
        photoURL,
        language,
        targetLanguage,
        voice: updates.voice,
        duckMode: updates.duckMode,
        updatedAt: serverTimestamp(),
      };
      if (updates.coverURL !== undefined) {
        userUpdate.coverURL = coverURL;
      }
      tx.update(userRef, userUpdate);
    });

    return {
      ...current,
      username: newHandle,
      displayName,
      bio,
      aboutDuration,
      aboutAudience,
      links,
      photoURL,
      coverURL: updates.coverURL !== undefined ? coverURL : current.coverURL,
      language,
      targetLanguage,
      voice: updates.voice,
      duckMode: updates.duckMode,
    };
  } catch (error) {
    if (error instanceof Error && error.message === 'USERNAME_TAKEN') {
      throw new Error(`Username "${newHandle}" is already taken. Try another one.`);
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
  callee: { uid: string; username: string; personalRoomId?: string },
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

function sanitizePersonalRoom(raw: string | undefined, uid: string): string {
  const clean = (raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 16);
  if (clean.length >= 3) return clean;
  return `ROOM-${uid.slice(0, 6).toUpperCase()}`.replace(/[^A-Z0-9-]/g, '').slice(0, 16) || 'ROOM1';
}

function sanitizeTargetUsername(raw: string | undefined): string {
  const clean = normalizeUsername(raw || '');
  if (clean.length >= 3) return clean;
  return `${clean || 'usr'}000`.slice(0, 24);
}

export function deriveFriendRequestId(uidA: string, uidB: string): string {
  const sorted = [uidA.trim(), uidB.trim()].sort();
  const raw = `fr_${sorted[0]}_${sorted[1]}`.replace(/[^a-zA-Z0-9_-]/g, '_');
  if (raw.length <= 128 && raw.length >= 3) return raw;
  let hash = 0x811c9dc5;
  for (let i = 0; i < raw.length; i++) {
    hash ^= raw.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `fr_${(hash >>> 0).toString(36)}`;
}

export async function sendFriendRequest(
  sender: CloudUserProfile,
  target: {
    uid: string;
    username: string;
    displayName: string;
    language?: string;
    personalRoomId?: string;
    photoURL?: string;
  }
): Promise<'pending' | 'accepted'> {
  if (!target.uid || target.uid === sender.uid) {
    throw new Error('You cannot send a friend request to yourself.');
  }

  const requestId = deriveFriendRequestId(sender.uid, target.uid);
  const path = `friendRequests/${requestId}`;
  const reqRef = doc(db, 'friendRequests', requestId);

  try {
    const existingSnap = await getDoc(reqRef).catch(() => null);
    if (existingSnap?.exists()) {
      const existingData = existingSnap.data() as Partial<FriendRequestRecord>;
      // If the other user already sent us a pending request, accept it immediately
      if (existingData.status === 'pending' && existingData.toUid === sender.uid) {
        await updateDoc(reqRef, {
          status: 'accepted',
          updatedAt: serverTimestamp(),
        });
        return 'accepted';
      }
      if (existingData.status === 'accepted') {
        return 'accepted';
      }
      if (existingData.status === 'pending' && existingData.fromUid === sender.uid) {
        return 'pending';
      }
      if (existingData.status === 'declined' && existingData.fromUid === sender.uid) {
        await updateDoc(reqRef, {
          status: 'pending',
          fromUsername: sender.username,
          fromDisplayName: sanitizeDisplayName(sender.displayName),
          fromLanguage: sanitizeLang(sender.language, 'ar'),
          fromPersonalRoomId: sanitizePersonalRoom(sender.personalRoomId, sender.uid),
          fromPhotoURL: sanitizePhotoUrl(sender.photoURL),
          updatedAt: serverTimestamp(),
        });
        return 'pending';
      }
      // If declined previously in the opposite direction, clear and create fresh
      await deleteDoc(reqRef);
    }

    await setDoc(reqRef, {
      id: requestId,
      fromUid: sender.uid,
      fromUsername: sender.username,
      fromDisplayName: sanitizeDisplayName(sender.displayName),
      fromLanguage: sanitizeLang(sender.language, 'ar'),
      fromPersonalRoomId: sanitizePersonalRoom(sender.personalRoomId, sender.uid),
      fromPhotoURL: sanitizePhotoUrl(sender.photoURL),
      toUid: target.uid,
      toUsername: sanitizeTargetUsername(target.username),
      toDisplayName: sanitizeDisplayName(target.displayName),
      toLanguage: sanitizeLang(target.language, 'en'),
      toPersonalRoomId: sanitizePersonalRoom(target.personalRoomId, target.uid),
      toPhotoURL: sanitizePhotoUrl(target.photoURL),
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return 'pending';
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function respondToFriendRequest(
  requestId: string,
  status: 'accepted' | 'declined'
): Promise<void> {
  const path = `friendRequests/${requestId}`;
  try {
    await updateDoc(doc(db, 'friendRequests', requestId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteFriendRequest(requestId: string): Promise<void> {
  const path = `friendRequests/${requestId}`;
  try {
    await deleteDoc(doc(db, 'friendRequests', requestId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export const HUMMI_ADMIN_EMAIL = 'aldybhsn286@gmail.com';

export interface BlockedUserRecord {
  blockedUid: string;
  username: string;
  displayName: string;
  photoURL: string;
}

export interface ReportRecord {
  id: string;
  reporterUid: string;
  reportedUid: string;
  reportedUsername: string;
  reportedDisplayName: string;
  reason: string;
  chatId?: string;
  status: 'open' | 'reviewed' | 'dismissed';
  createdAt?: unknown;
}

export interface SupportTicketRecord {
  id: string;
  senderUid: string;
  senderName: string;
  senderUsername: string;
  subject: string;
  message: string;
  status: 'open' | 'replied' | 'closed';
  adminReply: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export async function listBlockedUsers(ownerUid: string): Promise<BlockedUserRecord[]> {
  const path = `users/${ownerUid}/blocked`;
  try {
    const snap = await getDocs(query(collection(db, 'users', ownerUid, 'blocked'), limit(100)));
    return snap.docs.map((d) => d.data() as BlockedUserRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function blockUserAccount(
  ownerUid: string,
  target: { uid: string; username: string; displayName: string; photoURL?: string }
): Promise<BlockedUserRecord> {
  const payload: BlockedUserRecord = {
    blockedUid: target.uid,
    username: (target.username || '').slice(0, 24),
    displayName: sanitizeDisplayName(target.displayName),
    photoURL: sanitizePhotoUrl(target.photoURL),
  };
  const path = `users/${ownerUid}/blocked/${target.uid}`;
  try {
    await setDoc(doc(db, 'users', ownerUid, 'blocked', target.uid), {
      ...payload,
      createdAt: serverTimestamp(),
    });
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function unblockUserAccount(ownerUid: string, blockedUid: string): Promise<void> {
  const path = `users/${ownerUid}/blocked/${blockedUid}`;
  try {
    await deleteDoc(doc(db, 'users', ownerUid, 'blocked', blockedUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function submitUserReport(params: {
  reporterUid: string;
  reportedUid: string;
  reportedUsername: string;
  reportedDisplayName: string;
  reason: string;
  chatId?: string;
}): Promise<string> {
  const reportId = `rep_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `reports/${reportId}`;
  try {
    await setDoc(doc(db, 'reports', reportId), {
      id: reportId,
      reporterUid: params.reporterUid,
      reportedUid: params.reportedUid,
      reportedUsername: (params.reportedUsername || '').slice(0, 24),
      reportedDisplayName: sanitizeDisplayName(params.reportedDisplayName),
      reason: params.reason.trim().slice(0, 500) || 'Reported from chat',
      ...(params.chatId ? { chatId: params.chatId.slice(0, 128) } : {}),
      status: 'open',
      createdAt: serverTimestamp(),
    });
    return reportId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function submitSupportTicket(params: {
  senderUid: string;
  senderName: string;
  senderUsername: string;
  subject: string;
  message: string;
}): Promise<string> {
  const ticketId = `tkt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `supportTickets/${ticketId}`;
  try {
    await setDoc(doc(db, 'supportTickets', ticketId), {
      id: ticketId,
      senderUid: params.senderUid,
      senderName: sanitizeDisplayName(params.senderName),
      senderUsername: (params.senderUsername || '').slice(0, 24),
      subject: params.subject.trim().slice(0, 120) || 'Support message',
      message: params.message.trim().slice(0, 2000),
      status: 'open',
      adminReply: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ticketId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

