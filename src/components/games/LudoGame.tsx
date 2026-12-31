import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  Copy,
  Crown,
  LogOut,
  RotateCcw,
  Shield,
  Trophy,
  Users,
  Wifi,
} from 'lucide-react';
import {
  GameRoomState,
  LudoColor,
  pushGameTurnUpdate,
  rematchGameRoom,
} from '../../lib/gameRoomService';
import { copyTextToClipboard } from '../../utils/share';
import { gameSfx } from './gameAudio';
import { updateGamesStats } from './gameStats';

type LudoMode = '2p-ai' | '4p-ai' | '2p-local' | '4p-local';

interface PlayerConfig {
  uid: string;
  color: LudoColor;
  name: string;
  isAI: boolean;
  startIndex: number;
  hex: string;
  darkHex: string;
  lightHex: string;
  softBg: string;
}

const COLOR_META: Record<
  LudoColor,
  { name: string; hex: string; darkHex: string; lightHex: string; softBg: string; startIndex: number }
> = {
  red: { name: 'الأحمر', hex: '#EF4444', darkHex: '#991B1B', lightHex: '#FCA5A5', softBg: '#FEE2E2', startIndex: 0 },
  green: { name: 'الأخضر', hex: '#10B981', darkHex: '#047857', lightHex: '#6EE7B7', softBg: '#D1FAE5', startIndex: 13 },
  yellow: { name: 'الأصفر', hex: '#F59E0B', darkHex: '#B45309', lightHex: '#FDE68A', softBg: '#FEF3C7', startIndex: 26 },
  blue: { name: 'الأزرق', hex: '#3B82F6', darkHex: '#1D4ED8', lightHex: '#93C5FD', softBg: '#DBEAFE', startIndex: 39 },
};

// Authentic 52-cell clockwise outer loop on a 15x15 grid ([row, col])
const MAIN_PATH: [number, number][] = [
  [6, 1], [6, 2], [6, 3], [6, 4], [6, 5],
  [5, 6], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6],
  [0, 7], [0, 8],
  [1, 8], [2, 8], [3, 8], [4, 8], [5, 8],
  [6, 9], [6, 10], [6, 11], [6, 12], [6, 13], [6, 14],
  [7, 14], [8, 14],
  [8, 13], [8, 12], [8, 11], [8, 10], [8, 9],
  [9, 8], [10, 8], [11, 8], [12, 8], [13, 8], [14, 8],
  [14, 7], [14, 6],
  [13, 6], [12, 6], [11, 6], [10, 6], [9, 6],
  [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0],
  [7, 0], [6, 0],
];

const HOME_PATHS: Record<LudoColor, [number, number][]> = {
  red: [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5], [7, 6]],
  green: [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7], [6, 7]],
  yellow: [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9], [7, 8]],
  blue: [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7], [8, 7]],
};

const YARD_SLOTS: Record<LudoColor, [number, number][]> = {
  red: [[1.65, 1.65], [1.65, 3.35], [3.35, 1.65], [3.35, 3.35]],
  green: [[1.65, 10.65], [1.65, 12.35], [3.35, 10.65], [3.35, 12.35]],
  yellow: [[10.65, 10.65], [10.65, 12.35], [12.35, 10.65], [12.35, 12.35]],
  blue: [[10.65, 1.65], [10.65, 3.35], [12.35, 1.65], [12.35, 3.35]],
};

const SAFE_INDICES = new Set([0, 8, 13, 21, 26, 34, 39, 47]);

type TokensState = Record<LudoColor, number[]>;

function buildLocalPlayers(mode: LudoMode): PlayerConfig[] {
  const mk = (color: LudoColor, isAI: boolean, idx: number): PlayerConfig => ({
    uid: `local_${idx}`,
    color,
    isAI,
    ...COLOR_META[color],
  });
  if (mode === '2p-ai') return [mk('red', false, 0), mk('yellow', true, 1)];
  if (mode === '2p-local') return [mk('red', false, 0), mk('yellow', false, 1)];
  if (mode === '4p-ai') return [mk('red', false, 0), mk('green', true, 1), mk('yellow', true, 2), mk('blue', true, 3)];
  return [mk('red', false, 0), mk('green', false, 1), mk('yellow', false, 2), mk('blue', false, 3)];
}

function createInitialTokens(): TokensState {
  return {
    red: [-1, -1, -1, -1],
    green: [-1, -1, -1, -1],
    yellow: [-1, -1, -1, -1],
    blue: [-1, -1, -1, -1],
  };
}

function getMainIndex(color: LudoColor, relStep: number): number {
  return (COLOR_META[color].startIndex + relStep) % 52;
}

function getTokenGridCoord(color: LudoColor, relStep: number, tokenIdx: number): [number, number] {
  if (relStep === -1) return YARD_SLOTS[color][tokenIdx];
  if (relStep >= 0 && relStep <= 50) return MAIN_PATH[getMainIndex(color, relStep)];
  if (relStep >= 51 && relStep <= 55) return HOME_PATHS[color][relStep - 51];
  const offsets: [number, number][] = [
    [-0.22, -0.22], [-0.22, 0.22], [0.22, -0.22], [0.22, 0.22],
  ];
  const [dr, dc] = offsets[tokenIdx];
  return [7 + dr, 7 + dc];
}

function getValidTokenIndices(steps: number[], roll: number): number[] {
  const valid: number[] = [];
  steps.forEach((pos, idx) => {
    if (pos === 56) return;
    if (pos === -1) {
      if (roll === 6) valid.push(idx);
    } else if (pos + roll <= 56) {
      valid.push(idx);
    }
  });
  return valid;
}

