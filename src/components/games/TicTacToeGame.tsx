import { useEffect, useRef, useState } from 'react';
import { Bot, Copy, LogOut, RotateCcw, Users, Wifi } from 'lucide-react';
import {
  GameRoomState,
  pushGameTurnUpdate,
  rematchGameRoom,
} from '../../lib/gameRoomService';
import { copyTextToClipboard } from '../../utils/share';
import { gameSfx } from './gameAudio';
import { loadGamesStats, updateGamesStats } from './gameStats';

type Cell = 'X' | 'O' | null;
type Mode = 'ai-hard' | 'ai-easy' | 'local';

const WIN_LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

function checkWinner(board: Cell[]): { winner: Cell; line: number[] } {
  for (const line of WIN_LINES) {
    const [a, b, c] = line;
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { winner: board[a], line };
    }
  }
  return { winner: null, line: [] };
}

function minimax(board: Cell[], isMax: boolean, depth: number): number {
  const { winner } = checkWinner(board);
  if (winner === 'O') return 10 - depth;
  if (winner === 'X') return depth - 10;
  if (board.every(Boolean)) return 0;

  if (isMax) {
    let best = -Infinity;
    for (let i = 0; i < 9; i += 1) {
      if (!board[i]) {
        board[i] = 'O';
        best = Math.max(best, minimax(board, false, depth + 1));
        board[i] = null;
      }
    }
    return best;
  }
  let best = Infinity;
  for (let i = 0; i < 9; i += 1) {
    if (!board[i]) {
      board[i] = 'X';
      best = Math.min(best, minimax(board, true, depth + 1));
      board[i] = null;
    }
  }
  return best;
}

function getAiMove(board: Cell[], hard: boolean): number {
  const empty = board.map((c, i) => (c ? -1 : i)).filter((i) => i >= 0);
  if (empty.length === 0) return -1;
  if (!hard && Math.random() < 0.65) {
    return empty[Math.floor(Math.random() * empty.length)];
  }
  let bestScore = -Infinity;
  let bestIdx = empty[0];
  for (const idx of empty) {
    board[idx] = 'O';
    const score = minimax(board, false, 0);
    board[idx] = null;
    if (score > bestScore) {
      bestScore = score;
      bestIdx = idx;
    }
  }
  return bestIdx;
}

