import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';

export type OnlineGameType = 'ludo' | 'xo' | 'connect4';
export type LudoColor = 'red' | 'green' | 'yellow' | 'blue';
export type GameEventType = 'none' | 'dice' | 'step' | 'capture' | 'goal' | 'win' | 'skip';

export interface GameRoomState {
  roomId: string;
  gameType: OnlineGameType;
  hostUid: string;
  hostName: string;
  maxPlayers: 2 | 4;
  status: 'waiting' | 'playing' | 'finished';
  playerUids: string[];
  playerNames: Record<string, string>;
  playerColors: Record<string, string>;
  turnUid: string;
  diceValue?: number;
  diceSeq?: number;
  ludoPhase?: 'roll' | 'pick';
  consecutiveSixes?: number;
  ludoTokens?: Record<LudoColor, number[]>;
  xoCells?: string[];
  c4Cells?: number[];
  lastAction: string;
  lastEventSeq: number;
  lastEventType: GameEventType;
  winnerUid: string;
  winnerName: string;
  rematchSeq: number;
}

export function createEmptyLudoTokens(): Record<LudoColor, number[]> {
  return {
    red: [-1, -1, -1, -1],
    green: [-1, -1, -1, -1],
    yellow: [-1, -1, -1, -1],
    blue: [-1, -1, -1, -1],
  };
}

export function createEmptyXoCells(): string[] {
  return Array.from({ length: 9 }, () => '');
}

export function createEmptyC4Cells(): number[] {
  return Array.from({ length: 42 }, () => 0);
}

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateGameRoomCode(): string {
  let code = '';
  for (let i = 0; i < 6; i += 1) {
    code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return code;
}

export function normalizeGameRoomCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16);
}

export function getGameInviteUrl(roomId: string): string {
  if (typeof window === 'undefined') return `/?game=${roomId}`;
  return `${window.location.origin}/?game=${encodeURIComponent(roomId)}`;
}

export function getSeatColor(gameType: OnlineGameType, seatIdx: number, maxPlayers: 2 | 4): string {
  if (gameType === 'ludo') {
    const order: LudoColor[] = maxPlayers === 2 ? ['red', 'yellow'] : ['red', 'green', 'yellow', 'blue'];
    return order[seatIdx % order.length];
  }
  if (gameType === 'xo') {
    return seatIdx === 0 ? 'X' : 'O';
  }
  return seatIdx === 0 ? 'emerald' : 'amber';
}

export function getGameLabelAr(gameType: OnlineGameType): string {
  if (gameType === 'ludo') return 'لودو';
  if (gameType === 'xo') return 'إكس أو (XO)';
  return 'أربعة على التوالي';
}

