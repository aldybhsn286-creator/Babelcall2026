import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Infinity as InfinityIcon,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import { gameSfx } from './gameAudio';
import { loadGamesStats, updateGamesStats } from './gameStats';

const GRID = 18;
type Pt = { x: number; y: number };
type Dir = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';

function randCell(exclude: Pt[]): Pt {
  for (let i = 0; i < 300; i += 1) {
    const p = { x: Math.floor(Math.random() * GRID), y: Math.floor(Math.random() * GRID) };
    if (!exclude.some((e) => e.x === p.x && e.y === p.y)) return p;
  }
  return { x: 0, y: 0 };
}

export function SnakeGame({ onStatsChange }: { onStatsChange?: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [running, setRunning] = useState(false);
  const [paused, setPaused] = useState(false);
  const [wrapWalls, setWrapWalls] = useState(false);
  const [gameOver, setGameOver] = useState(false);
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(() => loadGamesStats().snakeBest);

  const snakeRef = useRef<Pt[]>([{ x: 9, y: 9 }, { x: 8, y: 9 }, { x: 7, y: 9 }]);
  const dirRef = useRef<Dir>('RIGHT');
  const nextDirRef = useRef<Dir>('RIGHT');
  const foodRef = useRef<Pt>({ x: 13, y: 9 });
  const bonusRef = useRef<Pt | null>(null);
  const scoreRef = useRef(0);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const size = canvas.width;
    const cell = size / GRID;

    // Deep slate arena background
    const bgGrad = ctx.createLinearGradient(0, 0, size, size);
    bgGrad.addColorStop(0, '#0C171E');
    bgGrad.addColorStop(1, '#10202A');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, size, size);

    // Subtle board grid
    ctx.strokeStyle = 'rgba(255,255,255,0.03)';
    ctx.lineWidth = 1;
    for (let i = 1; i < GRID; i += 1) {
      ctx.beginPath();
      ctx.moveTo(i * cell, 0);
      ctx.lineTo(i * cell, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * cell);
      ctx.lineTo(size, i * cell);
      ctx.stroke();
    }

    // Glowing Red Apple
    const food = foodRef.current;
    const fx = (food.x + 0.5) * cell;
    const fy = (food.y + 0.5) * cell;
    const fGlow = ctx.createRadialGradient(fx, fy, cell * 0.05, fx, fy, cell * 0.55);
    fGlow.addColorStop(0, 'rgba(239,68,68,0.55)');
    fGlow.addColorStop(1, 'rgba(239,68,68,0)');
    ctx.fillStyle = fGlow;
    ctx.beginPath();
    ctx.arc(fx, fy, cell * 0.55, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#EF4444';
    ctx.beginPath();
    ctx.arc(fx, fy, cell * 0.36, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.arc(fx - cell * 0.1, fy - cell * 0.1, cell * 0.09, 0, Math.PI * 2);
    ctx.fill();

    // Bonus Golden Star (+3)
    if (bonusRef.current) {
      const bx = (bonusRef.current.x + 0.5) * cell;
      const by = (bonusRef.current.y + 0.5) * cell;
      const bGlow = ctx.createRadialGradient(bx, by, cell * 0.06, bx, by, cell * 0.65);
      bGlow.addColorStop(0, 'rgba(250,204,21,0.65)');
      bGlow.addColorStop(1, 'rgba(250,204,21,0)');
      ctx.fillStyle = bGlow;
      ctx.beginPath();
      ctx.arc(bx, by, cell * 0.65, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.arc(bx, by, cell * 0.4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Snake segments with tapered tail & eyes on head
    const total = snakeRef.current.length;
    for (let i = total - 1; i >= 0; i -= 1) {
      const seg = snakeRef.current[i];
      const t = total > 1 ? i / (total - 1) : 0;
      const pad = i === 0 ? 1 : 1.5 + t * 1.8;
      ctx.fillStyle = i === 0 ? '#4ADE80' : i % 2 === 0 ? '#10B981' : '#059669';
      ctx.beginPath();
      ctx.roundRect(seg.x * cell + pad, seg.y * cell + pad, cell - pad * 2, cell - pad * 2, i === 0 ? 6 : 5);
      ctx.fill();

      if (i === 0) {
        const cx = (seg.x + 0.5) * cell;
        const cy = (seg.y + 0.5) * cell;
        const d = dirRef.current;
        const ex1 = d === 'LEFT' ? cx - cell * 0.16 : d === 'RIGHT' ? cx + cell * 0.16 : cx - cell * 0.15;
        const ey1 = d === 'UP' ? cy - cell * 0.16 : d === 'DOWN' ? cy + cell * 0.16 : cy - cell * 0.15;
        const ex2 = d === 'LEFT' ? cx - cell * 0.16 : d === 'RIGHT' ? cx + cell * 0.16 : cx + cell * 0.15;
        const ey2 = d === 'UP' ? cy - cell * 0.16 : d === 'DOWN' ? cy + cell * 0.16 : cy + cell * 0.15;
        ctx.fillStyle = '#0B141A';
        ctx.beginPath();
        ctx.arc(ex1, ey1, cell * 0.08, 0, Math.PI * 2);
        ctx.arc(ex2, ey2, cell * 0.08, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }, []);

  const startGame = useCallback(() => {
    snakeRef.current = [{ x: 9, y: 9 }, { x: 8, y: 9 }, { x: 7, y: 9 }];
    dirRef.current = 'RIGHT';
    nextDirRef.current = 'RIGHT';
    foodRef.current = randCell(snakeRef.current);
    bonusRef.current = null;
    scoreRef.current = 0;
    setScore(0);
    setGameOver(false);
    setPaused(false);
    setRunning(true);
    draw();
  }, [draw]);

  const setDirection = useCallback((d: Dir) => {
    const cur = dirRef.current;
    if (
      (d === 'UP' && cur === 'DOWN') ||
      (d === 'DOWN' && cur === 'UP') ||
      (d === 'LEFT' && cur === 'RIGHT') ||
      (d === 'RIGHT' && cur === 'LEFT')
    ) {
      return;
    }
    nextDirRef.current = d;
  }, []);

  useEffect(() => {
    draw();
  }, [draw]);

  useEffect(() => {
    if (!running || paused || gameOver) return;
    const speed = Math.max(72, 148 - Math.min(60, Math.floor(score / 4) * 5));
    const timer = window.setInterval(() => {
      dirRef.current = nextDirRef.current;
      const head = snakeRef.current[0];
      const next: Pt = { x: head.x, y: head.y };
      if (dirRef.current === 'UP') next.y -= 1;
      if (dirRef.current === 'DOWN') next.y += 1;
      if (dirRef.current === 'LEFT') next.x -= 1;
      if (dirRef.current === 'RIGHT') next.x += 1;

      if (wrapWalls) {
        next.x = (next.x + GRID) % GRID;
        next.y = (next.y + GRID) % GRID;
      }

      const hitWall = !wrapWalls && (next.x < 0 || next.x >= GRID || next.y < 0 || next.y >= GRID);
      const hitSelf = snakeRef.current.some((s) => s.x === next.x && s.y === next.y);
      if (hitWall || hitSelf) {
        gameSfx.lose();
        setRunning(false);
        setGameOver(true);
        return;
      }

      const body = [next, ...snakeRef.current];
      let grew = false;
      if (next.x === foodRef.current.x && next.y === foodRef.current.y) {
        grew = true;
        gameSfx.eat();
        scoreRef.current += 1;
        setScore(scoreRef.current);
        foodRef.current = randCell(body);
        if (scoreRef.current % 5 === 0 && !bonusRef.current) {
          bonusRef.current = randCell([...body, foodRef.current]);
        }
      } else if (bonusRef.current && next.x === bonusRef.current.x && next.y === bonusRef.current.y) {
        grew = true;
        gameSfx.match();
        scoreRef.current += 3;
        setScore(scoreRef.current);
        bonusRef.current = null;
      }

      if (!grew) body.pop();
      snakeRef.current = body;

      if (scoreRef.current > best) {
        setBest(scoreRef.current);
        updateGamesStats((s) => ({ ...s, snakeBest: scoreRef.current }));
        onStatsChange?.();
      }
      draw();
    }, speed);

    return () => window.clearInterval(timer);
  }, [running, paused, gameOver, wrapWalls, score, best, draw, onStatsChange]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp' || e.key === 'w') {
        e.preventDefault();
        setDirection('UP');
      } else if (e.key === 'ArrowDown' || e.key === 's') {
        e.preventDefault();
        setDirection('DOWN');
      } else if (e.key === 'ArrowLeft' || e.key === 'a') {
        e.preventDefault();
        setDirection('LEFT');
      } else if (e.key === 'ArrowRight' || e.key === 'd') {
        e.preventDefault();
        setDirection('RIGHT');
      } else if (e.key === ' ') {
        e.preventDefault();
        if (running && !gameOver) setPaused((p) => !p);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setDirection, running, gameOver]);

  return (
    <div className="space-y-3.5 max-w-sm mx-auto">
      <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#182329] border border-white/5 text-xs font-bold">
        <div className="flex items-center gap-3">
          <span>النقاط: <span className="text-[#25D366] font-mono">{score}</span></span>
          <span>الأفضل: <span className="text-amber-400 font-mono">{best}</span></span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              gameSfx.tap();
              setWrapWalls((w) => !w);
            }}
            className={`px-2 py-1 rounded-lg text-[10.5px] font-bold inline-flex items-center gap-1 border cursor-pointer ${
              wrapWalls
                ? 'bg-[#25D366]/15 border-[#25D366]/45 text-[#25D366]'
                : 'bg-[#0F1C24] border-white/5 text-ink-muted'
            }`}
            title="العبور عبر الجدران"
          >
            <InfinityIcon className="w-3 h-3" />
            <span>جدران مفتوحة</span>
          </button>

          {running && !gameOver && (
            <button
              type="button"
              onClick={() => {
                gameSfx.tap();
                setPaused((p) => !p);
              }}
              className="w-7 h-7 rounded-lg bg-[#0F1C24] hover:bg-white/10 border border-white/5 flex items-center justify-center cursor-pointer text-ink"
              aria-label={paused ? 'استئناف' : 'إيقاف مؤقت'}
            >
              {paused ? <Play className="w-3.5 h-3.5 text-[#25D366]" /> : <Pause className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>
      </div>

      <div
        className="relative rounded-2xl overflow-hidden border-2 border-[#22323A] shadow-2xl touch-none"
        onTouchStart={(e) => {
          const t = e.touches[0];
          if (t) touchStartRef.current = { x: t.clientX, y: t.clientY };
        }}
        onTouchEnd={(e) => {
          const start = touchStartRef.current;
          const t = e.changedTouches[0];
          if (!start || !t) return;
          const dx = t.clientX - start.x;
          const dy = t.clientY - start.y;
          if (Math.max(Math.abs(dx), Math.abs(dy)) < 18) return;
          if (Math.abs(dx) > Math.abs(dy)) setDirection(dx > 0 ? 'RIGHT' : 'LEFT');
          else setDirection(dy > 0 ? 'DOWN' : 'UP');
          touchStartRef.current = null;
        }}
      >
        <canvas ref={canvasRef} width={360} height={360} className="w-full h-auto block" />
        {(!running || paused || gameOver) && (
          <div className="absolute inset-0 bg-black/55 backdrop-blur-[2px] flex flex-col items-center justify-center gap-3">
            {gameOver && (
              <p className="text-base font-bold text-white">انتهت اللعبة! النقاط: {score}</p>
            )}
            {paused && !gameOver && (
              <p className="text-base font-bold text-white">متوقف مؤقتاً</p>
            )}
            <button
              type="button"
              onClick={() => (paused && !gameOver ? setPaused(false) : startGame())}
              className="px-6 py-2.5 rounded-full bg-[#25D366] hover:bg-[#00A884] text-[#0B141A] text-sm font-bold inline-flex items-center gap-2 cursor-pointer shadow-lg"
            >
              {gameOver ? (
                <RotateCcw className="w-4 h-4" />
              ) : (
                <Play className="w-4 h-4 fill-current" />
              )}
              <span>{gameOver ? 'العب مجدداً' : paused ? 'استئناف' : 'ابدأ اللعبة'}</span>
            </button>
          </div>
        )}
      </div>

      {/* Touch D-Pad */}
      <div dir="ltr" className="grid grid-cols-3 gap-2 max-w-[196px] mx-auto">
        <div />
        <button type="button" onClick={() => setDirection('UP')} className="h-12 rounded-xl bg-[#182329] active:bg-[#25D366] active:text-[#0B141A] flex items-center justify-center cursor-pointer border border-white/5" aria-label="أعلى">
          <ArrowUp className="w-5 h-5" />
        </button>
        <div />
        <button type="button" onClick={() => setDirection('LEFT')} className="h-12 rounded-xl bg-[#182329] active:bg-[#25D366] active:text-[#0B141A] flex items-center justify-center cursor-pointer border border-white/5" aria-label="يسار">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <button type="button" onClick={() => setDirection('DOWN')} className="h-12 rounded-xl bg-[#182329] active:bg-[#25D366] active:text-[#0B141A] flex items-center justify-center cursor-pointer border border-white/5" aria-label="أسفل">
          <ArrowDown className="w-5 h-5" />
        </button>
        <button type="button" onClick={() => setDirection('RIGHT')} className="h-12 rounded-xl bg-[#182329] active:bg-[#25D366] active:text-[#0B141A] flex items-center justify-center cursor-pointer border border-white/5" aria-label="يمين">
          <ArrowRight className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
}
