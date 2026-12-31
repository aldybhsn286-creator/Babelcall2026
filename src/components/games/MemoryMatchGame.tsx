import { useEffect, useState } from 'react';
import { Flame, RotateCcw, Timer, Trophy } from 'lucide-react';
import { gameSfx } from './gameAudio';
import { loadGamesStats, updateGamesStats } from './gameStats';

const ALL_EMOJIS = ['🦜', '🎲', '🚀', '⚡', '🎧', '🌟', '💎', '🔥', '👑', '🎯'];
type Difficulty = 'easy' | 'medium' | 'hard';

const DIFF_CONFIG: Record<Difficulty, { label: string; pairs: number; colsClass: string }> = {
  easy: { label: 'سهل (4×3)', pairs: 6, colsClass: 'grid-cols-4' },
  medium: { label: 'متوسط (4×4)', pairs: 8, colsClass: 'grid-cols-4' },
  hard: { label: 'صعب (5×4)', pairs: 10, colsClass: 'grid-cols-5' },
};

interface CardItem {
  id: number;
  emoji: string;
  matched: boolean;
}

function buildDeck(pairs: number): CardItem[] {
  const subset = ALL_EMOJIS.slice(0, pairs);
  const doubled = [...subset, ...subset];
  for (let i = doubled.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [doubled[i], doubled[j]] = [doubled[j], doubled[i]];
  }
  return doubled.map((emoji, idx) => ({ id: idx, emoji, matched: false }));
}

export function MemoryMatchGame({ onStatsChange }: { onStatsChange?: () => void }) {
  const [difficulty, setDifficulty] = useState<Difficulty>('medium');
  const [cards, setCards] = useState<CardItem[]>(() => buildDeck(DIFF_CONFIG.medium.pairs));
  const [flipped, setFlipped] = useState<number[]>([]);
  const [moves, setMoves] = useState(0);
  const [streak, setStreak] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [started, setStarted] = useState(false);
  const [locked, setLocked] = useState(false);
  const [bestMoves, setBestMoves] = useState(() => loadGamesStats().memoryBestMoves);

  const won = cards.length > 0 && cards.every((c) => c.matched);

  const restart = (nextDiff: Difficulty = difficulty) => {
    setDifficulty(nextDiff);
    setCards(buildDeck(DIFF_CONFIG[nextDiff].pairs));
    setFlipped([]);
    setMoves(0);
    setStreak(0);
    setSeconds(0);
    setStarted(false);
    setLocked(false);
  };

  useEffect(() => {
    if (!started || won) return;
    const t = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [started, won]);

  useEffect(() => {
    if (flipped.length !== 2) return;
    setLocked(true);
    const [a, b] = flipped;
    if (cards[a].emoji === cards[b].emoji) {
      gameSfx.match();
      setStreak((s) => s + 1);
      const timer = window.setTimeout(() => {
        setCards((prev) =>
          prev.map((c, idx) => (idx === a || idx === b ? { ...c, matched: true } : c))
        );
        setFlipped([]);
        setLocked(false);
      }, 240);
      return () => window.clearTimeout(timer);
    }
    setStreak(0);
    const timer = window.setTimeout(() => {
      setFlipped([]);
      setLocked(false);
    }, 620);
    return () => window.clearTimeout(timer);
  }, [flipped, cards]);

  useEffect(() => {
    if (!won || moves === 0) return;
    gameSfx.win();
    if (difficulty === 'medium' && (bestMoves === 0 || moves < bestMoves)) {
      setBestMoves(moves);
      updateGamesStats((s) => ({ ...s, memoryBestMoves: moves }));
      onStatsChange?.();
    }
  }, [won, moves, difficulty, bestMoves, onStatsChange]);

  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  const timeLabel = `${mins}:${secs.toString().padStart(2, '0')}`;

  return (
    <div className="space-y-3.5 max-w-sm mx-auto">
      {/* Difficulty Selector */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#182329] border border-white/5">
          {(Object.keys(DIFF_CONFIG) as Difficulty[]).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => {
                gameSfx.tap();
                restart(d);
              }}
              className={`px-2 py-1 rounded-lg text-[10.5px] font-bold cursor-pointer ${
                difficulty === d ? 'bg-[#25D366] text-[#0B141A]' : 'text-ink-muted hover:text-ink'
              }`}
            >
              {DIFF_CONFIG[d].label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => {
            gameSfx.tap();
            restart(difficulty);
          }}
          className="px-2.5 py-1.5 rounded-lg bg-[#182329] hover:bg-white/10 border border-white/5 text-xs font-semibold text-ink inline-flex items-center gap-1 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5 text-[#25D366]" />
          <span>جديدة</span>
        </button>
      </div>

      {/* Stats Strip */}
      <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#182329] border border-white/5 text-xs font-bold">
        <span>الحركات: <span className="text-[#25D366] font-mono">{moves}</span></span>
        <span className="inline-flex items-center gap-1 text-sky-300 font-mono">
          <Timer className="w-3.5 h-3.5" />
          {timeLabel}
        </span>
        {streak >= 2 ? (
          <span className="inline-flex items-center gap-1 text-amber-400">
            <Flame className="w-3.5 h-3.5" />
            ×{streak}
          </span>
        ) : bestMoves > 0 ? (
          <span className="text-ink-muted">الأفضل: <span className="text-amber-400 font-mono">{bestMoves}</span></span>
        ) : (
          <span className="text-ink-muted">{DIFF_CONFIG[difficulty].pairs} أزواج</span>
        )}
      </div>

      {/* Cards Grid */}
      <div className={`grid ${DIFF_CONFIG[difficulty].colsClass} gap-2`}>
        {cards.map((card, idx) => {
          const revealed = card.matched || flipped.includes(idx);
          return (
            <button
              key={card.id}
              type="button"
              disabled={locked || revealed}
              onClick={() => {
                if (!started) setStarted(true);
                gameSfx.tap();
                const nextFlipped = [...flipped, idx];
                setFlipped(nextFlipped);
                if (nextFlipped.length === 2) setMoves((m) => m + 1);
              }}
              className={`aspect-square rounded-2xl text-2xl sm:text-3xl flex items-center justify-center transition-all cursor-pointer active:scale-95 ${
                card.matched
                  ? 'bg-[#0A332C] border border-[#25D366]/55 scale-[0.97] shadow-[0_0_12px_rgba(37,211,102,0.2)]'
                  : revealed
                  ? 'bg-[#1F2C34] border border-sky-400/50'
                  : 'bg-[#182329] hover:bg-[#22323A] border border-white/10 text-ink-muted font-bold'
              }`}
            >
              {revealed ? card.emoji : '?'}
            </button>
          );
        })}
      </div>

      {won && (
        <div className="px-4 py-3 rounded-2xl bg-[#0A332C] border border-[#25D366]/45 flex items-center justify-center gap-2 text-sm font-bold text-[#25D366]">
          <Trophy className="w-4 h-4 text-amber-400" />
          <span>رائع! أنهيتها في {moves} حركة ({timeLabel})</span>
        </div>
      )}
    </div>
  );
}