export function TicTacToeGame({
  onlineRoom,
  currentUid,
  onStatsChange,
  onOpenOnlineLobby,
  onLeaveRoom,
  onToast,
}: {
  onlineRoom?: GameRoomState | null;
  currentUid?: string;
  onStatsChange?: () => void;
  onOpenOnlineLobby?: () => void;
  onLeaveRoom?: () => void;
  onToast?: (msg: string) => void;
}) {
  const isOnline = Boolean(onlineRoom && onlineRoom.gameType === 'xo');

  const [mode, setMode] = useState<Mode>('ai-hard');
  const [localBoard, setLocalBoard] = useState<Cell[]>(() => Array(9).fill(null));
  const [localXTurn, setLocalXTurn] = useState(true);
  const [busy, setBusy] = useState(false);
  const [scores, setScores] = useState(() => {
    const s = loadGamesStats();
    return { x: s.xoWins, o: 0, draw: s.xoDraws };
  });
  const lastEventSeqRef = useRef<number>(onlineRoom?.lastEventSeq || 0);

  const board: Cell[] =
    isOnline && onlineRoom?.xoCells
      ? onlineRoom.xoCells.slice(0, 9).map((c) => (c === 'X' || c === 'O' ? c : null))
      : localBoard;

  const mySymbol: 'X' | 'O' =
    isOnline && onlineRoom && currentUid
      ? onlineRoom.playerColors[currentUid] === 'O'
        ? 'O'
        : 'X'
      : 'X';

  const currentTurnSymbol: 'X' | 'O' =
    isOnline && onlineRoom
      ? onlineRoom.playerColors[onlineRoom.turnUid] === 'O'
        ? 'O'
        : 'X'
      : localXTurn
      ? 'X'
      : 'O';

  const isMyTurn = isOnline
    ? Boolean(onlineRoom && onlineRoom.status === 'playing' && onlineRoom.turnUid === currentUid)
    : mode === 'local' || localXTurn;

  const { winner, line: winLine } = checkWinner(board);
  const isDraw = !winner && board.every(Boolean);

  useEffect(() => {
    if (!isOnline || !onlineRoom) return;
    if (onlineRoom.lastEventSeq !== lastEventSeqRef.current) {
      lastEventSeqRef.current = onlineRoom.lastEventSeq;
      if (onlineRoom.lastEventType === 'win') {
        if (onlineRoom.winnerUid === currentUid) {
          gameSfx.win();
          updateGamesStats((s) => ({ ...s, xoWins: s.xoWins + 1 }));
          onStatsChange?.();
        } else if (onlineRoom.winnerUid) {
          gameSfx.lose();
        } else {
          gameSfx.tap();
          updateGamesStats((s) => ({ ...s, xoDraws: s.xoDraws + 1 }));
          onStatsChange?.();
        }
      } else if (onlineRoom.lastEventType === 'step') {
        gameSfx.step();
      }
    }
  }, [isOnline, onlineRoom, currentUid, onStatsChange]);

  const resetLocalBoard = () => {
    setLocalBoard(Array(9).fill(null));
    setLocalXTurn(true);
  };

  const handleRematch = async () => {
    gameSfx.tap();
    if (isOnline && onlineRoom) {
      try {
        await rematchGameRoom(onlineRoom);
      } catch (err) {
        onToast?.(err instanceof Error ? err.message : 'تعذّر بدء جولة جديدة.');
      }
      return;
    }
    resetLocalBoard();
  };

  const applyLocalMove = (idx: number, sym: 'X' | 'O') => {
    if (localBoard[idx] || winner || isDraw) return;
    const next = [...localBoard];
    next[idx] = sym;
    setLocalBoard(next);
    const res = checkWinner(next);
    if (res.winner) {
      if (res.winner === 'X') {
        gameSfx.win();
        updateGamesStats((s) => ({ ...s, xoWins: s.xoWins + 1 }));
        setScores((prev) => ({ ...prev, x: prev.x + 1 }));
        onStatsChange?.();
      } else {
        if (mode === 'local') gameSfx.win();
        else gameSfx.lose();
        setScores((prev) => ({ ...prev, o: prev.o + 1 }));
      }
    } else if (next.every(Boolean)) {
      gameSfx.tap();
      updateGamesStats((s) => ({ ...s, xoDraws: s.xoDraws + 1 }));
      setScores((prev) => ({ ...prev, draw: prev.draw + 1 }));
      onStatsChange?.();
    } else {
      gameSfx.step();
    }
    setLocalXTurn(sym === 'O');
  };

  const handleCellClick = async (idx: number) => {
    if (board[idx] || winner || isDraw || busy) return;
    if (isOnline && onlineRoom && currentUid) {
      if (!isMyTurn) return;
      const otherUid = onlineRoom.playerUids.find((u) => u !== currentUid) || currentUid;
      const nextCells = board.map((c, i) => (i === idx ? mySymbol : c || ''));
      const res = checkWinner(nextCells.map((c) => (c === 'X' || c === 'O' ? c : null)));
      const draw = !res.winner && nextCells.every(Boolean);
      const myName = onlineRoom.playerNames[currentUid] || mySymbol;
      setBusy(true);
      try {
        await pushGameTurnUpdate(onlineRoom.roomId, {
          xoCells: nextCells,
          turnUid: otherUid,
          status: res.winner || draw ? 'finished' : 'playing',
          winnerUid: res.winner ? currentUid : '',
          winnerName: res.winner ? myName : '',
          lastAction: res.winner
            ? `فاز ${myName} (${mySymbol})!`
            : draw
            ? 'تعادل!'
            : `لعب ${myName} (${mySymbol})`,
          lastEventSeq: (onlineRoom.lastEventSeq || 0) + 1,
          lastEventType: res.winner || draw ? 'win' : 'step',
        });
      } catch (err) {
        onToast?.(err instanceof Error ? err.message : 'تعذّر إرسال الحركة.');
      } finally {
        setBusy(false);
      }
      return;
    }

    if (mode !== 'local' && !localXTurn) return;
    applyLocalMove(idx, localXTurn ? 'X' : 'O');
  };

  useEffect(() => {
    if (isOnline || mode === 'local' || localXTurn || winner || isDraw) return;
    const timer = window.setTimeout(() => {
      const idx = getAiMove([...localBoard], mode === 'ai-hard');
      if (idx >= 0) applyLocalMove(idx, 'O');
    }, 320);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOnline, localXTurn, mode, winner, isDraw, localBoard]);

  const xName = isOnline && onlineRoom
    ? onlineRoom.playerNames[
        onlineRoom.playerUids.find((u) => onlineRoom.playerColors[u] === 'X') || onlineRoom.playerUids[0]
      ] || 'X'
    : 'أنت';
  const oName = isOnline && onlineRoom
    ? onlineRoom.playerNames[
        onlineRoom.playerUids.find((u) => onlineRoom.playerColors[u] === 'O') || ''
      ] || 'صديق'
    : mode === 'local'
    ? 'صديق'
    : 'الذكاء';

  return (
    <div className="space-y-4 max-w-sm mx-auto">
      {isOnline && onlineRoom ? (
        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#0A332C] border border-[#25D366]/35">
          <div className="flex items-center gap-2 min-w-0">
            <Wifi className="w-4 h-4 text-[#25D366] shrink-0" />
            <span className="text-xs font-bold text-white truncate">
              أونلاين · كود <span dir="ltr" className="font-mono">{onlineRoom.roomId}</span>
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={async () => {
                await copyTextToClipboard(onlineRoom.roomId);
                onToast?.(`تم نسخ كود الغرفة: ${onlineRoom.roomId}`);
              }}
              className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
              aria-label="نسخ الكود"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => void handleRematch()}
              className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
              aria-label="جولة جديدة"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            {onLeaveRoom && (
              <button
                type="button"
                onClick={onLeaveRoom}
                className="w-7 h-7 rounded-lg bg-red-500/20 hover:bg-red-500/35 text-red-300 flex items-center justify-center cursor-pointer"
                aria-label="مغادرة الغرفة"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#182329] border border-white/5">
            {(
              [
                { id: 'ai-hard', label: 'ذكاء صعب', icon: Bot },
                { id: 'ai-easy', label: 'ذكاء سهل', icon: Bot },
                { id: 'local', label: 'لاعبان', icon: Users },
              ] as { id: Mode; label: string; icon: typeof Bot }[]
            ).map((m) => {
              const Icon = m.icon;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    gameSfx.tap();
                    setMode(m.id);
                    resetLocalBoard();
                  }}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                    mode === m.id ? 'bg-[#25D366] text-[#0B141A]' : 'text-ink-muted hover:text-ink'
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
                className="px-2.5 py-1.5 rounded-lg bg-[#0A332C] hover:bg-[#0D443B] border border-[#25D366]/40 text-[11px] font-bold text-[#25D366] inline-flex items-center gap-1 cursor-pointer"
              >
                <Wifi className="w-3.5 h-3.5" />
                <span>أونلاين</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                gameSfx.tap();
                resetLocalBoard();
              }}
              className="px-2.5 py-1.5 rounded-lg bg-[#182329] hover:bg-white/10 border border-white/5 text-xs font-semibold text-ink inline-flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 text-[#25D366]" />
              <span>جديدة</span>
            </button>
          </div>
        </div>
      )}

      {/* Score strip */}
      <div className="grid grid-cols-3 gap-2 text-center">
        <div
          className={`py-2 px-1 rounded-xl bg-[#182329] border transition-colors ${
            currentTurnSymbol === 'X' && !winner && !isDraw ? 'border-[#25D366]' : 'border-white/5'
          }`}
        >
          <p dir="auto" data-no-translate="true" className="text-[11px] text-[#25D366] font-bold truncate">
            X ({xName})
          </p>
          {!isOnline && <p className="text-lg font-bold font-mono text-ink tabular-nums">{scores.x}</p>}
        </div>
        <div className="py-2 rounded-xl bg-[#182329] border border-white/5">
          <p className="text-[11px] text-ink-muted font-bold">تعادل</p>
          {!isOnline && <p className="text-lg font-bold font-mono text-ink tabular-nums">{scores.draw}</p>}
        </div>
        <div
          className={`py-2 px-1 rounded-xl bg-[#182329] border transition-colors ${
            currentTurnSymbol === 'O' && !winner && !isDraw ? 'border-sky-400' : 'border-white/5'
          }`}
        >
          <p dir="auto" data-no-translate="true" className="text-[11px] text-sky-400 font-bold truncate">
            O ({oName})
          </p>
          {!isOnline && <p className="text-lg font-bold font-mono text-ink tabular-nums">{scores.o}</p>}
        </div>
      </div>

      {/* 3x3 Board */}
      <div className="grid grid-cols-3 gap-2.5 p-3 rounded-2xl bg-[#182329] border border-white/10 shadow-2xl">
        {board.map((cell, i) => {
          const isWin = winLine.includes(i);
          return (
            <button
              key={i}
              type="button"
              onClick={() => void handleCellClick(i)}
              disabled={busy || Boolean(cell) || Boolean(winner) || isDraw || !isMyTurn}
              className={`aspect-square rounded-2xl flex items-center justify-center transition-all active:scale-95 ${
                isWin
                  ? 'bg-[#25D366]/20 ring-2 ring-[#25D366] shadow-[0_0_24px_rgba(37,211,102,0.35)]'
                  : 'bg-[#0F1C24] hover:bg-[#142530]'
              } ${!cell && !winner && !isDraw && isMyTurn ? 'cursor-pointer' : 'cursor-default'}`}
            >
              {cell === 'X' && (
                <svg viewBox="0 0 64 64" className="w-12 h-12 drop-shadow-[0_0_10px_rgba(37,211,102,0.55)]">
                  <path d="M16 16 L48 48 M48 16 L16 48" stroke="#25D366" strokeWidth="9" strokeLinecap="round" />
                </svg>
              )}
              {cell === 'O' && (
                <svg viewBox="0 0 64 64" className="w-12 h-12 drop-shadow-[0_0_10px_rgba(56,189,248,0.55)]">
                  <circle cx="32" cy="32" r="18" fill="none" stroke="#38BDF8" strokeWidth="9" />
                </svg>
              )}
            </button>
          );
        })}
      </div>

      <div className="text-center space-y-2">
        <p className="text-sm font-bold text-ink">
          {winner
            ? winner === 'X'
              ? `🎉 فاز ${xName} (X)!`
              : `🎉 فاز ${oName} (O)!`
            : isDraw
            ? 'تعادل!'
            : isOnline
            ? isMyTurn
              ? `دورك (${mySymbol})`
              : `بانتظار ${currentTurnSymbol === 'X' ? xName : oName}…`
            : localXTurn
            ? 'دور اللاعب X'
            : mode === 'local'
            ? 'دور اللاعب O'
            : 'الذكاء يفكر…'}
        </p>
        {(winner || isDraw) && (
          <button
            type="button"
            onClick={() => void handleRematch()}
            className="px-5 py-2 rounded-xl bg-[#25D366] hover:bg-[#1FB858] text-[#0B141A] text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>جولة جديدة</span>
          </button>
        )}
      </div>
    </div>
  );
}
