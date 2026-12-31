export interface GamesStats {
  ludoWins: number;
  xoWins: number;
  xoDraws: number;
  connect4Wins: number;
  snakeBest: number;
  memoryBestMoves: number; // 0 means not set yet
  best2048: number;
}

const STATS_KEY = 'hummi.games.stats.v1';

const DEFAULT_STATS: GamesStats = {
  ludoWins: 0,
  xoWins: 0,
  xoDraws: 0,
  connect4Wins: 0,
  snakeBest: 0,
  memoryBestMoves: 0,
  best2048: 0,
};

export function loadGamesStats(): GamesStats {
  if (typeof window === 'undefined') return DEFAULT_STATS;
  try {
    const raw = window.localStorage.getItem(STATS_KEY);
    if (!raw) return DEFAULT_STATS;
    const parsed = JSON.parse(raw) as Partial<GamesStats>;
    return {
      ludoWins: typeof parsed.ludoWins === 'number' ? parsed.ludoWins : 0,
      xoWins: typeof parsed.xoWins === 'number' ? parsed.xoWins : 0,
      xoDraws: typeof parsed.xoDraws === 'number' ? parsed.xoDraws : 0,
      connect4Wins: typeof parsed.connect4Wins === 'number' ? parsed.connect4Wins : 0,
      snakeBest: typeof parsed.snakeBest === 'number' ? parsed.snakeBest : 0,
      memoryBestMoves: typeof parsed.memoryBestMoves === 'number' ? parsed.memoryBestMoves : 0,
      best2048: typeof parsed.best2048 === 'number' ? parsed.best2048 : 0,
    };
  } catch {
    return DEFAULT_STATS;
  }
}

export function updateGamesStats(updater: (prev: GamesStats) => GamesStats): GamesStats {
  const next = updater(loadGamesStats());
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STATS_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }
  return next;
}