export async function createGameRoom(params: {
  gameType: OnlineGameType;
  maxPlayers: 2 | 4;
  hostUid: string;
  hostName: string;
}): Promise<GameRoomState> {
  const roomId = generateGameRoomCode();
  const safeName = (params.hostName || 'لاعب').trim().slice(0, 48) || 'لاعب';
  const maxPlayers: 2 | 4 = params.gameType === 'ludo' ? params.maxPlayers : 2;
  const hostColor = getSeatColor(params.gameType, 0, maxPlayers);

  const initial: GameRoomState = {
    roomId,
    gameType: params.gameType,
    hostUid: params.hostUid,
    hostName: safeName,
    maxPlayers,
    status: 'waiting',
    playerUids: [params.hostUid],
    playerNames: { [params.hostUid]: safeName },
    playerColors: { [params.hostUid]: hostColor },
    turnUid: params.hostUid,
    diceValue: 6,
    diceSeq: 0,
    ludoPhase: 'roll',
    consecutiveSixes: 0,
    ...(params.gameType === 'ludo' ? { ludoTokens: createEmptyLudoTokens() } : {}),
    ...(params.gameType === 'xo' ? { xoCells: createEmptyXoCells() } : {}),
    ...(params.gameType === 'connect4' ? { c4Cells: createEmptyC4Cells() } : {}),
    lastAction: `${safeName} أنشأ الغرفة — بانتظار الأصدقاء`,
    lastEventSeq: 0,
    lastEventType: 'none',
    winnerUid: '',
    winnerName: '',
    rematchSeq: 0,
  };

  try {
    await setDoc(doc(db, 'gameRooms', roomId), {
      ...initial,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return initial;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `gameRooms/${roomId}`);
    throw err;
  }
}

export async function joinGameRoom(params: {
  roomId: string;
  userUid: string;
  userName: string;
}): Promise<GameRoomState> {
  const cleanId = normalizeGameRoomCode(params.roomId);
  if (cleanId.length < 4) {
    throw new Error('كود الغرفة غير صالح.');
  }
  const ref = doc(db, 'gameRooms', cleanId);
  const snap = await getDoc(ref).catch((err) => {
    handleFirestoreError(err, OperationType.GET, `gameRooms/${cleanId}`);
    throw err;
  });
  if (!snap.exists()) {
    throw new Error('لا توجد غرفة بهذا الكود.');
  }
  const room = snap.data() as GameRoomState;
  if (room.playerUids.includes(params.userUid)) {
    return room;
  }
  if (room.status !== 'waiting') {
    throw new Error('المباراة بدأت بالفعل في هذه الغرفة.');
  }
  if (room.playerUids.length >= room.maxPlayers) {
    throw new Error('هذه الغرفة ممتلئة.');
  }

  const safeName = (params.userName || 'صديق').trim().slice(0, 48) || 'صديق';
  const takenColors = new Set(Object.values(room.playerColors || {}));
  let assignedColor = getSeatColor(room.gameType, room.playerUids.length, room.maxPlayers);
  for (let i = 0; i < room.maxPlayers; i += 1) {
    const candidate = getSeatColor(room.gameType, i, room.maxPlayers);
    if (!takenColors.has(candidate)) {
      assignedColor = candidate;
      break;
    }
  }

  const nextUids = [...room.playerUids, params.userUid];
  const nextNames = { ...room.playerNames, [params.userUid]: safeName };
  const nextColors = { ...room.playerColors, [params.userUid]: assignedColor };
  const autoStart = nextUids.length >= room.maxPlayers;
  const nextStatus: GameRoomState['status'] = autoStart ? 'playing' : 'waiting';
  const nextAction = autoStart
    ? `${safeName} انضم — بدأت المباراة! دور ${room.playerNames[nextUids[0]] || room.hostName}`
    : `${safeName} انضم إلى الغرفة (${nextUids.length}/${room.maxPlayers})`;

  try {
    await updateDoc(ref, {
      playerUids: nextUids,
      playerNames: nextNames,
      playerColors: nextColors,
      status: nextStatus,
      turnUid: nextUids[0],
      lastAction: nextAction.slice(0, 160),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `gameRooms/${cleanId}`);
    throw err;
  }

  return {
    ...room,
    playerUids: nextUids,
    playerNames: nextNames,
    playerColors: nextColors,
    status: nextStatus,
    turnUid: nextUids[0],
    lastAction: nextAction,
  };
}

export async function startGameRoom(room: GameRoomState): Promise<void> {
  if (room.playerUids.length < 2) {
    throw new Error('يجب انضمام لاعب آخر على الأقل قبل بدء المباراة.');
  }
  const firstUid = room.playerUids[0];
  const firstName = room.playerNames[firstUid] || 'اللاعب 1';
  try {
    await updateDoc(doc(db, 'gameRooms', room.roomId), {
      status: 'playing',
      turnUid: firstUid,
      lastAction: `بدأت المباراة! دور ${firstName}`.slice(0, 160),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `gameRooms/${room.roomId}`);
    throw err;
  }
}

export async function pushGameTurnUpdate(
  roomId: string,
  patch: Partial<
    Pick<
      GameRoomState,
      | 'turnUid'
      | 'diceValue'
      | 'diceSeq'
      | 'ludoPhase'
      | 'consecutiveSixes'
      | 'ludoTokens'
      | 'xoCells'
      | 'c4Cells'
      | 'lastAction'
      | 'lastEventSeq'
      | 'lastEventType'
      | 'status'
      | 'winnerUid'
      | 'winnerName'
    >
  >
): Promise<void> {
  try {
    await updateDoc(doc(db, 'gameRooms', roomId), {
      ...patch,
      ...(patch.lastAction !== undefined ? { lastAction: patch.lastAction.slice(0, 160) } : {}),
      ...(patch.winnerName !== undefined ? { winnerName: patch.winnerName.slice(0, 48) } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `gameRooms/${roomId}`);
    throw err;
  }
}

export async function rematchGameRoom(room: GameRoomState): Promise<void> {
  const firstUid = room.playerUids[0] || room.hostUid;
  const firstName = room.playerNames[firstUid] || room.hostName;
  try {
    await updateDoc(doc(db, 'gameRooms', room.roomId), {
      status: 'playing',
      turnUid: firstUid,
      diceValue: 6,
      diceSeq: (room.diceSeq || 0) + 1,
      ludoPhase: 'roll',
      consecutiveSixes: 0,
      ...(room.gameType === 'ludo' ? { ludoTokens: createEmptyLudoTokens() } : {}),
      ...(room.gameType === 'xo' ? { xoCells: createEmptyXoCells() } : {}),
      ...(room.gameType === 'connect4' ? { c4Cells: createEmptyC4Cells() } : {}),
      lastAction: `جولة جديدة! دور ${firstName}`.slice(0, 160),
      lastEventSeq: (room.lastEventSeq || 0) + 1,
      lastEventType: 'none',
      winnerUid: '',
      winnerName: '',
      rematchSeq: (room.rematchSeq || 0) + 1,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `gameRooms/${room.roomId}`);
    throw err;
  }
}

export async function leaveGameRoom(room: GameRoomState, userUid: string): Promise<void> {
  const ref = doc(db, 'gameRooms', room.roomId);
  if (room.hostUid === userUid && room.playerUids.length <= 1) {
    await deleteDoc(ref).catch(() => {});
    return;
  }
  const nextUids = room.playerUids.filter((u) => u !== userUid);
  if (nextUids.length === 0) {
    await deleteDoc(ref).catch(() => {});
    return;
  }
  const nextNames = { ...room.playerNames };
  const nextColors = { ...room.playerColors };
  const leftName = nextNames[userUid] || 'لاعب';
  delete nextNames[userUid];
  delete nextColors[userUid];
  const nextTurn = nextUids.includes(room.turnUid) ? room.turnUid : nextUids[0];
  const nextStatus: GameRoomState['status'] =
    nextUids.length < 2 ? 'waiting' : room.status;
  await updateDoc(ref, {
    playerUids: nextUids,
    playerNames: nextNames,
    playerColors: nextColors,
    status: nextStatus,
    turnUid: nextTurn,
    lastAction: `${leftName} غادر الغرفة`.slice(0, 160),
    updatedAt: serverTimestamp(),
  }).catch(() => {});
}

export function subscribeGameRoom(
  roomId: string,
  onUpdate: (room: GameRoomState | null) => void
): () => void {
  const cleanId = normalizeGameRoomCode(roomId);
  if (!cleanId) {
    onUpdate(null);
    return () => {};
  }
  return onSnapshot(
    doc(db, 'gameRooms', cleanId),
    (snap) => {
      if (!snap.exists()) {
        onUpdate(null);
        return;
      }
      onUpdate(snap.data() as GameRoomState);
    },
    (err) => {
      console.warn('Game room listener warning:', err);
    }
  );
}

export function subscribeMyGameRooms(
  userUid: string,
  onUpdate: (rooms: GameRoomState[]) => void
): () => void {
  if (!userUid || userUid === 'guest_local') {
    onUpdate([]);
    return () => {};
  }
  const q = query(
    collection(db, 'gameRooms'),
    where('playerUids', 'array-contains', userUid),
    limit(10)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as GameRoomState)
        .filter((r) => r.status !== 'finished');
      onUpdate(list);
    },
    () => {
      onUpdate([]);
    }
  );
}
