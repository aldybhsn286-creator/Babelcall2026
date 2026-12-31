import { useEffect, useRef, useState } from 'react';
import { Bot, Copy, LogOut, RotateCcw, Users, Wifi } from 'lucide-react';
import {
  GameRoomState,
  pushGameTurnUpdate,
  rematchGameRoom,
} from '../../lib/gameRoomService';
import { copyTextToClipboard } from '../../utils/share';
import { gameSfx } from './gameAudio';
import { updateGamesStats } from './gameStats';

const ROWS = 6;
const COLS = 7;
type Disc = 0 | 1 | 2; // 1 = emerald (Player 1), 2 = amber (AI / Player 2)
type Mode = 'ai' | 'local';

function createBoard(): Disc[][] {
  return Array.from({ length: ROWS }, () => Array<Disc>(COLS).fill(0));
}

function flatToBoard(cells: number[]): Disc[][] {
  const b: Disc[][] = [];
  for (let r = 0; r < ROWS; r += 1) {
    const row: Disc[] = [];
    for (let c = 0; c < COLS; c += 1) {
      const v = cells[r * COLS + c];
      row.push(v === 1 || v === 2 ? v : 0);
    }
    b.push(row);
  }
  return b;
}

function boardToFlat(board: Disc[][]): number[] {
  const out: number[] = [];
  for (let r = 0; r < ROWS; r += 1) {
    for (let c = 0; c < COLS; c += 1) {
      out.push(board[r][c]);
    }
  }
  return out;
}

function dropRow(board: Disc[][], col: number): number {
  for (let r = ROWS - 1; r >= 0; r -= 1) {
    if (board[r][col] === 0) return r;
  }
  return -1;
}

function findWinCells(board: Disc[][], player: Disc): [number, number][] {
  const dirs = [[0, 1], [1, 0], [1, 1], [1, -1]];
  for (let r = 0; r < ROWS; r += 1) {
    for (let c = 0; c < COLS; c += 1) {
      if (board[r][c] !== player) continue;
      for (const [dr, dc] of dirs) {
        const line: [number, number][] = [[r, c]];
        for (let k = 1; k < 4; k += 1) {
          const nr = r + dr * k;
          const nc = c + dc * k;
          if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS || board[nr][nc] !== player) break;
          line.push([nr, nc]);
        }
        if (line.length === 4) return line;
      }
    }
  }
  return [];
}

function pickAiCol(board: Disc[][]): number {
  const validCols = Array.from({ length: COLS }, (_, c) => c).filter((c) => dropRow(board, c) >= 0);
  if (validCols.length === 0) return -1;

  for (const c of validCols) {
    const r = dropRow(board, c);
    board[r][c] = 2;
    const wins = findWinCells(board, 2).length === 4;
    board[r][c] = 0;
    if (wins) return c;
  }
  for (const c of validCols) {
    const r = dropRow(board, c);
    board[r][c] = 1;
    const blocks = findWinCells(board, 1).length === 4;
    board[r][c] = 0;
    if (blocks) return c;
  }
  const scored = validCols.map((c) => ({
    c,
    score: 4 - Math.abs(c - 3) + Math.random() * 1.4,
  }));
  scored.sort((a, b) => b.score - a.score);
  return scored[0].c;
}