function isCellThreatened(
  myColor: LudoColor,
  absCell: number,
  players: PlayerConfig[],
  tokens: TokensState
): boolean {
  if (SAFE_INDICES.has(absCell)) return false;
  for (const other of players) {
    if (other.color === myColor) continue;
    for (const s of tokens[other.color]) {
      if (s < 0 || s > 50) continue;
      const otherAbs = getMainIndex(other.color, s);
      const dist = (absCell - otherAbs + 52) % 52;
      if (dist >= 1 && dist <= 6) return true;
    }
  }
  return false;
}

const DIE_PIPS: Record<number, [number, number][]> = {
  1: [[50, 50]],
  2: [[28, 28], [72, 72]],
  3: [[28, 28], [50, 50], [72, 72]],
  4: [[28, 28], [72, 28], [28, 72], [72, 72]],
  5: [[28, 28], [72, 28], [50, 50], [28, 72], [72, 72]],
  6: [[28, 23], [72, 23], [28, 50], [72, 50], [28, 77], [72, 77]],
};

function Dice3D({
  value,
  rolling,
  colorHex,
  darkHex,
  pulse,
}: {
  value: number;
  rolling: boolean;
  colorHex: string;
  darkHex: string;
  pulse?: boolean;
}) {
  const pips = DIE_PIPS[Math.max(1, Math.min(6, value || 1))] || DIE_PIPS[1];
  return (
    <div
      className={`relative rounded-2xl p-[3px] shadow-xl transition-transform ${
        rolling ? 'animate-[spin_0.35s_linear_infinite] scale-110' : pulse ? 'animate-pulse ring-4 ring-white/25' : ''
      }`}
      style={{
        background: `linear-gradient(145deg, ${colorHex}, ${darkHex})`,
      }}
    >
      <svg
        viewBox="0 0 100 100"
        className="w-13 h-13 rounded-[13px] block"
        style={{
          background: 'linear-gradient(145deg, #FFFFFF 0%, #E2E8F0 100%)',
        }}
      >
        <rect x="4" y="4" width="92" height="92" rx="18" fill="none" stroke="rgba(255,255,255,0.85)" strokeWidth="4" />
        {pips.map(([cx, cy], i) => (
          <g key={i}>
            <circle cx={cx} cy={cy + 2} r="9.5" fill="rgba(0,0,0,0.18)" />
            <circle cx={cx} cy={cy} r="9.2" fill={colorHex} />
            <circle cx={cx - 2.5} cy={cy - 2.5} r="2.6" fill="rgba(255,255,255,0.55)" />
          </g>
        ))}
      </svg>
    </div>
  );
}

const CONFETTI_COLORS = ['#25D366', '#F59E0B', '#EF4444', '#3B82F6', '#EC4899', '#A855F7'];

