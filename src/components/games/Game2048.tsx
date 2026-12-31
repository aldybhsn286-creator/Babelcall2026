import { useCallback, useEffect, useRef, useState } from 'react';
import { RotateCcw, Trophy, Undo2 } from 'lucide-react';
import { gameSfx } from './gameAudio';
import { loadGamesStats, updateGamesStats } from './gameStats';

type Grid = number[][];
type Dir = 'LEFT' | 'RIGHT' | 'UP' | 'DOWN';

const TILE_STYLES: Record<number, string> = {
  0: 'bg-[#0F1C24] text-transparent',
  2: 'bg-[#1E293B] text-white',
  4: 'bg-[#334155] text-white',
  8: 'bg-[#0F766E] text-white',
  16: 'bg-[#0D9488] text-white',
  32: 'bg-[#16A34A] text-white',
  64: 'bg-[#22C55E] text-[#0B141A]',
  128: 'bg-[#EAB308] text-[#0B141A] shadow-[0_0_12px_rgba(234,179,8,0.35)]',
  256: 'bg-[#F59E0B] text-[#0B141A] shadow-[0_0_16px_rgba(245,158,11,0.4)]',
  512: 'bg-[#F97316] text-white shadow-[0_0_18px_rgba(249,115,22,0.45)]',
  1024: 'bg-[#EF4444] text-white shadow-[0_0_20px_rgba(239,68,68,0.5)]',
  2048: 'bg-gradient-to-br from-[#EC4899] to-[#8B5CF6] text-white shadow-[0_0_24px_rgba(236,72,153,0.65)]',
};

function emptyGrid(): Grid {
  return Array.from({ length: 4 }, () => [0, 0, 0, 0]);
}

function addRandomTile(grid: Grid): Grid {
  const next = grid.map((r) => [...r]);
  const empties: [number, number][] = [];
  for (let r = 0; r < 4; r += 1) {
    for (let c = 0; c < 4; c += 1) {
      if (next[r][c] === 0) empties.push([r, c]);
    }
  }
  if (empties.length === 0) return next;
  const [r, c] = empties[Math.floor(Math.random() * empties.length)];
  next[r][c] = Math.random() < 0.88 ? 2 : 4;
  return next;
}

function createInitial(): Grid {
  return addRandomTile(addRandomTile(emptyGrid()));
}

function slideRowLeft(row: number[]): { next: number[]; gained: number } {
  const filtered = row.filter((x) => x !== 0);
  const out: number[] = [];
  let gained = 0;
  for (let i = 0; i < filtered.length; i += 1) {
    if (filtered[i] === filtered[i + 1]) {
      const merged = filtered[i] * 2;
      out.push(merged);
      gained += merged;
      i += 1;
    } else {
      out.push(filtered[i]);
    }
  }
  while (out.length < 4) out.push(0);
  return { next: out, gained };
}

function rotateCW(g: Grid): Grid {
  const out = emptyGrid();
  for (let r = 0; r < 4; r += 1) {
    for (let c = 0; c < 4; c += 1) {
      out[c][3 - r] = g[r][c];
    }
  }
  return out;
}

function moveGrid(grid: Grid, dir: Dir): { next: Grid; gained: number; changed: boolean } {
  let g = grid.map((r) => [...r]);
  const rotCount = dir === 'LEFT' ? 0 : dir === 'DOWN' ? 1 : dir === 'RIGHT' ? 2 : 3;
  for (let i = 0; i < rotCount; i += 1) g = rotateCW(g);

  let gained = 0;
  g = g.map((row) => {
    const res = slideRowLeft(row);
    gained += res.gained;
    return res.next;
  });

  const backRot = (4 - rotCount) % 4;
  for (let i = 0; i < backRot; i += 1) g = rotateCW(g);

  let changed = false;
  for (let r = 0; r < 4; r += 1) {
    for (let c = 0; c < 4; c += 1) {
      if (g[r][c] !== grid[r][c]) changed = true;
    }
  }
  return { next: g, gained, changed };
}

function canMove(grid: Grid): boolean {
  for (let r = 0; r < 4; r += 1) {
    for (let c = 0; c < 4; c += 1) {
      if (grid[r][c] === 0) return true;
      if (c < 3 && grid[r][c] === grid[r][c + 1]) return true;
      if (r < 3 && grid[r][c] === grid[r + 1][c]) return true;
    }
  }
  return false;
}

function has2048(grid: Grid): boolean {
  return grid.some((row) => row.some((v) => v >= 2048));
}

