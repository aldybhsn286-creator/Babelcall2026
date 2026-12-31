import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Unsubscribe,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '../firebase';
import {
  ChatMessage,
  PeerState,
  RoomMessageDocument,
  RoomPeerDocument,
  RoomSignalDocument,
  RoomSignalType,
} from '../../shared/types';
import {
  SignalingAdapter,
  SignalingEvents,
  SignalingJoinParams,
  SignalingPeerPatch,
} from './types';

function makeSignalId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function sanitizeRoomId(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 16);
}

function sanitizeLang(raw: string): string {
  const clean = raw.toLowerCase().replace(/[^a-z]/g, '').slice(0, 8);
  return clean.length >= 2 ? clean : 'en';
}

export class FirestoreSignalingAdapter implements SignalingAdapter {
  readonly kind = 'firebase' as const;

  private readonly roomId: string;
  private readonly uid: string;
  private readonly peerId: string;
  private currentState: SignalingJoinParams;
  private unsubs: Unsubscribe[] = [];
  private disposed = false;
  private initialPeersDelivered = false;
  private knownPeers = new Map<string, PeerState>();
  private processedSignalIds = new Set<string>();
  private translatedMsgIds = new Set<string>();
  private pageHideHandler: (() => void) | null = null;

  constructor(
    joinParams: SignalingJoinParams,
    private readonly events: SignalingEvents
  ) {
    if (!joinParams.uid) {
      throw new Error('Google Sign-In is required for Firebase signaling.');
    }
    this.roomId = sanitizeRoomId(joinParams.roomId);
    this.uid = joinParams.uid;
    this.peerId = joinParams.peerId;
    this.currentState = { ...joinParams, roomId: this.roomId };
  }

