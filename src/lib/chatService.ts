import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  DirectChatSummary,
  DirectMessageKind,
  DirectMessageRecord,
  DirectMessageReplyRef,
  DirectMessageStatus,
} from '../shared/types';
import {
  addDeletedMessageId,
  getChatClearedAt,
  getChatLastReadAt,
  loadDeletedMessageIds,
  loadLocalDirectChats,
  loadLocalDirectMessages,
  putMediaBlob,
  saveLocalDirectMessages,
  setChatLastReadAt,
  upsertLocalDirectChat,
} from '../utils/chatStorage';

export function deriveDirectChatId(uidA: string, uidB: string): string {
  const sorted = [uidA.trim(), uidB.trim()].sort();
  const raw = sorted.join('_');
  if (raw.length <= 120 && /^[a-zA-Z0-9_-]+$/.test(raw)) {
    return `dm_${raw}`.slice(0, 128);
  }
  let hash = 0x811c9dc5;
  for (let i = 0; i < raw.length; i++) {
    hash ^= raw.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `dm_${(hash >>> 0).toString(36)}`;
}

export function subscribeUserDirectChats(
  currentUid: string,
  onUpdate: (chats: Omit<DirectChatSummary, 'peerUsername' | 'peerDisplayName' | 'peerPhotoURL'>[]) => void
): () => void {
  const chatsPath = 'directChats';
  const q = query(
    collection(db, chatsPath),
    where('participantUids', 'array-contains', currentUid),
    limit(50)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const rows = snapshot.docs.map((d) => {
        const data = d.data() as {
          chatId: string;
          participantA: string;
          participantB: string;
          participantUids: string[];
          lastMessageText: string;
          lastMessageKind: DirectMessageKind;
          lastMessageAt: number;
          lastSenderUid: string;
          lastMessageStatus?: DirectMessageStatus;
          typingUid?: string;
          typingAt?: number;
        };
        const peerUid = data.participantA === currentUid ? data.participantB : data.participantA;
        const clearedAt = getChatClearedAt(data.chatId);
        const lastReadAt = getChatLastReadAt(data.chatId);
        const unread =
          data.lastSenderUid !== currentUid && data.lastMessageAt > Math.max(clearedAt, lastReadAt) ? 1 : 0;
        const lastMessageStatus: DirectMessageStatus = data.lastMessageStatus || 'sent';

        // Acknowledge receipt to 'delivered' automatically when active session sees incoming 'sent' chat
        if (data.lastSenderUid !== currentUid && lastMessageStatus === 'sent') {
          void updateDoc(doc(db, 'directChats', data.chatId), {
            lastMessageStatus: 'delivered',
            updatedAt: serverTimestamp(),
          }).catch(() => {});
        }

        return {
          chatId: data.chatId,
          participantA: data.participantA,
          participantB: data.participantB,
          participantUids: data.participantUids,
          peerUid,
          lastMessageText: data.lastMessageAt > clearedAt ? data.lastMessageText : '',
          lastMessageKind: data.lastMessageKind,
          lastMessageAt: data.lastMessageAt,
          lastSenderUid: data.lastSenderUid,
          lastMessageStatus,
          unreadCount: unread,
          typingUid: typeof data.typingUid === 'string' ? data.typingUid : '',
          typingAt: typeof data.typingAt === 'number' ? data.typingAt : 0,
        };
      });
      rows.sort((a, b) => b.lastMessageAt - a.lastMessageAt);
      onUpdate(rows);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, chatsPath);
    }
  );
}

const LOCAL_CHAT_UPDATE_EVENT = 'babelcall:local-chat-update';

export function emitLocalChatUpdate(chatId: string): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(LOCAL_CHAT_UPDATE_EVENT, { detail: { chatId } }));
  }
}

export const BABELCALL_TYPING_EVENT = 'babelcall:typing-update';