export function LudoGame({
  onlineRoom,
  currentUid,
  onWin,
  onOpenOnlineLobby,
  onLeaveRoom,
  onToast,
}: {
  onlineRoom?: GameRoomState | null;
  currentUid?: string;
  onWin?: () => void;
  onOpenOnlineLobby?: () => void;
  onLeaveRoom?: () => void;
  onToast?: (msg: string) => void;
}) {
  const isOnline = Boolean(onlineRoom && onlineRoom.gameType === 'ludo');

  const [mode, setMode] = useState<LudoMode>('2p-ai');
  const [localPlayers, setLocalPlayers] = useState<PlayerConfig[]>(() => buildLocalPlayers('2p-ai'));
  const [localTokens, setLocalTokens] = useState<TokensState>(() => createInitialTokens());
  const [localTurnIdx, setLocalTurnIdx] = useState(0);
  const [localDice, setLocalDice] = useState(6);
  const [localPhase, setLocalPhase] = useState<'roll' | 'pick' | 'won'>('roll');
  const [localSixes, setLocalSixes] = useState(0);
  const [localWinner, setLocalWinner] = useState<PlayerConfig | null>(null);
  const [localNote, setLocalNote] = useState('اضغط على النرد للبدء');

  const [animatingDice, setAnimatingDice] = useState(false);
  const [displayDice, setDisplayDice] = useState(6);
  const [hopping, setHopping] = useState(false);
  const [captureFlash, setCaptureFlash] = useState(false);

  const aiTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastRemoteDiceSeqRef = useRef<number>(onlineRoom?.diceSeq || 0);
  const lastRemoteEventSeqRef = useRef<number>(onlineRoom?.lastEventSeq || 0);
  const hopCancelRef = useRef(false);

  // Derive unified players / tokens / turn for both local and online modes
  const players = useMemo<PlayerConfig[]>(() => {
    if (isOnline && onlineRoom) {
      return onlineRoom.playerUids.map((uid) => {
        const rawColor = (onlineRoom.playerColors[uid] || 'red') as LudoColor;
        const c: LudoColor = COLOR_META[rawColor] ? rawColor : 'red';
        return {
          ...COLOR_META[c],
          uid,
          color: c,
          name: onlineRoom.playerNames[uid] || COLOR_META[c].name,
          isAI: false,
        };
      });
    }
    return localPlayers;
  }, [isOnline, onlineRoom, localPlayers]);

  const tokens: TokensState = isOnline && onlineRoom?.ludoTokens
    ? {
        red: onlineRoom.ludoTokens.red || [-1, -1, -1, -1],
        green: onlineRoom.ludoTokens.green || [-1, -1, -1, -1],
        yellow: onlineRoom.ludoTokens.yellow || [-1, -1, -1, -1],
        blue: onlineRoom.ludoTokens.blue || [-1, -1, -1, -1],
      }
    : localTokens;

  const turnIdx = isOnline && onlineRoom
    ? Math.max(0, players.findIndex((p) => p.uid === onlineRoom.turnUid))
    : localTurnIdx;

  const activePlayer = players[turnIdx] || players[0];
  const isMyTurn = isOnline
    ? Boolean(onlineRoom && onlineRoom.status === 'playing' && onlineRoom.turnUid === currentUid)
    : !activePlayer.isAI;

  const phase: 'roll' | 'pick' | 'won' = isOnline && onlineRoom
    ? onlineRoom.status === 'finished'
      ? 'won'
      : onlineRoom.ludoPhase || 'roll'
    : localPhase;

  const effectiveDice = isOnline && onlineRoom ? onlineRoom.diceValue || 6 : localDice;
  const winner: PlayerConfig | null = isOnline && onlineRoom?.status === 'finished'
    ? players.find((p) => p.uid === onlineRoom.winnerUid) || null
    : localWinner;

  const statusNote = isOnline && onlineRoom ? onlineRoom.lastAction : localNote;
  const consecutiveSixes = isOnline && onlineRoom ? onlineRoom.consecutiveSixes || 0 : localSixes;

  const validTokens = useMemo(() => {
    if (phase !== 'pick' || !activePlayer) return [];
    return getValidTokenIndices(tokens[activePlayer.color], effectiveDice);
  }, [phase, activePlayer, tokens, effectiveDice]);

  // Keep visible dice synced with remote updates and animate remote rolls
  useEffect(() => {
    if (!isOnline || !onlineRoom) {
      setDisplayDice(localDice);
      return;
    }
    const seq = onlineRoom.diceSeq || 0;
    if (seq !== lastRemoteDiceSeqRef.current) {
      lastRemoteDiceSeqRef.current = seq;
      if (onlineRoom.turnUid !== currentUid) {
        gameSfx.dice();
        setAnimatingDice(true);
        let ticks = 0;
        const iv = window.setInterval(() => {
          ticks += 1;
          setDisplayDice(Math.floor(Math.random() * 6) + 1);
          if (ticks >= 5) {
            window.clearInterval(iv);
            setAnimatingDice(false);
            setDisplayDice(onlineRoom.diceValue || 6);
          }
        }, 60);
        return () => window.clearInterval(iv);
      }
      setDisplayDice(onlineRoom.diceValue || 6);
    } else if (!animatingDice) {
      setDisplayDice(onlineRoom.diceValue || 6);
    }
  }, [isOnline, onlineRoom, currentUid, localDice, animatingDice]);

  // Play SFX when remote player acts
  useEffect(() => {
    if (!isOnline || !onlineRoom) return;
    const seq = onlineRoom.lastEventSeq || 0;
    if (seq === lastRemoteEventSeqRef.current) return;
    lastRemoteEventSeqRef.current = seq;
    if (onlineRoom.lastEventType === 'capture') {
      gameSfx.capture();
      setCaptureFlash(true);
      window.setTimeout(() => setCaptureFlash(false), 380);
    } else if (onlineRoom.lastEventType === 'goal') {
      gameSfx.match();
    } else if (onlineRoom.lastEventType === 'win') {
      gameSfx.win();
      if (onlineRoom.winnerUid === currentUid) {
        updateGamesStats((s) => ({ ...s, ludoWins: s.ludoWins + 1 }));
        onWin?.();
      }
    } else if (onlineRoom.lastEventType === 'step') {
      gameSfx.step();
    }
  }, [isOnline, onlineRoom, currentUid, onWin]);

  useEffect(() => {
    return () => {
      hopCancelRef.current = true;
      if (aiTimerRef.current) clearTimeout(aiTimerRef.current);
    };
  }, []);

  const resetLocal = useCallback((nextMode: LudoMode) => {
    hopCancelRef.current = true;
    if (aiTimerRef.current) clearTimeout(aiTimerRef.current);
    const nextPlayers = buildLocalPlayers(nextMode);
    setMode(nextMode);
    setLocalPlayers(nextPlayers);
    setLocalTokens(createInitialTokens());
    setLocalTurnIdx(0);
    setLocalDice(6);
    setDisplayDice(6);
    setAnimatingDice(false);
    setHopping(false);
    setLocalPhase('roll');
    setLocalSixes(0);
    setLocalWinner(null);
    setLocalNote(`دور ${nextPlayers[0].name} — ارمِ النرد`);
    window.setTimeout(() => {
      hopCancelRef.current = false;
    }, 30);
  }, []);

  const applyMoveResult = useCallback(
    async (
      playerIdx: number,
      tokenIdx: number,
      roll: number,
      baseTokens: TokensState,
      baseSixes: number
    ) => {
      const player = players[playerIdx];
      if (!player) return;

      const curPos = baseTokens[player.color][tokenIdx];
      const targetPos = curPos === -1 ? 0 : curPos + roll;

      // Local hop-by-hop visual animation!
      setHopping(true);
      if (!isOnline && curPos !== -1) {
        hopCancelRef.current = false;
        for (let step = curPos + 1; step <= targetPos; step += 1) {
          if (hopCancelRef.current) break;
          setLocalTokens((prev) => ({
            ...prev,
            [player.color]: prev[player.color].map((v, i) => (i === tokenIdx ? step : v)),
          }));
          gameSfx.step();
          await new Promise((r) => window.setTimeout(r, 115));
        }
      }
      setHopping(false);

      const next: TokensState = {
        red: [...baseTokens.red],
        green: [...baseTokens.green],
        yellow: [...baseTokens.yellow],
        blue: [...baseTokens.blue],
      };
      next[player.color][tokenIdx] = targetPos;

      let captured = false;
      const reachedGoal = targetPos === 56;
      if (targetPos >= 0 && targetPos <= 50) {
        const absCell = getMainIndex(player.color, targetPos);
        if (!SAFE_INDICES.has(absCell)) {
          for (const other of players) {
            if (other.color === player.color) continue;
            next[other.color] = next[other.color].map((oppStep) => {
              if (oppStep >= 0 && oppStep <= 50 && getMainIndex(other.color, oppStep) === absCell) {
                captured = true;
                return -1;
              }
              return oppStep;
            });
          }
        }
      }

      const finishedAll = next[player.color].every((s) => s === 56);
      const bonusRoll = !finishedAll && (captured || reachedGoal || roll === 6);
      const nextTurnIdx = bonusRoll ? playerIdx : (playerIdx + 1) % players.length;
      const nextSixes = roll === 6 && bonusRoll ? baseSixes : 0;

      let note = `دور ${players[nextTurnIdx].name}`;
      let eventType: GameRoomState['lastEventType'] = 'step';
      if (finishedAll) {
        note = `🎉 فاز ${player.name}!`;
        eventType = 'win';
      } else if (captured) {
        note = `⚔️ أكل ${player.name} قطعة! رمية إضافية`;
        eventType = 'capture';
      } else if (reachedGoal) {
        note = `🏁 وصل ${player.name} للبيت! رمية إضافية`;
        eventType = 'goal';
      } else if (roll === 6) {
        note = `🎲 رقم 6! رمية إضافية لـ ${player.name}`;
      }

      if (captured) {
        setCaptureFlash(true);
        window.setTimeout(() => setCaptureFlash(false), 380);
        gameSfx.capture();
      } else if (reachedGoal) {
        gameSfx.match();
      } else if (finishedAll) {
        gameSfx.win();
      } else {
        gameSfx.step();
      }

      if (isOnline && onlineRoom) {
        await pushGameTurnUpdate(onlineRoom.roomId, {
          ludoTokens: next,
          turnUid: players[nextTurnIdx].uid,
          ludoPhase: 'roll',
          consecutiveSixes: nextSixes,
          lastAction: note,
          lastEventSeq: (onlineRoom.lastEventSeq || 0) + 1,
          lastEventType: eventType,
          status: finishedAll ? 'finished' : 'playing',
          winnerUid: finishedAll ? player.uid : '',
          winnerName: finishedAll ? player.name : '',
        }).catch(() => {
          onToast?.('تعذّرت مزامنة الحركة مع الغرفة. حاول مجدداً.');
        });
        return;
      }

      setLocalTokens(next);
      setLocalPhase(finishedAll ? 'won' : 'roll');
      setLocalSixes(nextSixes);
      setLocalNote(note);
      if (finishedAll) {
        setLocalWinner(player);
        if (!player.isAI) {
          updateGamesStats((s) => ({ ...s, ludoWins: s.ludoWins + 1 }));
          onWin?.();
        }
      } else {
        setLocalTurnIdx(nextTurnIdx);
      }
    },
    [players, isOnline, onlineRoom, onWin, onToast]
  );

  const pickBestAiToken = useCallback(
    (player: PlayerConfig, valid: number[], roll: number, curTokens: TokensState): number => {
      let best = valid[0];
      let bestScore = -1e9;
      for (const idx of valid) {
        const pos = curTokens[player.color][idx];
        const nextPos = pos === -1 ? 0 : pos + roll;
        let score = nextPos * 1.8;

        if (pos === -1) score += 95;
        if (nextPos === 56) score += 260;
        if (nextPos >= 51) score += 80;

        // Reward escaping an active threat!
        if (pos >= 0 && pos <= 50 && isCellThreatened(player.color, getMainIndex(player.color, pos), players, curTokens)) {
          score += 90;
        }

        if (nextPos >= 0 && nextPos <= 50) {
          const abs = getMainIndex(player.color, nextPos);
          if (SAFE_INDICES.has(abs)) score += 50;
          else {
            for (const other of players) {
              if (other.color === player.color) continue;
              if (curTokens[other.color].some((o) => o >= 0 && o <= 50 && getMainIndex(other.color, o) === abs)) {
                score += 210;
              }
            }
            if (isCellThreatened(player.color, abs, players, curTokens)) {
              score -= 65;
            }
          }
        }

        if (score > bestScore) {
          bestScore = score;
          best = idx;
        }
      }
      return best;
    },
    [players]
  );

  const handleRoll = useCallback(() => {
    if (winner || animatingDice || hopping || phase !== 'roll') return;
    if (isOnline && !isMyTurn) return;

    gameSfx.dice();
    setAnimatingDice(true);
    const finalRoll = Math.floor(Math.random() * 6) + 1;

    let ticks = 0;
    const anim = window.setInterval(() => {
      ticks += 1;
      setDisplayDice(Math.floor(Math.random() * 6) + 1);
      if (ticks >= 7) {
        window.clearInterval(anim);
        setDisplayDice(finalRoll);
        setAnimatingDice(false);

        const nextSixCount = finalRoll === 6 ? consecutiveSixes + 1 : 0;

        // Classic 3-consecutive-sixes penalty
        if (nextSixCount >= 3) {
          const nextIdx = (turnIdx + 1) % players.length;
          const note = `⚠️ ثلاث ستّات متتالية! يخسر ${activePlayer.name} دوره`;
          if (isOnline && onlineRoom) {
            void pushGameTurnUpdate(onlineRoom.roomId, {
              diceValue: finalRoll,
              diceSeq: (onlineRoom.diceSeq || 0) + 1,
              ludoPhase: 'roll',
              consecutiveSixes: 0,
              turnUid: players[nextIdx].uid,
              lastAction: note,
              lastEventSeq: (onlineRoom.lastEventSeq || 0) + 1,
              lastEventType: 'skip',
            });
            return;
          }
          setLocalDice(finalRoll);
          setLocalSixes(0);
          setLocalNote(note);
          aiTimerRef.current = setTimeout(() => {
            setLocalTurnIdx(nextIdx);
            setLocalNote(`دور ${players[nextIdx].name}`);
          }, 900);
          return;
        }

        const valid = getValidTokenIndices(tokens[activePlayer.color], finalRoll);
        if (valid.length === 0) {
          const nextIdx = (turnIdx + 1) % players.length;
          const note = `لا توجد حركة للرقم ${finalRoll} — دور ${players[nextIdx].name}`;
          if (isOnline && onlineRoom) {
            void pushGameTurnUpdate(onlineRoom.roomId, {
              diceValue: finalRoll,
              diceSeq: (onlineRoom.diceSeq || 0) + 1,
              ludoPhase: 'roll',
              consecutiveSixes: 0,
              turnUid: players[nextIdx].uid,
              lastAction: note,
              lastEventSeq: (onlineRoom.lastEventSeq || 0) + 1,
              lastEventType: 'skip',
            });
            return;
          }
          setLocalDice(finalRoll);
          setLocalSixes(0);
          setLocalNote(note);
          aiTimerRef.current = setTimeout(() => {
            setLocalTurnIdx(nextIdx);
          }, 680);
          return;
        }

        if (!isOnline && activePlayer.isAI) {
          setLocalDice(finalRoll);
          setLocalSixes(nextSixCount);
          const chosen = pickBestAiToken(activePlayer, valid, finalRoll, tokens);
          aiTimerRef.current = setTimeout(() => {
            void applyMoveResult(turnIdx, chosen, finalRoll, tokens, nextSixCount);
          }, 420);
          return;
        }

        if (valid.length === 1) {
          if (isOnline && onlineRoom) {
            // Update dice first then immediately auto-move single valid piece
            void applyMoveResult(turnIdx, valid[0], finalRoll, tokens, nextSixCount);
            return;
          }
          setLocalDice(finalRoll);
          setLocalSixes(nextSixCount);
          aiTimerRef.current = setTimeout(() => {
            void applyMoveResult(turnIdx, valid[0], finalRoll, tokens, nextSixCount);
          }, 220);
          return;
        }

        const pickNote = `${activePlayer.name}: اختر قطعة لتحريكها (${finalRoll})`;
        if (isOnline && onlineRoom) {
          void pushGameTurnUpdate(onlineRoom.roomId, {
            diceValue: finalRoll,
            diceSeq: (onlineRoom.diceSeq || 0) + 1,
            ludoPhase: 'pick',
            consecutiveSixes: nextSixCount,
            lastAction: pickNote,
            lastEventSeq: (onlineRoom.lastEventSeq || 0) + 1,
            lastEventType: 'dice',
          });
          return;
        }
        setLocalDice(finalRoll);
        setLocalSixes(nextSixCount);
        setLocalPhase('pick');
        setLocalNote(pickNote);
      }
    }, 58);
  }, [
    winner,
    animatingDice,
    hopping,
    phase,
    isOnline,
    isMyTurn,
    consecutiveSixes,
    turnIdx,
    players,
    activePlayer,
    tokens,
    onlineRoom,
    pickBestAiToken,
    applyMoveResult,
  ]);

  // Automatic AI turn trigger (local mode only)
  useEffect(() => {
    if (isOnline || winner || animatingDice || hopping || phase !== 'roll' || !activePlayer.isAI) return;
    aiTimerRef.current = setTimeout(() => {
      handleRoll();
    }, 620);
    return () => {
      if (aiTimerRef.current) clearTimeout(aiTimerRef.current);
    };
  }, [isOnline, turnIdx, phase, animatingDice, hopping, winner, activePlayer.isAI, handleRoll]);

  const renderedTokens = useMemo(() => {
    const bucket = new Map<string, { color: LudoColor; idx: number; row: number; col: number }[]>();
    for (const p of players) {
      tokens[p.color].forEach((step, idx) => {
        const [r, c] = getTokenGridCoord(p.color, step, idx);
        const key = `${r.toFixed(1)},${c.toFixed(1)}`;
        const arr = bucket.get(key) || [];
        arr.push({ color: p.color, idx, row: r, col: c });
        bucket.set(key, arr);
      });
    }
    const list: {
      color: LudoColor;
      idx: number;
      x: number;
      y: number;
      scale: number;
      movable: boolean;
      stackCount: number;
      showBadge: boolean;
    }[] = [];
    bucket.forEach((items) => {
      items.forEach((it, order) => {
        const spread = items.length > 1 ? 0.17 : 0;
        const angle = (order * 2 * Math.PI) / Math.max(1, items.length);
        const x = it.col + 0.5 + Math.cos(angle) * spread;
        const y = it.row + 0.5 + Math.sin(angle) * spread;
        const movable =
          phase === 'pick' &&
          !hopping &&
          isMyTurn &&
          it.color === activePlayer.color &&
          validTokens.includes(it.idx);
        list.push({
          color: it.color,
          idx: it.idx,
          x,
          y,
          scale: items.length > 1 ? 0.8 : 1,
          movable,
          stackCount: items.length,
          showBadge: items.length > 1 && order === items.length - 1,
        });
      });
    });
    list.sort((a, b) => Number(a.movable) - Number(b.movable));
    return list;
  }, [players, tokens, phase, hopping, isMyTurn, activePlayer, validTokens]);

  const handleCopyRoomCode = async () => {
    if (!onlineRoom) return;
    const ok = await copyTextToClipboard(onlineRoom.roomId);
    if (ok) onToast?.('تم نسخ كود الغرفة');
  };

  return (
    <div className="space-y-3.5 relative">
      {/* Online Room Header OR Mode Selector */}
      {isOnline && onlineRoom ? (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-[#0A332C] border border-[#25D366]/40">
          <div className="flex items-center gap-2 min-w-0">
            <Wifi className="w-4 h-4 text-[#25D366] animate-pulse shrink-0" />
            <span className="text-xs font-bold text-emerald-100">مباشر أونلاين</span>
            <button
              type="button"
              onClick={() => void handleCopyRoomCode()}
              dir="ltr"
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-black/30 text-[11px] font-mono font-bold text-[#25D366] cursor-pointer"
            >
              <span>{onlineRoom.roomId}</span>
              <Copy className="w-3 h-3" />
            </button>
          </div>

          <button
            type="button"
            onClick={onLeaveRoom}
            className="px-2.5 py-1 rounded-lg bg-red-950/50 hover:bg-red-950/70 text-red-300 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <LogOut className="w-3 h-3" />
            <span>مغادرة</span>
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#182329] border border-white/5">
            {(
              [
                { id: '2p-ai', label: '2 × ذكاء', icon: Bot },
                { id: '4p-ai', label: '4 × ذكاء', icon: Bot },
                { id: '2p-local', label: 'لاعبان', icon: Users },
                { id: '4p-local', label: '4 لاعبين', icon: Users },
              ] as { id: LudoMode; label: string; icon: typeof Bot }[]
            ).map((m) => {
              const Icon = m.icon;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    gameSfx.tap();
                    resetLocal(m.id);
                  }}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                    mode === m.id
                      ? 'bg-[#25D366] text-[#0B141A]'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{m.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5">
            {onOpenOnlineLobby && (
              <button
                type="button"
                onClick={() => {
                  gameSfx.tap();
                  onOpenOnlineLobby();
                }}
                className="px-3 py-1.5 rounded-lg bg-[#25D366]/15 hover:bg-[#25D366]/25 border border-[#25D366]/40 text-xs font-bold text-[#25D366] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Users className="w-3.5 h-3.5" />
                <span>العب مع صديق</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                gameSfx.tap();
                resetLocal(mode);
              }}
              className="px-2.5 py-1.5 rounded-lg bg-[#182329] hover:bg-white/10 border border-white/5 text-xs font-semibold text-ink inline-flex items-center gap-1 cursor-pointer"
              aria-label="إعادة الضبط"
            >
              <RotateCcw className="w-3.5 h-3.5 text-[#25D366]" />
            </button>
          </div>
        </div>
      )}

      {/* Players Progress Cards */}
      <div className={`grid gap-2 ${players.length === 2 ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-4'}`}>
        {players.map((p, i) => {
          const homeCount = tokens[p.color].filter((s) => s === 56).length;
          const isTurn = !winner && i === turnIdx;
          const isMe = isOnline && p.uid === currentUid;
          return (
            <div
              key={`${p.uid}-${p.color}`}
              className={`px-3 py-2 rounded-xl bg-[#182329] border flex items-center justify-between gap-2 transition-all ${
                isTurn ? 'scale-[1.03] shadow-lg' : 'border-white/5 opacity-75'
              }`}
              style={isTurn ? { borderColor: p.hex, boxShadow: `0 0 18px ${p.hex}33` } : undefined}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-3.5 h-3.5 rounded-full shrink-0 ring-2 ring-white/25"
                  style={{ background: `linear-gradient(145deg, ${p.lightHex}, ${p.hex}, ${p.darkHex})` }}
                />
                <span dir="auto" data-no-translate="true" className="text-xs font-bold text-ink truncate">
                  {p.name}
                  {isMe ? ' (أنت)' : p.isAI ? ' (ذكاء)' : ''}
                </span>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <span className="text-[11px] font-mono font-bold text-ink-muted tabular-nums">
                  {homeCount}/4
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Luxury 15x15 Ludo Classic Pro SVG Board */}
      <div
        className={`relative w-full max-w-[448px] mx-auto rounded-[22px] p-2 bg-gradient-to-br from-[#2B3D47] via-[#1B2830] to-[#0F1C24] shadow-[0_20px_50px_rgba(0,0,0,0.65)] border border-white/10 transition-transform ${
          captureFlash ? 'scale-[1.015] ring-2 ring-red-400' : ''
        }`}
      >
        <div className="rounded-2xl overflow-hidden bg-[#F8FAFC] shadow-inner">
          <svg viewBox="0 0 15 15" className="w-full h-auto block select-none">
            <defs>
              <linearGradient id="ludo-red" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#F87171" />
                <stop offset="55%" stopColor="#EF4444" />
                <stop offset="100%" stopColor="#991B1B" />
              </linearGradient>
              <linearGradient id="ludo-green" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#34D399" />
                <stop offset="55%" stopColor="#10B981" />
                <stop offset="100%" stopColor="#047857" />
              </linearGradient>
              <linearGradient id="ludo-yellow" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#FCD34D" />
                <stop offset="55%" stopColor="#F59E0B" />
                <stop offset="100%" stopColor="#B45309" />
              </linearGradient>
              <linearGradient id="ludo-blue" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#60A5FA" />
                <stop offset="55%" stopColor="#3B82F6" />
                <stop offset="100%" stopColor="#1D4ED8" />
              </linearGradient>
              <radialGradient id="ludo-gloss" cx="35%" cy="30%" r="65%">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.9" />
                <stop offset="45%" stopColor="#FFFFFF" stopOpacity="0.2" />
                <stop offset="100%" stopColor="#000000" stopOpacity="0.2" />
              </radialGradient>
            </defs>

            {/* Board cream-white base */}
            <rect width="15" height="15" fill="#F1F5F9" />

            {/* 4 Glossy Corner Yards */}
            <rect x="0" y="0" width="6" height="6" fill="url(#ludo-red)" />
            <rect x="0.82" y="0.82" width="4.36" height="4.36" rx="0.55" fill="#FFFFFF" stroke="#FCA5A5" strokeWidth="0.08" />

            <rect x="9" y="0" width="6" height="6" fill="url(#ludo-green)" />
            <rect x="9.82" y="0.82" width="4.36" height="4.36" rx="0.55" fill="#FFFFFF" stroke="#6EE7B7" strokeWidth="0.08" />

            <rect x="9" y="9" width="6" height="6" fill="url(#ludo-yellow)" />
            <rect x="9.82" y="9.82" width="4.36" height="4.36" rx="0.55" fill="#FFFFFF" stroke="#FDE68A" strokeWidth="0.08" />

            <rect x="0" y="9" width="6" height="6" fill="url(#ludo-blue)" />
            <rect x="0.82" y="9.82" width="4.36" height="4.36" rx="0.55" fill="#FFFFFF" stroke="#93C5FD" strokeWidth="0.08" />

            {/* Main 52-cell track */}
            {MAIN_PATH.map(([r, c], idx) => {
              let fill = '#FFFFFF';
              if (idx === 0) fill = COLOR_META.red.hex;
              if (idx === 13) fill = COLOR_META.green.hex;
              if (idx === 26) fill = COLOR_META.yellow.hex;
              if (idx === 39) fill = COLOR_META.blue.hex;
              const isSafe = SAFE_INDICES.has(idx);
              return (
                <g key={`m-${idx}`}>
                  <rect
                    x={c}
                    y={r}
                    width="1"
                    height="1"
                    fill={fill}
                    stroke="#CBD5E1"
                    strokeWidth="0.055"
                  />
                  {isSafe && (
                    <polygon
                      transform={`translate(${c + 0.5}, ${r + 0.5}) scale(0.32)`}
                      points="0,-1 0.28,-0.32 1,-0.25 0.45,0.22 0.62,0.95 0,0.55 -0.62,0.95 -0.45,0.22 -1,-0.25 -0.28,-0.32"
                      fill={fill === '#FFFFFF' ? '#F59E0B' : '#FFFFFF'}
                      opacity={fill === '#FFFFFF' ? '0.85' : '0.95'}
                    />
                  )}
                </g>
              );
            })}

            {/* Subtle entry arrows into home stretches */}
            <polygon points="0.28,7.28 0.28,7.72 0.72,7.5" fill={COLOR_META.red.hex} />
            <polygon points="7.28,0.28 7.72,0.28 7.5,0.72" fill={COLOR_META.green.hex} />
            <polygon points="14.72,7.28 14.72,7.72 14.28,7.5" fill={COLOR_META.yellow.hex} />
            <polygon points="7.28,14.72 7.72,14.72 7.5,14.28" fill={COLOR_META.blue.hex} />

            {/* Colored Home Stretch Lanes */}
            {(['red', 'green', 'yellow', 'blue'] as LudoColor[]).map((color) =>
              HOME_PATHS[color].slice(0, 5).map(([r, c], i) => (
                <rect
                  key={`h-${color}-${i}`}
                  x={c}
                  y={r}
                  width="1"
                  height="1"
                  fill={`url(#ludo-${color})`}
                  stroke="#FFFFFF"
                  strokeWidth="0.06"
                />
              ))
            )}

            {/* Center Victory Hub */}
            <polygon points="6,6 6,9 7.5,7.5" fill="url(#ludo-red)" stroke="#FFFFFF" strokeWidth="0.06" />
            <polygon points="6,6 9,6 7.5,7.5" fill="url(#ludo-green)" stroke="#FFFFFF" strokeWidth="0.06" />
            <polygon points="9,6 9,9 7.5,7.5" fill="url(#ludo-yellow)" stroke="#FFFFFF" strokeWidth="0.06" />
            <polygon points="6,9 9,9 7.5,7.5" fill="url(#ludo-blue)" stroke="#FFFFFF" strokeWidth="0.06" />
            <circle cx="7.5" cy="7.5" r="0.46" fill="#0F172A" stroke="#FFFFFF" strokeWidth="0.09" />
            <text x="7.5" y="7.72" textAnchor="middle" fontSize="0.52" fill="#FACC15">
              ♛
            </text>

            {/* Recessed Yard Token Pits */}
            {(['red', 'green', 'yellow', 'blue'] as LudoColor[]).map((color) =>
              YARD_SLOTS[color].map(([r, c], idx) => (
                <g key={`y-${color}-${idx}`}>
                  <circle
                    cx={c + 0.5}
                    cy={r + 0.5}
                    r="0.56"
                    fill={COLOR_META[color].softBg}
                    stroke={COLOR_META[color].hex}
                    strokeWidth="0.09"
                  />
                  <circle
                    cx={c + 0.5}
                    cy={r + 0.5}
                    r="0.34"
                    fill="none"
                    stroke={COLOR_META[color].hex}
                    strokeWidth="0.04"
                    opacity="0.45"
                  />
                </g>
              ))
            )}

            {/* 3D Glossy Pawn Tokens */}
            {renderedTokens.map((t) => {
              const meta = COLOR_META[t.color];
              return (
                <g
                  key={`tok-${t.color}-${t.idx}`}
                  transform={`translate(${t.x}, ${t.y}) scale(${t.scale})`}
                  onClick={() => {
                    if (t.movable) {
                      void applyMoveResult(turnIdx, t.idx, effectiveDice, tokens, consecutiveSixes);
                    }
                  }}
                  style={{
                    cursor: t.movable ? 'pointer' : 'default',
                    transition: 'transform 160ms cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                >
                  {t.movable && (
                    <circle
                      r="0.56"
                      fill="none"
                      stroke="#0F172A"
                      strokeWidth="0.1"
                      className="animate-ping"
                      opacity="0.8"
                    />
                  )}
                  {/* Ground shadow */}
                  <ellipse cx="0" cy="0.16" rx="0.37" ry="0.24" fill="#0F172A" opacity="0.35" />
                  {/* Pawn base rim */}
                  <circle r="0.39" fill="#FFFFFF" stroke={t.movable ? '#0F172A' : meta.darkHex} strokeWidth={t.movable ? '0.09' : '0.06'} />
                  {/* Pawn colored body */}
                  <circle r="0.32" fill={`url(#ludo-${t.color})`} />
                  {/* Top glossy crown dot */}
                  <circle r="0.22" fill="url(#ludo-gloss)" cy="-0.04" />
                  <circle r="0.11" fill="#FFFFFF" opacity="0.92" cy="-0.08" cx="-0.05" />
                  {t.showBadge && (
                    <g transform="translate(0.26, -0.26)">
                      <circle r="0.19" fill="#0F172A" stroke="#FFFFFF" strokeWidth="0.04" />
                      <text y="0.07" textAnchor="middle" fontSize="0.22" fontWeight="bold" fill="#FFFFFF">
                        {t.stackCount}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}
          </svg>
        </div>

        {/* Win Celebration Overlay */}
        {winner && (
          <div className="absolute inset-0 rounded-[22px] bg-[#0B141A]/85 backdrop-blur-sm flex flex-col items-center justify-center gap-4 p-6 overflow-hidden">
            <div className="pointer-events-none absolute inset-0">
              {Array.from({ length: 18 }).map((_, i) => (
                <span
                  key={i}
                  className="absolute w-2.5 h-2.5 rounded-sm animate-bounce"
                  style={{
                    left: `${(i * 19 + 7) % 94}%`,
                    top: `${(i * 13 + 8) % 85}%`,
                    backgroundColor: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
                    animationDelay: `${(i % 6) * 0.14}s`,
                    opacity: 0.9,
                  }}
                />
              ))}
            </div>
            <div
              className="w-16 h-16 rounded-2xl flex items-center justify-center shadow-2xl relative"
              style={{ background: `linear-gradient(145deg, ${winner.lightHex}, ${winner.hex})` }}
            >
              <Trophy className="w-9 h-9 text-[#0B141A]" />
            </div>
            <div className="text-center space-y-1 relative">
              <p className="text-xs font-bold text-[#25D366]">انتهت المباراة!</p>
              <h4 dir="auto" data-no-translate="true" className="text-2xl font-black text-white">
                فاز {winner.name}! 🎉
              </h4>
            </div>
            <button
              type="button"
              onClick={() => {
                gameSfx.tap();
                if (isOnline && onlineRoom) {
                  void rematchGameRoom(onlineRoom);
                } else {
                  resetLocal(mode);
                }
              }}
              className="relative px-7 py-2.5 rounded-full bg-[#25D366] hover:bg-[#00A884] text-[#0B141A] text-sm font-black shadow-xl inline-flex items-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>مباراة جديدة</span>
            </button>
          </div>
        )}
      </div>

      {/* Dice & Turn Control Deck */}
      <div className="max-w-[448px] mx-auto px-4 py-3 rounded-2xl bg-[#182329] border border-white/10 shadow-xl flex items-center justify-between gap-3">
        <div className="min-w-0 flex-1 text-right">
          <div className="flex items-center gap-1.5 text-xs font-bold text-ink">
            {winner ? (
              <Crown className="w-4 h-4 text-amber-400 shrink-0" />
            ) : (
              <Shield className="w-3.5 h-3.5 shrink-0" style={{ color: activePlayer.hex }} />
            )}
            <span dir="auto" data-no-translate="true" className="truncate">
              {statusNote}
            </span>
          </div>
          <p className="text-[11px] text-ink-muted mt-0.5 leading-snug">
            {winner
              ? 'اضغط مباراة جديدة للجولة التالية'
              : !isMyTurn
              ? isOnline
                ? `بانتظار ${activePlayer.name}…`
                : 'الذكاء يفكر…'
              : phase === 'pick'
              ? 'اضغط على قطعة متوهجة على الرقعة'
              : consecutiveSixes > 0
              ? `${consecutiveSixes} من 3 ستّات متتالية — ارمِ بحذر!`
              : 'ارمِ النرد — الرقم 6 يخرج قطعة ويمنحك رمية إضافية'}
          </p>
        </div>

        <button
          type="button"
          disabled={Boolean(winner) || animatingDice || hopping || !isMyTurn || phase !== 'roll'}
          onClick={handleRoll}
          className="shrink-0 hover:scale-105 active:scale-95 disabled:opacity-60 disabled:hover:scale-100 transition-transform cursor-pointer"
          aria-label="رمي النرد"
        >
          <Dice3D
            value={displayDice}
            rolling={animatingDice}
            colorHex={activePlayer.hex}
            darkHex={activePlayer.darkHex}
            pulse={isMyTurn && phase === 'roll' && !animatingDice && !winner}
          />
        </button>
      </div>
    </div>
  );
}