  async connect(): Promise<void> {
    if (this.disposed) return;
    if (!this.roomId) {
      this.events.onStatus('error', 'Invalid room code.');
      this.events.onError('Invalid room code.');
      return;
    }

    this.events.onStatus('connecting');
    try {
      const roomRef = doc(db, 'rooms', this.roomId);
      const roomSnap = await getDoc(roomRef);
      if (this.disposed) return;

      if (!roomSnap.exists()) {
        await setDoc(roomRef, {
          roomId: this.roomId,
          mode: this.currentState.mode,
          createdBy: this.uid,
          active: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(roomRef, {
          mode: this.currentState.mode,
          active: true,
          updatedAt: serverTimestamp(),
        });
      }

      if (this.disposed) return;

      // Publish participant presence under /rooms/{roomId}/peers/{peerId}
      const myPeerRef = doc(db, 'rooms', this.roomId, 'peers', this.peerId);
      const peerPayload: RoomPeerDocument & { updatedAt: ReturnType<typeof serverTimestamp> } = {
        peerId: this.peerId,
        roomId: this.roomId,
        uid: this.uid,
        name: this.currentState.name.trim().slice(0, 48) || 'Caller',
        language: sanitizeLang(this.currentState.language),
        muted: this.currentState.muted,
        videoEnabled: this.currentState.videoEnabled,
        joinedAt: Date.now(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(myPeerRef, peerPayload);

      if (this.disposed) {
        void this.cleanupRoomData();
        return;
      }

      // Best-effort cleanup on mobile tab close / refresh
      this.pageHideHandler = () => {
        void deleteDoc(myPeerRef).catch(() => {});
      };
      window.addEventListener('pagehide', this.pageHideHandler);

      this.subscribeToPeers();
      this.subscribeToSignals();
      this.subscribeToMessages();

      this.events.onStatus('connected');
    } catch (err) {
      if (this.disposed) return;
      const msg = err instanceof Error ? err.message : 'Firebase signaling failed to connect.';
      this.events.onStatus('error', msg);
      this.events.onError(
        msg.includes('permission') || msg.includes('PERMISSION_DENIED')
          ? 'Firestore denied access under /rooms. Ensure your Google email is verified and rules are deployed, or switch to WebSocket signaling.'
          : `Firebase signaling error: ${msg}`
      );
    }
  }

  private subscribeToPeers(): void {
    const peersQ = query(
      collection(db, 'rooms', this.roomId, 'peers'),
      where('roomId', '==', this.roomId),
      limit(12)
    );

    const unsub = onSnapshot(
      peersQ,
      (snap) => {
        if (this.disposed) return;

        // Deduplicate by uid, preferring the newest joinedAt
        const rawPeers: PeerState[] = snap.docs.map((d) => {
          const data = d.data() as Partial<RoomPeerDocument>;
          return {
            peerId: String(data.peerId || d.id),
            uid: typeof data.uid === 'string' ? data.uid : undefined,
            name: String(data.name || 'Caller'),
            language: String(data.language || 'en'),
            muted: Boolean(data.muted),
            videoEnabled: Boolean(data.videoEnabled),
            joinedAt: typeof data.joinedAt === 'number' ? data.joinedAt : Date.now(),
          };
        });

        const byUid = new Map<string, PeerState>();
        for (const p of rawPeers) {
          if (p.peerId === this.peerId) {
            byUid.set(`self:${p.peerId}`, p);
            continue;
          }
          if (p.uid && p.uid === this.uid) continue;

          const key = p.uid || p.peerId;
          const prev = byUid.get(key);
          if (!prev || p.joinedAt >= prev.joinedAt) {
            byUid.set(key, p);
          }
        }

        const deduped = Array.from(byUid.values());
        const nextMap = new Map<string, PeerState>();
        for (const p of deduped) {
          nextMap.set(p.peerId, p);
        }

        if (!this.initialPeersDelivered) {
          this.initialPeersDelivered = true;
          this.knownPeers = nextMap;
          this.events.onRoomState({
            peers: deduped,
            messages: [],
            transcripts: [],
          });
          return;
        }

        for (const [oldId] of this.knownPeers) {
          if (oldId !== this.peerId && !nextMap.has(oldId)) {
            this.events.onPeerLeft(oldId);
          }
        }

        for (const [id, peer] of nextMap) {
          if (id === this.peerId) continue;
          const prev = this.knownPeers.get(id);
          if (!prev) {
            this.events.onPeerJoined(peer);
          } else if (
            prev.name !== peer.name ||
            prev.language !== peer.language ||
            prev.muted !== peer.muted ||
            prev.videoEnabled !== peer.videoEnabled
          ) {
            this.events.onPeerUpdated(peer);
          }
        }

        this.knownPeers = nextMap;
      },
      (err) => {
        if (this.disposed) return;
        this.events.onError(`Presence listener error: ${err.message}`);
      }
    );

    this.unsubs.push(unsub);
  }

  private subscribeToSignals(): void {
    const signalsQ = query(
      collection(db, 'rooms', this.roomId, 'signals'),
      where('roomId', '==', this.roomId),
      where('targetUid', '==', this.uid),
      limit(60)
    );

    const unsub = onSnapshot(
      signalsQ,
      (snap) => {
        if (this.disposed) return;
        const added = snap
          .docChanges()
          .filter((c) => c.type === 'added')
          .map((c) => c.doc);

        const typeOrder: Record<string, number> = {
          'rtc:offer': 1,
          'rtc:answer': 2,
          'rtc:ice': 3,
          'call:end': 4,
        };
        added.sort((a, b) => {
          const da = a.data();
          const dbData = b.data();
          const ta = da.createdAt?.toMillis?.() ?? 0;
          const tb = dbData.createdAt?.toMillis?.() ?? 0;
          if (ta !== tb) return ta - tb;
          return (typeOrder[da.type] ?? 9) - (typeOrder[dbData.type] ?? 9);
        });

        for (const sigDoc of added) {
          const data = sigDoc.data() as Partial<RoomSignalDocument>;
          const sigId = String(data.id || sigDoc.id);
          if (this.processedSignalIds.has(sigId)) continue;
          this.processedSignalIds.add(sigId);

          const targetPeerId = String(data.targetPeerId || '');
          if (targetPeerId && targetPeerId !== this.peerId && targetPeerId !== 'all') {
            continue;
          }

          const fromPeerId = String(data.fromPeerId || '');
          const type = String(data.type || '');

          if (type === 'rtc:offer' && data.sdp) {
            this.events.onOffer(fromPeerId, {
              type: (data.sdpType || 'offer') as RTCSdpType,
              sdp: String(data.sdp),
            });
          } else if (type === 'rtc:answer' && data.sdp) {
            this.events.onAnswer(fromPeerId, {
              type: (data.sdpType || 'answer') as RTCSdpType,
              sdp: String(data.sdp),
            });
          } else if (type === 'rtc:ice' && data.candidate) {
            this.events.onIceCandidate(fromPeerId, {
              candidate: String(data.candidate),
              sdpMid: data.sdpMid ? String(data.sdpMid) : null,
              sdpMLineIndex:
                typeof data.sdpMLineIndex === 'number' && data.sdpMLineIndex >= 0
                  ? data.sdpMLineIndex
                  : null,
            });
          } else if (type === 'call:end') {
            this.events.onCallEnded(fromPeerId, String(data.fromName || 'Caller'));
          }

          // Delete consumed signal immediately to keep /rooms/{roomId}/signals clean
          void deleteDoc(sigDoc.ref).catch(() => {});
        }
      },
      (err) => {
        if (this.disposed) return;
        this.events.onError(`Signaling stream error: ${err.message}`);
      }
    );

    this.unsubs.push(unsub);
  }

  private subscribeToMessages(): void {
    const messagesQ = query(
      collection(db, 'rooms', this.roomId, 'messages'),
      where('roomId', '==', this.roomId),
      limit(100)
    );

    const unsub = onSnapshot(
      messagesQ,
      (snap) => {
        if (this.disposed) return;
        for (const change of snap.docChanges()) {
          if (change.type !== 'added') continue;
          const data = change.doc.data() as Partial<RoomMessageDocument>;
          const msg: ChatMessage = {
            id: String(data.id || change.doc.id),
            senderId: String(data.senderId || ''),
            senderName: String(data.senderName || 'Caller'),
            sourceLang: String(data.sourceLang || 'en'),
            text: String(data.text || ''),
            translations: {},
            timestamp: typeof data.timestamp === 'number' ? data.timestamp : Date.now(),
          };
          this.events.onChatMessage(msg);

          const myLang = sanitizeLang(this.currentState.language);
          if (msg.sourceLang !== myLang && !this.translatedMsgIds.has(msg.id)) {
            this.translatedMsgIds.add(msg.id);
            void fetch('/api/translate/text', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                text: msg.text,
                sourceLang: msg.sourceLang,
                targetLang: myLang,
              }),
            })
              .then((res) => (res.ok ? res.json() : null))
              .then((json) => {
                if (json?.translation && !this.disposed) {
                  this.events.onChatTranslation(msg.id, myLang, String(json.translation));
                }
              })
              .catch(() => {});
          }
        }
      },
      () => {
        // Non-fatal if chat listener encounters an issue
      }
    );

    this.unsubs.push(unsub);
  }

  private async writeSignal(
    prefix: string,
    type: RoomSignalType,
    targetPeer: PeerState,
    extra: {
      sdpType?: string;
      sdp?: string;
      candidate?: string;
      sdpMid?: string;
      sdpMLineIndex?: number;
    }
  ): Promise<void> {
    if (!targetPeer.uid || this.disposed) return;
    const signalId = makeSignalId(prefix);
    const payload: RoomSignalDocument & { createdAt: ReturnType<typeof serverTimestamp> } = {
      id: signalId,
      roomId: this.roomId,
      type,
      fromPeerId: this.peerId,
      fromUid: this.uid,
      fromName: this.currentState.name.trim().slice(0, 48) || 'Caller',
      targetPeerId: targetPeer.peerId,
      targetUid: targetPeer.uid,
      sdpType: (extra.sdpType || '').slice(0, 16),
      sdp: (extra.sdp || '').slice(0, 25000),
      candidate: (extra.candidate || '').slice(0, 4096),
      sdpMid: (extra.sdpMid || '').slice(0, 32),
      sdpMLineIndex:
        typeof extra.sdpMLineIndex === 'number' && extra.sdpMLineIndex >= 0
          ? Math.min(32, extra.sdpMLineIndex)
          : -1,
      createdAt: serverTimestamp(),
    };

    try {
      await setDoc(doc(db, 'rooms', this.roomId, 'signals', signalId), payload);
    } catch (err) {
      if (!this.disposed) {
        this.events.onError(
          `Failed to send ${type}: ${err instanceof Error ? err.message : 'Unknown error'}`
        );
      }
    }
  }

  private async cleanupRoomData(): Promise<void> {
    const myPeerRef = doc(db, 'rooms', this.roomId, 'peers', this.peerId);
    const roomRef = doc(db, 'rooms', this.roomId);

    // 1. Delete own presence document
    await deleteDoc(myPeerRef).catch(() => {});

    // 2. Delete any pending signals we sent or received in this room
    try {
      const [sentSnap, recvSnap] = await Promise.all([
        getDocs(
          query(
            collection(db, 'rooms', this.roomId, 'signals'),
            where('roomId', '==', this.roomId),
            where('fromUid', '==', this.uid),
            limit(60)
          )
        ),
        getDocs(
          query(
            collection(db, 'rooms', this.roomId, 'signals'),
            where('roomId', '==', this.roomId),
            where('targetUid', '==', this.uid),
            limit(60)
          )
        ),
      ]);
      const deletions = [
        ...sentSnap.docs
          .filter((d) => d.data()?.type !== 'call:end')
          .map((d) => deleteDoc(d.ref).catch(() => {})),
        ...recvSnap.docs.map((d) => deleteDoc(d.ref).catch(() => {})),
      ];
      await Promise.all(deletions);
    } catch {
      // Best-effort cleanup
    }

    // 3. Mark room inactive when last peer leaves (never throws if peer already left)
    try {
      const remaining = await getDocs(
        query(
          collection(db, 'rooms', this.roomId, 'peers'),
          where('roomId', '==', this.roomId),
          limit(2)
        )
      );
      if (remaining.empty) {
        await updateDoc(roomRef, {
          active: false,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
    } catch {
      // Ignore cleanup race
    }
  }

  updatePeer(patch: SignalingPeerPatch): void {
    this.currentState = { ...this.currentState, ...patch };
    const safePatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (typeof patch.name === 'string') safePatch.name = patch.name.trim().slice(0, 48) || 'Caller';
    if (typeof patch.language === 'string') safePatch.language = sanitizeLang(patch.language);
    if (typeof patch.muted === 'boolean') safePatch.muted = patch.muted;
    if (typeof patch.videoEnabled === 'boolean') safePatch.videoEnabled = patch.videoEnabled;
    void updateDoc(doc(db, 'rooms', this.roomId, 'peers', this.peerId), safePatch).catch(() => {});
  }

  sendOffer(targetPeer: PeerState, sdp: RTCSessionDescriptionInit): void {
    void this.writeSignal('off', 'rtc:offer', targetPeer, {
      sdpType: sdp.type || 'offer',
      sdp: sdp.sdp || '',
    });
  }

  sendAnswer(targetPeer: PeerState, sdp: RTCSessionDescriptionInit): void {
    void this.writeSignal('ans', 'rtc:answer', targetPeer, {
      sdpType: sdp.type || 'answer',
      sdp: sdp.sdp || '',
    });
  }

  sendIceCandidate(targetPeer: PeerState, candidate: RTCIceCandidateInit): void {
    if (!candidate.candidate) return;
    void this.writeSignal('ice', 'rtc:ice', targetPeer, {
      candidate: candidate.candidate,
      sdpMid: candidate.sdpMid || '',
      sdpMLineIndex: typeof candidate.sdpMLineIndex === 'number' ? candidate.sdpMLineIndex : -1,
    });
  }

  sendChat(text: string): void {
    const clean = text.trim().slice(0, 1500);
    if (!clean || this.disposed) return;
    const msgId = makeSignalId('msg');
    const payload: RoomMessageDocument & { createdAt: ReturnType<typeof serverTimestamp> } = {
      id: msgId,
      roomId: this.roomId,
      senderId: this.peerId,
      senderUid: this.uid,
      senderName: this.currentState.name.trim().slice(0, 48) || 'Caller',
      sourceLang: sanitizeLang(this.currentState.language),
      text: clean,
      timestamp: Date.now(),
      createdAt: serverTimestamp(),
    };
    void setDoc(doc(db, 'rooms', this.roomId, 'messages', msgId), payload).catch(() => {});
  }

  sendCallEnd(remotePeer?: PeerState | null): void {
    if (remotePeer?.uid) {
      void this.writeSignal('end', 'call:end', remotePeer, {});
    }
  }

  disconnect(): void {
    this.disposed = true;
    for (const unsub of this.unsubs) {
      try {
        unsub();
      } catch {
        // Ignore
      }
    }
    this.unsubs = [];
    if (this.pageHideHandler) {
      window.removeEventListener('pagehide', this.pageHideHandler);
      this.pageHideHandler = null;
    }
    void this.cleanupRoomData();
  }
}