export function subscribeDirectMessages(
  chatId: string,
  cloudChatExists: boolean,
  onMessages: (messages: DirectMessageRecord[]) => void,
  currentUid?: string
): () => void {
  const pushLocal = () => {
    const clearedAt = getChatClearedAt(chatId);
    const deletedIds = loadDeletedMessageIds(chatId, currentUid);
    const localInitial = loadLocalDirectMessages(chatId).filter(
      (m) => m.timestamp > clearedAt && !deletedIds.has(m.id)
    );
    onMessages(localInitial);
  };

  pushLocal();

  const onLocalUpdate = (ev: Event) => {
    const detail = (ev as CustomEvent<{ chatId?: string }>).detail;
    if (!detail?.chatId || detail.chatId === chatId) {
      pushLocal();
    }
  };
  window.addEventListener(LOCAL_CHAT_UPDATE_EVENT, onLocalUpdate);

  if (!cloudChatExists) {
    return () => {
      window.removeEventListener(LOCAL_CHAT_UPDATE_EVENT, onLocalUpdate);
    };
  }

  const msgsPath = `directChats/${chatId}/messages`;
  // Order descending with limit(80) and sort ascending locally so zero composite index is required
  const q = query(
    collection(db, 'directChats', chatId, 'messages'),
    orderBy('timestamp', 'desc'),
    limit(80)
  );

  let unsubSnapshot: (() => void) | null = null;

  const attachListener = () => {
    unsubSnapshot?.();
    unsubSnapshot = onSnapshot(
      q,
      (snapshot) => {
        const clearBoundary = getChatClearedAt(chatId);
        const deletedIds = loadDeletedMessageIds(chatId, currentUid);
        const localMap = new Map(loadLocalDirectMessages(chatId).map((m) => [m.id, m]));
        const cloudMsgs = snapshot.docs
          .map((d) => {
            const data = d.data() as DirectMessageRecord;
            const localMatch = localMap.get(data.id);
            return {
              ...data,
              reactions: data.reactions && typeof data.reactions === 'object' ? data.reactions : undefined,
              localBlobKey: localMatch?.localBlobKey,
              autoTranslated: localMatch?.autoTranslated ?? data.autoTranslated,
            };
          })
          .filter((m) => m.timestamp > clearBoundary && !deletedIds.has(m.id));

        const cloudIds = new Set(cloudMsgs.map((m) => m.id));
        const localOnly = Array.from(localMap.values()).filter(
          (m) => !cloudIds.has(m.id) && m.timestamp > clearBoundary && !deletedIds.has(m.id)
        );
        const merged = [...cloudMsgs, ...localOnly].sort((a, b) => a.timestamp - b.timestamp);
        saveLocalDirectMessages(chatId, merged);
        onMessages(merged);
      },
      (error) => {
        console.warn('Direct chat listener warning:', error);
        if (error instanceof Error && error.message.toLowerCase().includes('permission')) {
          handleFirestoreError(error, OperationType.LIST, msgsPath);
        }
      }
    );
  };

  attachListener();

  const handleOnline = () => attachListener();
  const handleVisibility = () => {
    if (document.visibilityState === 'visible') {
      pushLocal();
    }
  };
  window.addEventListener('online', handleOnline);
  document.addEventListener('visibilitychange', handleVisibility);

  return () => {
    window.removeEventListener(LOCAL_CHAT_UPDATE_EVENT, onLocalUpdate);
    window.removeEventListener('online', handleOnline);
    document.removeEventListener('visibilitychange', handleVisibility);
    unsubSnapshot?.();
  };
}

export interface SendDirectMessageParams {
  chatId: string;
  senderUid: string;
  senderName: string;
  peerUid: string;
  peerUsername: string;
  peerDisplayName: string;
  peerPhotoURL?: string;
  kind: DirectMessageKind;
  text: string;
  translation?: string;
  mediaName?: string;
  mediaMime?: string;
  mediaSize?: number;
  mediaDataUrl?: string;
  blob?: Blob;
  autoTranslated?: boolean;
  forwarded?: boolean;
  replyTo?: DirectMessageReplyRef;
  canSyncCloud: boolean;
  peerIsOnline?: boolean;
}