export function ConnectFourGame({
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
  const isOnline = Boolean(onlineRoom && onlineRoom.gameType === 'connect4');

  const [mode, setMode] = useState<Mode>('ai');
  const [localBoard, setLocalBoard] = useState<Disc[][]>(() => createBoard());
  const [localTurn, setLocalTurn] = useState<1 | 2>(1);
  const [busy, setBusy] = useState(false);
  const lastEventSeqRef = useRef<number>(onlineRoom?.lastEventSeq || 0);

  const board =
    isOnline && onlineRoom?.c4Cells && onlineRoom.c4Cells.length === 42
      ? flatToBoard(onlineRoom.c4Cells)
      : localBoard;

  const myDisc: 1 | 2 =
    isOnline && onlineRoom && currentUid
      ? onlineRoom.playerColors[currentUid] === 'amber'
        ? 2
        : 1
      : 1;

  const turn: 1 | 2 =
    isOnline && onlineRoom
      ? onlineRoom.playerColors[onlineRoom.turnUid] === 'amber'
        ? 2
        : 1
      : localTurn;

  const isMyTurn = isOnline
    ? Boolean(onlineRoom && onlineRoom.status === 'playing' && onlineRoom.turnUid === currentUid)
    : mode === 'local' || localTurn === 1;

  const win1 = findWinCells(board, 1);
  const win2 = findWinCells(board, 2);
  const winner: Disc = win1.length === 4 ? 1 : win2.length === 4 ? 2 : 0;
  const winCells = (winner === 1 ? win1 : winner === 2 ? win2 : []).map(([r, c]) => `${r},${c}`);
  const isDraw = !winner && board[0].every((c) => c !== 0);

  useEffect(() => {
    if (!isOnline || !onlineRoom) return;
    if (onlineRoom.lastEventSeq !== lastEventSeqRef.current) {
      lastEventSeqRef.current = onlineRoom.lastEventSeq;
      if (onlineRoom.lastEventType === 'win') {
        if (onlineRoom.winnerUid === currentUid) {
          gameSfx.win();
          updateGamesStats((s) => ({ ...s, connect4Wins: s.connect4Wins + 1 }));
          onStatsChange?.();
        } else if (onlineRoom.winnerUid) {
          gameSfx.lose();
        } else {
          gameSfx.tap();
        }
      } else if (onlineRoom.lastEventType === 'step') {
        gameSfx.step();
      }
    }
  }, [isOnline, onlineRoom, currentUid, onStatsChange]);

  const resetLocal = (nextMode: Mode = mode) => {
    setMode(nextMode);
    setLocalBoard(createBoard());
    setLocalTurn(1);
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
    resetLocal(mode);
  };

  const playLocalColumn = (col: number, player: 1 | 2) => {
    if (winner || isDraw) return;
    const r = dropRow(localBoard, col);
    if (r < 0) return;

    const next = localBoard.map((row) => [...row]);
    next[r][col] = player;
    setLocalBoard(next);

    const line = findWinCells(next, player);
    if (line.length === 4) {
      if (player === 1) {
        gameSfx.win();
        updateGamesStats((s) => ({ ...s, connect4Wins: s.connect4Wins + 1 }));
        onStatsChange?.();
      } else {
        if (mode === 'local') gameSfx.win();
        else gameSfx.lose();
      }
      return;
    }

    if (next[0].every((c) => c !== 0)) {
      gameSfx.tap();
      return;
    }

    gameSfx.step();
    setLocalTurn(player === 1 ? 2 : 1);
  };

  const handleColumnClick = async (col: number) => {
    if (winner || isDraw || busy) return;
    const r = dropRow(board, col);
    if (r < 0) return;

    if (isOnline && onlineRoom && currentUid) {
      if (!isMyTurn) return;
      const otherUid = onlineRoom.playerUids.find((u) => u !== currentUid) || currentUid;
      const next = board.map((row) => [...row]);
      next[r][col] = myDisc;
      const line = findWinCells(next, myDisc);
      const draw = line.length !== 4 && next[0].every((c) => c !== 0);
      const myName = onlineRoom.playerNames[currentUid] || (myDisc === 1 ? 'الأخضر' : 'الأصفر');
      setBusy(true);
      try {
        await pushGameTurnUpdate(onlineRoom.roomId, {
          c4Cells: boardToFlat(next),
          turnUid: otherUid,
          status: line.length === 4 || draw ? 'finished' : 'playing',
          winnerUid: line.length === 4 ? currentUid : '',
          winnerName: line.length === 4 ? myName : '',
          lastAction:
            line.length === 4
              ? `فاز ${myName}!`
              : draw
              ? 'تعادل!'
              : `أسقط ${myName} في العمود ${col + 1}`,
          lastEventSeq: (onlineRoom.lastEventSeq || 0) + 1,
          lastEventType: line.length === 4 || draw ? 'win' : 'step',
        });
      } catch (err) {
        onToast?.(err instanceof Error ? err.message : 'تعذّر إرسال الحركة.');
      } finally {
        setBusy(false);
      }
      return;
    }

    if (mode === 'ai' && localTurn !== 1) return;
    playLocalColumn(col, localTurn);
  };

  useEffect(() => {
    if (isOnline || mode !== 'ai' || localTurn !== 2 || winner || isDraw) return;
    const timer = window.setTimeout(() => {
      const col = pickAiCol(localBoard.map((r) => [...r]));
      if (col >= 0) playLocalColumn(col, 2);
    }, 420);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOnline, localTurn, mode, winner, isDraw, localBoard]);

  const p1Name =
    isOnline && onlineRoom
      ? onlineRoom.playerNames[
          onlineRoom.playerUids.find((u) => onlineRoom.playerColors[u] === 'emerald') ||
            onlineRoom.playerUids[0]
        ] || 'الأخضر'
      : 'الأخضر';
  const p2Name =
    isOnline && onlineRoom
      ? onlineRoom.playerNames[
          onlineRoom.playerUids.find((u) => onlineRoom.playerColors[u] === 'amber') || ''
        ] || 'الأصفر'
      : mode === 'local'
      ? 'الأصفر'
      : 'الذكاء';

  return (
    <div className="space-y-4 max-w-md mx-auto">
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
            <button
              type="button"
              onClick={() => {
                gameSfx.tap();
                resetLocal('ai');
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                mode === 'ai' ? 'bg-[#25D366] text-[#0B141A]' : 'text-ink-muted hover:text-ink'
              }`}
            >
              <Bot className="w-3.5 h-3.5" />
              <span>ضد الذكاء</span>
            </button>
            <button
              type="button"
              onClick={() => {
                gameSfx.tap();
                resetLocal('local');
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                mode === 'local' ? 'bg-[#25D366] text-[#0B141A]' : 'text-ink-muted hover:text-ink'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>لاعبان</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            {onOpenOnlineLobby && (
              <button
                type="button"
                onClick={() => {
                  gameSfx.tap();
                  onOpenOnlineLobby();
                }}
                className="px-2.5 py-1.5 rounded-lg bg-[#0A332C] hover:bg-[#0D443B] border border-[#25D366]/40 text-xs font-bold text-[#25D366] inline-flex items-center gap-1 cursor-pointer"
              >
                <Wifi className="w-3.5 h-3.5" />
                <span>أونلاين</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                gameSfx.tap();
                resetLocal(mode);
              }}
              className="px-2.5 py-1.5 rounded-lg bg-[#182329] hover:bg-white/10 border border-white/5 text-xs font-semibold text-ink inline-flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 text-[#25D366]" />
              <span>جديدة</span>
            </button>
          </div>
        </div>
      )}

      {/* Board */}
      <div className="p-2.5 sm:p-3 rounded-2xl bg-gradient-to-b from-[#163854] to-[#0E2436] border-2 border-[#23547A] shadow-2xl">
        <div className="grid grid-cols-7 gap-1.5 sm:gap-2 mb-1.5">
          {Array.from({ length: COLS }, (_, c) => {
            const canDrop = !winner && !isDraw && isMyTurn && dropRow(board, c) >= 0;
            return (
              <div
                key={`arrow-${c}`}
                className={`text-center text-[11px] font-black transition-opacity ${
                  canDrop ? 'opacity-65 text-white' : 'opacity-10'
                }`}
              >
                ▾
              </div>
            );
          })}
        </div>
        <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
          {board.map((row, r) =>
            row.map((cell, c) => {
              const isWin = winCells.includes(`${r},${c}`);
              return (
                <button
                  key={`${r}-${c}`}
                  type="button"
                  onClick={() => void handleColumnClick(c)}
                  disabled={busy || Boolean(winner) || isDraw || !isMyTurn}
                  className={`aspect-square rounded-full transition-all flex items-center justify-center ${
                    cell === 0
                      ? 'bg-[#0B141A] shadow-[inset_0_2px_6px_rgba(0,0,0,0.65)] hover:bg-[#162733]'
                      : cell === 1
                      ? 'bg-gradient-to-br from-[#4ADE80] via-[#25D366] to-[#15803D] shadow-[inset_0_-3px_4px_rgba(0,0,0,0.3),0_2px_6px_rgba(37,211,102,0.4)]'
                      : 'bg-gradient-to-br from-[#FDE047] via-[#F59E0B] to-[#B45309] shadow-[inset_0_-3px_4px_rgba(0,0,0,0.3),0_2px_6px_rgba(245,158,11,0.4)]'
                  } ${isWin ? 'ring-3 ring-white scale-105 animate-pulse' : ''} ${
                    !winner && !isDraw && isMyTurn ? 'cursor-pointer' : 'cursor-default'
                  }`}
                  aria-label={`العمود ${c + 1}`}
                />
              );
            })
          )}
        </div>
      </div>

      <div className="text-center space-y-2">
        <p className="text-sm font-bold text-ink">
          {winner
            ? winner === 1
              ? `🎉 فاز ${p1Name}!`
              : `🎉 فاز ${p2Name}!`
            : isDraw
            ? 'تعادل!'
            : isOnline
            ? isMyTurn
              ? `دورك (${myDisc === 1 ? 'الأخضر' : 'الأصفر'}) — اختر عموداً`
              : `بانتظار ${turn === 1 ? p1Name : p2Name}…`
            : turn === 1
            ? 'دور الأخضر — اختر عموداً'
            : mode === 'local'
            ? 'دور الأصفر — اختر عموداً'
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