export function Game2048({ onStatsChange }: { onStatsChange?: () => void }) {
  const [grid, setGrid] = useState<Grid>(() => createInitial());
  const [prevState, setPrevState] = useState<{ grid: Grid; score: number } | null>(null);
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(() => loadGamesStats().best2048);
  const [won2048, setWon2048] = useState(false);
  const [continued, setContinued] = useState(false);
  const touchRef = useRef<{ x: number; y: number } | null>(null);

  const stuck = !canMove(grid);

  const performMove = useCallback(
    (dir: Dir) => {
      const res = moveGrid(grid, dir);
      if (!res.changed) return;
      setPrevState({ grid, score });
      const withTile = addRandomTile(res.next);
      setGrid(withTile);
      const nextScore = score + res.gained;
      setScore(nextScore);
      if (!won2048 && has2048(withTile)) {
        setWon2048(true);
        gameSfx.win();
      } else if (res.gained > 0) {
        gameSfx.merge();
      } else {
        gameSfx.step();
      }
      if (nextScore > best) {
        setBest(nextScore);
        updateGamesStats((s) => ({ ...s, best2048: nextScore }));
        onStatsChange?.();
      }
      if (!canMove(withTile)) gameSfx.lose();
    },
    [grid, score, best, won2048, onStatsChange]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') { e.preventDefault(); performMove('LEFT'); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); performMove('RIGHT'); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); performMove('UP'); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); performMove('DOWN'); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [performMove]);

  return (
    <div className="space-y-4 max-w-sm mx-auto">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-3 text-xs font-bold">
          <span>النقاط: <span className="text-[#25D366] font-mono">{score}</span></span>
          <span className="text-ink-muted">الأفضل: <span className="text-amber-400 font-mono">{best}</span></span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={!prevState}
            onClick={() => {
              if (!prevState) return;
              gameSfx.tap();
              setGrid(prevState.grid);
              setScore(prevState.score);
              setPrevState(null);
            }}
            className="px-2.5 py-1.5 rounded-lg bg-[#182329] hover:bg-white/10 disabled:opacity-40 border border-white/5 text-xs font-semibold text-ink inline-flex items-center gap-1 cursor-pointer"
            aria-label="تراجع"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              gameSfx.tap();
              setGrid(createInitial());
              setScore(0);
              setPrevState(null);
              setWon2048(false);
              setContinued(false);
            }}
            className="px-3 py-1.5 rounded-lg bg-[#182329] hover:bg-white/10 border border-white/5 text-xs font-semibold text-ink inline-flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5 text-[#25D366]" />
            <span>جديدة</span>
          </button>
        </div>
      </div>

      <div
        dir="ltr"
        onTouchStart={(e) => {
          const t = e.touches[0];
          if (t) touchRef.current = { x: t.clientX, y: t.clientY };
        }}
        onTouchEnd={(e) => {
          const start = touchRef.current;
          const t = e.changedTouches[0];
          if (!start || !t) return;
          const dx = t.clientX - start.x;
          const dy = t.clientY - start.y;
          if (Math.max(Math.abs(dx), Math.abs(dy)) < 20) return;
          if (Math.abs(dx) > Math.abs(dy)) performMove(dx > 0 ? 'RIGHT' : 'LEFT');
          else performMove(dy > 0 ? 'DOWN' : 'UP');
          touchRef.current = null;
        }}
        className="relative grid grid-cols-4 gap-2 p-2.5 rounded-2xl bg-[#182329] border border-white/10 shadow-2xl touch-none select-none"
      >
        {grid.map((row, r) =>
          row.map((val, c) => (
            <div
              key={`${r}-${c}`}
              className={`aspect-square rounded-xl flex items-center justify-center font-black font-mono transition-all ${
                val >= 1000 ? 'text-xl' : val >= 100 ? 'text-2xl' : 'text-3xl'
              } ${TILE_STYLES[val] || 'bg-purple-600 text-white shadow-[0_0_24px_rgba(147,51,234,0.6)]'}`}
            >
              {val || ''}
            </div>
          ))
        )}

        {won2048 && !continued && !stuck && (
          <div className="absolute inset-0 rounded-2xl bg-black/65 backdrop-blur-[2px] flex flex-col items-center justify-center gap-3 p-4 text-center">
            <Trophy className="w-10 h-10 text-amber-400" />
            <p className="text-lg font-black text-white">مبروك! وصلت إلى 2048 🎉</p>
            <button
              type="button"
              onClick={() => setContinued(true)}
              className="px-5 py-2 rounded-full bg-[#25D366] text-[#0B141A] text-xs font-black cursor-pointer"
            >
              متابعة اللعب
            </button>
          </div>
        )}

        {stuck && (
          <div className="absolute inset-0 rounded-2xl bg-black/65 backdrop-blur-[2px] flex flex-col items-center justify-center gap-3">
            <p className="text-base font-bold text-white">لا توجد حركات متبقية! النقاط: {score}</p>
            <button
              type="button"
              onClick={() => {
                setGrid(createInitial());
                setScore(0);
                setPrevState(null);
                setWon2048(false);
                setContinued(false);
              }}
              className="px-5 py-2 rounded-full bg-[#25D366] text-[#0B141A] text-xs font-bold cursor-pointer"
            >
              العب مجدداً
            </button>
          </div>
        )}
      </div>

      <p className="text-center text-[11px] text-ink-muted">
        اسحب أو استخدم الأسهم لدمج الأرقام المتشابهة
      </p>
    </div>
  );
}