export async function sendDirectMessage(params: SendDirectMessageParams): Promise<DirectMessageRecord> {
  const now = Date.now();
  const msgId = `msg_${now.toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const [participantA, participantB] = [params.senderUid, params.peerUid].sort();
  const cleanText = params.text.trim().slice(0, 2000);
  const cleanTranslation = (params.translation || '').trim().slice(0, 2000);
  const cleanMediaName = (params.mediaName || '').trim().slice(0, 160);
  const cleanMediaMime = (params.mediaMime || '').trim().slice(0, 80);
  const cleanMediaSize = Math.max(0, Math.min(52428800, Math.round(params.mediaSize || 0)));
  const cleanMediaDataUrl =
    params.mediaDataUrl && params.mediaDataUrl.length <= 200000 ? params.mediaDataUrl : '';

  let localBlobKey: string | undefined;
  if (params.blob) {
    localBlobKey = `blob_${params.chatId}_${msgId}`;
    await putMediaBlob(localBlobKey, params.blob);
  }

  const initialStatus: DirectMessageStatus =
    params.canSyncCloud && params.peerIsOnline ? 'delivered' : 'sent';

  const cleanReplyTo: DirectMessageReplyRef | undefined = params.replyTo
    ? {
        id: params.replyTo.id.trim().slice(0, 128),
        senderUid: params.replyTo.senderUid.trim().slice(0, 128),
        senderName: params.replyTo.senderName.trim().slice(0, 48),
        kind: params.replyTo.kind,
        text: params.replyTo.text.trim().slice(0, 220),
      }
    : undefined;
  const cleanForwarded = params.forwarded === true;

  const record: DirectMessageRecord = {
    id: msgId,
    chatId: params.chatId,
    senderUid: params.senderUid,
    senderName: params.senderName.trim().slice(0, 48) || 'User',
    kind: params.kind,
    text: cleanText,
    translation: cleanTranslation,
    mediaName: cleanMediaName,
    mediaMime: cleanMediaMime,
    mediaSize: cleanMediaSize,
    mediaDataUrl: cleanMediaDataUrl,
    localBlobKey,
    autoTranslated: params.autoTranslated,
    ...(cleanForwarded ? { forwarded: true } : {}),
    ...(cleanReplyTo ? { replyTo: cleanReplyTo } : {}),
    status: initialStatus,
    timestamp: now,
  };

  // Always write locally + emit optimistic update immediately for 0ms bubble rendering
  const existingLocal = loadLocalDirectMessages(params.chatId);
  saveLocalDirectMessages(params.chatId, [...existingLocal, record]);

  const previewText =
    cleanText ||
    (params.kind === 'image'
      ? '📷 Photo'
      : params.kind === 'video'
      ? '🎥 Video'
      : params.kind === 'audio'
      ? '🎤 Voice message'
      : `📎 ${cleanMediaName || 'File'}`);

  upsertLocalDirectChat({
    chatId: params.chatId,
    participantA,
    participantB,
    participantUids: [participantA, participantB],
    peerUid: params.peerUid,
    peerUsername: params.peerUsername,
    peerDisplayName: params.peerDisplayName,
    peerPhotoURL: params.peerPhotoURL || '',
    lastMessageText: previewText.slice(0, 500),
    lastMessageKind: params.kind,
    lastMessageAt: now,
    lastSenderUid: params.senderUid,
    lastMessageStatus: initialStatus,
    unreadCount: 0,
  });
  setChatLastReadAt(params.chatId, now);
  emitLocalChatUpdate(params.chatId);

  if (params.canSyncCloud && participantA !== participantB) {
    const chatPath = `directChats/${params.chatId}`;
    const chatRef = doc(db, 'directChats', params.chatId);
    const msgRef = doc(db, 'directChats', params.chatId, 'messages', msgId);

    try {
      await runTransaction(db, async (tx) => {
        const chatSnap = await tx.get(chatRef).catch(() => null);
        if (!chatSnap || !chatSnap.exists()) {
          tx.set(chatRef, {
            chatId: params.chatId,
            participantA,
            participantB,
            participantUids: [participantA, participantB],
            lastMessageText: previewText.slice(0, 500),
            lastMessageKind: params.kind,
            lastMessageAt: now,
            lastSenderUid: params.senderUid,
            lastMessageStatus: initialStatus,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          tx.update(chatRef, {
            lastMessageText: previewText.slice(0, 500),
            lastMessageKind: params.kind,
            lastMessageAt: now,
            lastSenderUid: params.senderUid,
            lastMessageStatus: initialStatus,
            updatedAt: serverTimestamp(),
          });
        }

        tx.set(msgRef, {
          id: msgId,
          chatId: params.chatId,
          senderUid: params.senderUid,
          senderName: record.senderName,
          kind: params.kind,
          text: cleanText,
          translation: cleanTranslation,
          mediaName: cleanMediaName,
          mediaMime: cleanMediaMime,
          mediaSize: cleanMediaSize,
          mediaDataUrl: cleanMediaDataUrl,
          ...(cleanForwarded ? { forwarded: true } : {}),
          ...(cleanReplyTo ? { replyTo: cleanReplyTo } : {}),
          status: initialStatus,
          timestamp: now,
          createdAt: serverTimestamp(),
        });
      });
    } catch (error) {
      // Fallback: create thread + message directly if transaction encountered a transient race
      try {
        await setDoc(chatRef, {
          chatId: params.chatId,
          participantA,
          participantB,
          participantUids: [participantA, participantB],
          lastMessageText: previewText.slice(0, 500),
          lastMessageKind: params.kind,
          lastMessageAt: now,
          lastSenderUid: params.senderUid,
          lastMessageStatus: initialStatus,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await setDoc(msgRef, {
          id: msgId,
          chatId: params.chatId,
          senderUid: params.senderUid,
          senderName: record.senderName,
          kind: params.kind,
          text: cleanText,
          translation: cleanTranslation,
          mediaName: cleanMediaName,
          mediaMime: cleanMediaMime,
          mediaSize: cleanMediaSize,
          mediaDataUrl: cleanMediaDataUrl,
          ...(cleanForwarded ? { forwarded: true } : {}),
          ...(cleanReplyTo ? { replyTo: cleanReplyTo } : {}),
          status: initialStatus,
          timestamp: now,
          createdAt: serverTimestamp(),
        });
      } catch (innerError) {
        handleFirestoreError(innerError || error, OperationType.WRITE, chatPath);
      }
    }
  }

  return record;
}

export async function markDirectMessagesDelivered(
  chatId: string,
  currentUid: string,
  messages: DirectMessageRecord[],
  canSyncCloud: boolean
): Promise<void> {
  if (!canSyncCloud) return;
  const undeliveredPeerMessages = messages
    .filter((m) => m.senderUid !== currentUid && m.status === 'sent')
    .slice(-15);

  for (const m of undeliveredPeerMessages) {
    try {
      await updateDoc(doc(db, 'directChats', chatId, 'messages', m.id), {
        status: 'delivered',
      });
    } catch {
      // Non-critical delivery receipt failure
    }
  }
}

export async function markDirectMessagesRead(
  chatId: string,
  currentUid: string,
  messages: DirectMessageRecord[],
  canSyncCloud: boolean,
  respectReadReceipts = true
): Promise<void> {
  setChatLastReadAt(chatId, Date.now());
  if (!canSyncCloud) return;

  if (!respectReadReceipts) {
    await markDirectMessagesDelivered(chatId, currentUid, messages, canSyncCloud);
    return;
  }

  const unreadPeerMessages = messages
    .filter((m) => m.senderUid !== currentUid && m.status !== 'read')
    .slice(-15);

  for (const m of unreadPeerMessages) {
    try {
      await updateDoc(doc(db, 'directChats', chatId, 'messages', m.id), {
        status: 'read',
      });
    } catch {
      // Non-critical read receipt failure
    }
  }

  const latestMsg = messages[messages.length - 1];
  if (latestMsg && latestMsg.senderUid !== currentUid) {
    try {
      await updateDoc(doc(db, 'directChats', chatId), {
        lastMessageStatus: 'read',
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Non-critical parent chat status update failure
    }
  }
}

export async function translateDirectMessage(
  text: string,
  sourceLang: string,
  targetLang: string,
  timeoutMs = 3800
): Promise<string> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch('/api/translate/text', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, sourceLang, targetLang }),
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error('Could not translate message right now.');
    }
    const data = (await res.json()) as { translation?: string };
    return (data.translation || '').trim();
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('Translation timed out — sent without delay.');
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
  }
}

export function deleteMessageForMe(chatId: string, uid: string, messageId: string): void {
  const deletedIds = addDeletedMessageId(chatId, messageId, uid);
  const remaining = loadLocalDirectMessages(chatId).filter((m) => !deletedIds.has(m.id));
  saveLocalDirectMessages(chatId, remaining);

  const localChat = loadLocalDirectChats().find((c) => c.chatId === chatId);
  if (localChat) {
    const latest = remaining[remaining.length - 1];
    upsertLocalDirectChat({
      ...localChat,
      lastMessageText: latest
        ? latest.text ||
          (latest.kind === 'image'
            ? '📷 Photo'
            : latest.kind === 'video'
            ? '🎥 Video'
            : latest.kind === 'audio'
            ? '🎤 Voice message'
            : `📎 ${latest.mediaName || 'File'}`)
        : '',
      lastMessageKind: latest?.kind || localChat.lastMessageKind,
      lastMessageAt: latest?.timestamp || localChat.lastMessageAt,
    });
  }

  emitLocalChatUpdate(chatId);
}

export async function deleteMessageForEveryone(
  chatId: string,
  messageId: string,
  canSyncCloud: boolean
): Promise<void> {
  // Update local cache immediately
  const updatedLocal = loadLocalDirectMessages(chatId).map((m) =>
    m.id === messageId
      ? {
          ...m,
          text: '',
          translation: '',
          mediaDataUrl: '',
          mediaName: '',
          deletedForAll: true,
        }
      : m
  );
  saveLocalDirectMessages(chatId, updatedLocal);
  emitLocalChatUpdate(chatId);

  if (!canSyncCloud) return;
  try {
    await updateDoc(doc(db, 'directChats', chatId, 'messages', messageId), {
      text: '',
      translation: '',
      mediaDataUrl: '',
      mediaName: '',
      deletedForAll: true,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `directChats/${chatId}/messages/${messageId}`);
  }
}

export async function toggleMessageReaction(
  chatId: string,
  messageId: string,
  userUid: string,
  emoji: string,
  currentReactions: Record<string, string> | undefined,
  canSyncCloud: boolean
): Promise<Record<string, string>> {
  const cleanUid = userUid.trim().slice(0, 128);
  const cleanEmoji = emoji.trim().slice(0, 16);
  const base: Record<string, string> = { ...(currentReactions || {}) };
  if (!cleanUid || !cleanEmoji) return base;

  const isRemoving = base[cleanUid] === cleanEmoji;
  const next: Record<string, string> = { ...base };
  if (isRemoving) {
    delete next[cleanUid];
  } else {
    next[cleanUid] = cleanEmoji;
  }

  // Optimistic local update for 0ms UI feedback
  const updatedLocal = loadLocalDirectMessages(chatId).map((m) =>
    m.id === messageId ? { ...m, reactions: next } : m
  );
  saveLocalDirectMessages(chatId, updatedLocal);
  emitLocalChatUpdate(chatId);

  if (canSyncCloud && cleanUid !== 'guest_local') {
    const msgPath = `directChats/${chatId}/messages/${messageId}`;
    try {
      await updateDoc(doc(db, 'directChats', chatId, 'messages', messageId), {
        reactions: next,
      });
    } catch (err) {
      // Revert local optimistic state if cloud update failed
      const revertedLocal = loadLocalDirectMessages(chatId).map((m) =>
        m.id === messageId ? { ...m, reactions: base } : m
      );
      saveLocalDirectMessages(chatId, revertedLocal);
      emitLocalChatUpdate(chatId);
      handleFirestoreError(err, OperationType.UPDATE, msgPath);
    }
  }

  return next;
}

export async function patchLocalMessageTranslation(
  chatId: string,
  messageId: string,
  translation: string,
  markAutoTranslated = false
): Promise<void> {
  if (!translation.trim()) return;
  const updatedLocal = loadLocalDirectMessages(chatId).map((m) =>
    m.id === messageId
      ? {
          ...m,
          translation: translation.trim(),
          autoTranslated: markAutoTranslated ? true : m.autoTranslated,
        }
      : m
  );
  saveLocalDirectMessages(chatId, updatedLocal);
  emitLocalChatUpdate(chatId);
}

export function deleteDirectChatLocally(chatId: string, uid: string): void {
  const existing = loadLocalDirectMessages(chatId);
  for (const m of existing) {
    addDeletedMessageId(chatId, m.id, uid);
  }
  saveLocalDirectMessages(chatId, []);
  emitLocalChatUpdate(chatId);
}

const lastTypingPushByChat = new Map<string, { isTyping: boolean; at: number }>();

export async function setTypingStatus(
  chatId: string,
  uid: string,
  isTyping: boolean,
  canSyncCloud: boolean
): Promise<void> {
  const now = Date.now();
  const prev = lastTypingPushByChat.get(chatId);
  if (prev && prev.isTyping === isTyping && (!isTyping || now - prev.at < 2100)) {
    return;
  }
  lastTypingPushByChat.set(chatId, { isTyping, at: now });

  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(BABELCALL_TYPING_EVENT, {
        detail: { chatId, typingUid: isTyping ? uid : '', typingAt: isTyping ? now : 0 },
      })
    );
  }

  if (!canSyncCloud || !chatId || !uid) return;
  try {
    await updateDoc(doc(db, 'directChats', chatId), {
      typingUid: isTyping ? uid : '',
      typingAt: isTyping ? now : 0,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-critical typing indicator failure (e.g. chat doc not created yet)
  }
}
