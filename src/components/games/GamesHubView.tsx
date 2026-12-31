import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Brain,
  CircleDot,
  Dice5,
  Gamepad2,
  Grid2x2,
  Hash,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Wifi,
  Zap,
} from 'lucide-react';
import { SavedContactRecord } from '../../lib/userService';
import {
  GameRoomState,
  getGameLabelAr,
  joinGameRoom,
  leaveGameRoom,
  normalizeGameRoomCode,
  OnlineGameType,
  subscribeGameRoom,
  subscribeMyGameRooms,
} from '../../lib/gameRoomService';
import { isGamesMuted, setGamesMuted, gameSfx } from './gameAudio';
import { loadGamesStats } from './gameStats';
import { GameRoomLobby } from './GameRoomLobby';
import { LudoGame } from './LudoGame';
import { TicTacToeGame } from './TicTacToeGame';
import { ConnectFourGame } from './ConnectFourGame';
import { SnakeGame } from './SnakeGame';
import { MemoryMatchGame } from './MemoryMatchGame';
import { Game2048 } from './Game2048';

type GameId = 'hub' | 'ludo' | 'xo' | 'connect4' | 'snake' | 'memory' | 'g2048';

interface GameCardMeta {
  id: Exclude<GameId, 'hub'>;
  title: string;
  subtitle: string;
  accent: string;
  icon: typeof Dice5;
  onlineCapable?: boolean;
  statText: (s: ReturnType<typeof loadGamesStats>) => string;
}

const OTHER_GAMES: GameCardMeta[] = [
  {
    id: 'xo',
    title: 'إكس أو (XO)',
    subtitle: 'أونلاين مع صديق أو ضد الذكاء',
    accent: '#25D366',
    icon: Hash,
    onlineCapable: true,
    statText: (s) => `الفوز: ${s.xoWins}`,
  },
  {
    id: 'connect4',
    title: 'أربعة على التوالي',
    subtitle: 'أونلاين أو ضد الذكاء',
    accent: '#F59E0B',
    icon: CircleDot,
    onlineCapable: true,
    statText: (s) => `الفوز: ${s.connect4Wins}`,
  },
  {
    id: 'snake',
    title: 'الثعبان',
    subtitle: 'سرعة وتفاح ذهبي',
    accent: '#4ADE80',
    icon: Zap,
    statText: (s) => `الأفضل: ${s.snakeBest}`,
  },
  {
    id: 'memory',
    title: 'لعبة الذاكرة',
    subtitle: 'طابق البطاقات المتشابهة',
    accent: '#38BDF8',
    icon: Brain,
    statText: (s) => (s.memoryBestMoves > 0 ? `الأفضل: ${s.memoryBestMoves} حركة` : 'جديدة'),
  },
  {
    id: 'g2048',
    title: '2048',
    subtitle: 'ادمج الأرقام حتى 2048',
    accent: '#EC4899',
    icon: Grid2x2,
    statText: (s) => `الأفضل: ${s.best2048}`,
  },
];

interface GamesHubViewProps {
  userUid?: string;
  userName?: string;
  isSignedIn?: boolean;
  contacts?: SavedContactRecord[];
  initialRoomCode?: string | null;
  onClearInitialRoomCode?: () => void;
  onSignIn?: () => void;
  onInviteFriend?: (contact: SavedContactRecord, room: GameRoomState) => Promise<void>;
  onToast?: (msg: string) => void;
  onBack?: () => void;
}

export function GamesHubView({
  userUid = '',
  userName = 'لاعب',
  isSignedIn = false,
  contacts = [],
  initialRoomCode = null,
  onClearInitialRoomCode,
  onSignIn,
  onInviteFriend,
  onToast,
  onBack,
}: GamesHubViewProps) {
  const [activeGame, setActiveGame] = useState<GameId>('hub');
  const [muted, setMuted] = useState(() => isGamesMuted());
  const [stats, setStats] = useState(() => loadGamesStats());

  const [lobbyOpen, setLobbyOpen] = useState(false);
  const [lobbyDefaultGame, setLobbyDefaultGame] = useState<OnlineGameType>('ludo');
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [activeRoom, setActiveRoom] = useState<GameRoomState | null>(null);
  const [myRooms, setMyRooms] = useState<GameRoomState[]>([]);

  const toast = (msg: string) => onToast?.(msg);
  const refreshStats = () => setStats(loadGamesStats());

  // Subscribe to user's open rooms for quick resume
  useEffect(() => {
    if (!isSignedIn || !userUid) {
      setMyRooms([]);
      return;
    }
    return subscribeMyGameRooms(userUid, (rooms) => {
      setMyRooms(rooms);
    });
  }, [isSignedIn, userUid]);

  // Subscribe to currently entered room
  useEffect(() => {
    if (!isSignedIn || !activeRoomId) {
      setActiveRoom(null);
      return;
    }
    return subscribeGameRoom(activeRoomId, (room) => {
      if (!room) {
        setActiveRoom(null);
        setActiveRoomId(null);
        setLobbyOpen(false);
        return;
      }
      setActiveRoom(room);
      if (room.status === 'playing' || room.status === 'finished') {
        setLobbyOpen(false);
        setActiveGame(room.gameType);
      }
    });
  }, [isSignedIn, activeRoomId]);

  // Auto-join room opened from chat invite or deep link (?game=CODE)
  useEffect(() => {
    const clean = initialRoomCode ? normalizeGameRoomCode(initialRoomCode) : '';
    if (!clean) return;
    if (!isSignedIn || !userUid) {
      setLobbyOpen(true);
      return;
    }
    let cancelled = false;
    joinGameRoom({ roomId: clean, userUid, userName })
      .then((room) => {
        if (cancelled) return;
        setActiveRoomId(room.roomId);
        setActiveRoom(room);
        setLobbyDefaultGame(room.gameType);
        if (room.status === 'waiting') {
          setLobbyOpen(true);
        } else {
          setLobbyOpen(false);
          setActiveGame(room.gameType);
        }
        onClearInitialRoomCode?.();
      })
      .catch((err) => {
        if (cancelled) return;
        toast(err instanceof Error ? err.message : 'تعذّر الانضمام إلى الغرفة.');
        onClearInitialRoomCode?.();
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialRoomCode, isSignedIn, userUid]);

  const openLobbyFor = (gameType: OnlineGameType) => {
    gameSfx.tap();
    setLobbyDefaultGame(gameType);
    setLobbyOpen(true);
  };

  const handleLeaveActiveRoom = async () => {
    if (!activeRoom || !userUid) {
      setActiveRoomId(null);
      setActiveRoom(null);
      setLobbyOpen(false);
      return;
    }
    try {
      await leaveGameRoom(activeRoom, userUid);
      setActiveRoomId(null);
      setActiveRoom(null);
      setLobbyOpen(false);
      setActiveGame('hub');
      toast('غادرت الغرفة');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'تعذّر مغادرة الغرفة.');
    }
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    setGamesMuted(next);
    if (!next) gameSfx.tap();
  };

  const activeTitle =
    activeGame === 'hub'
      ? 'صالة الألعاب'
      : activeGame === 'ludo'
      ? 'لودو برو'
      : OTHER_GAMES.find((g) => g.id === activeGame)?.title || 'صالة الألعاب';

  return (
    <div dir="rtl" className="min-h-full bg-[#0B141A] text-ink flex flex-col pb-24 lg:pb-8">
      {/* Header */}
      <header className="sticky top-0 z-20 flex items-center justify-between px-4 min-h-14 pt-[env(safe-area-inset-top)] bg-[#0F1C24] border-b border-white/5 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          {(activeGame !== 'hub' || onBack) && (
            <button
              type="button"
              onClick={() => {
                gameSfx.tap();
                if (activeGame !== 'hub') setActiveGame('hub');
                else onBack?.();
              }}
              className="w-9 h-9 rounded-full hover:bg-white/10 text-ink flex items-center justify-center shrink-0 cursor-pointer"
              aria-label="رجوع"
            >
              <ArrowRight className="w-5 h-5" />
            </button>
          )}
          <Gamepad2 className="w-5 h-5 text-[#25D366] shrink-0" />
          <h2 className="text-[17px] font-bold text-ink truncate">{activeTitle}</h2>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => openLobbyFor(activeGame === 'xo' || activeGame === 'connect4' ? activeGame : 'ludo')}
            className="px-2.5 py-1.5 rounded-full bg-[#0A332C] hover:bg-[#0E433A] border border-[#25D366]/40 text-[11px] font-bold text-[#25D366] inline-flex items-center gap-1 cursor-pointer"
          >
            <Users className="w-3.5 h-3.5" />
            <span>غرف الأصدقاء</span>
          </button>
          <button
            type="button"
            onClick={toggleMute}
            className="w-9 h-9 rounded-full hover:bg-white/10 text-ink-muted hover:text-ink flex items-center justify-center cursor-pointer"
            aria-label={muted ? 'تشغيل الصوت' : 'كتم الصوت'}
            title={muted ? 'تفعيل مؤثرات الألعاب' : 'كتم مؤثرات الألعاب'}
          >
            {muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5 text-[#25D366]" />}
          </button>
        </div>
      </header>

      <div className="flex-1 w-full max-w-2xl mx-auto px-4 pt-5 space-y-5">
        {activeGame === 'hub' ? (
          <>
            {/* Active open rooms resume strip */}
            {myRooms.length > 0 && (
              <div className="space-y-2">
                {myRooms.slice(0, 2).map((room) => (
                  <button
                    key={room.roomId}
                    type="button"
                    onClick={() => {
                      gameSfx.tap();
                      setActiveRoomId(room.roomId);
                      setActiveRoom(room);
                      if (room.status === 'waiting') setLobbyOpen(true);
                      else setActiveGame(room.gameType);
                    }}
                    className="w-full px-4 py-3 rounded-2xl bg-[#0A332C] hover:bg-[#0D4138] border border-[#25D366]/45 flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 text-right">
                      <Wifi className="w-4 h-4 text-[#25D366] shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-white truncate">
                          غرفة نشطة: {getGameLabelAr(room.gameType)} · <span dir="ltr" className="font-mono">{room.roomId}</span>
                        </p>
                        <p className="text-[11px] text-emerald-200/80 truncate">
                          {room.playerUids.length}/{room.maxPlayers} لاعبين ·{' '}
                          {room.status === 'waiting' ? 'بانتظار البدء' : 'اضغط للمتابعة'}
                        </p>
                      </div>
                    </div>
                    <span className="text-xs font-black text-[#25D366] shrink-0">دخول ←</span>
                  </button>
                ))}
              </div>
            )}

            {/* Featured Ludo Pro Hero Card */}
            <div className="rounded-2xl bg-gradient-to-br from-[#182830] to-[#111D24] border border-[#25D366]/40 p-5 shadow-2xl space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div className="min-w-0 flex-1 space-y-1.5">
                  <p className="text-xs text-[#25D366] font-bold flex items-center gap-1.5">
                    <Trophy className="w-3.5 h-3.5 text-amber-400" />
                    <span>الإصدار الاحترافي الجديد</span>
                    <span aria-hidden="true">·</span>
                    <span>الفوز: {stats.ludoWins}</span>
                  </p>
                  <h3 className="text-2xl font-black text-ink">لودو</h3>
                  <p className="text-xs text-ink-muted leading-relaxed">
                    رقعة ثلاثية الأبعاد كلاسيكية، حركة قفز حيوية، نجوم أمان، ولعب مباشر أونلاين مع الأصدقاء أو الذكاء الاصطناعي.
                  </p>
                </div>

                {/* Mini Ludo Board Artwork */}
                <svg
                  viewBox="0 0 60 60"
                  className="w-20 h-20 rounded-xl shrink-0 shadow-lg border border-white/10"
                >
                  <rect width="60" height="60" fill="#F8FAFC" />
                  <rect x="0" y="0" width="24" height="24" fill="#EF4444" />
                  <rect x="4" y="4" width="16" height="16" rx="2" fill="#FFFFFF" />
                  <rect x="36" y="0" width="24" height="24" fill="#10B981" />
                  <rect x="40" y="4" width="16" height="16" rx="2" fill="#FFFFFF" />
                  <rect x="36" y="36" width="24" height="24" fill="#F59E0B" />
                  <rect x="40" y="40" width="16" height="16" rx="2" fill="#FFFFFF" />
                  <rect x="0" y="36" width="24" height="24" fill="#3B82F6" />
                  <rect x="4" y="40" width="16" height="16" rx="2" fill="#FFFFFF" />
                  <polygon points="24,24 24,36 30,30" fill="#EF4444" />
                  <polygon points="24,24 36,24 30,30" fill="#10B981" />
                  <polygon points="36,24 36,36 30,30" fill="#F59E0B" />
                  <polygon points="24,36 36,36 30,30" fill="#3B82F6" />
                  <circle cx="12" cy="12" r="3.5" fill="#EF4444" />
                  <circle cx="48" cy="12" r="3.5" fill="#10B981" />
                  <circle cx="48" cy="48" r="3.5" fill="#F59E0B" />
                  <circle cx="12" cy="48" r="3.5" fill="#3B82F6" />
                </svg>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    gameSfx.tap();
                    setActiveGame('ludo');
                  }}
                  className="py-2.5 rounded-xl bg-[#25D366] hover:bg-[#1FB858] text-[#0B141A] text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98]"
                >
                  <Dice5 className="w-4 h-4" />
                  <span>العب الآن</span>
                </button>
                <button
                  type="button"
                  onClick={() => openLobbyFor('ludo')}
                  className="py-2.5 rounded-xl bg-[#0A332C] hover:bg-[#0F4A40] border border-[#25D366]/45 text-emerald-100 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98]"
                >
                  <Users className="w-4 h-4 text-[#25D366]" />
                  <span>استضافة / مع صديق</span>
                </button>
              </div>
            </div>

            {/* Games Library Grid */}
            <div className="space-y-3">
              <p className="text-xs font-bold text-ink-muted px-1">ألعاب ممتعة أخرى</p>
              <div className="grid grid-cols-2 gap-3">
                {OTHER_GAMES.map((game) => {
                  const Icon = game.icon;
                  return (
                    <button
                      key={game.id}
                      type="button"
                      onClick={() => {
                        gameSfx.tap();
                        setActiveGame(game.id);
                      }}
                      className="text-right rounded-2xl bg-[#182329] hover:bg-[#1D2B33] border border-white/5 p-4 space-y-2.5 transition-all active:scale-[0.98] cursor-pointer"
                    >
                      <div className="flex items-center justify-between">
                        <div
                          className="w-11 h-11 rounded-xl flex items-center justify-center"
                          style={{ backgroundColor: `${game.accent}20`, color: game.accent }}
                        >
                          <Icon className="w-6 h-6" />
                        </div>
                        {game.onlineCapable && (
                          <Wifi className="w-3.5 h-3.5 text-[#25D366]/80" aria-label="لعب أونلاين جماعي" />
                        )}
                      </div>
                      <div className="space-y-0.5">
                        <h4 className="text-sm font-bold text-ink truncate">{game.title}</h4>
                        <p className="text-[11px] text-ink-muted truncate">{game.subtitle}</p>
                        <p className="text-[10.5px] font-semibold pt-0.5" style={{ color: game.accent }}>
                          {game.statText(stats)}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        ) : (
          <div className="pt-1">
            {activeGame === 'ludo' && (
              <LudoGame
                onlineRoom={activeRoom?.gameType === 'ludo' ? activeRoom : null}
                currentUid={userUid}
                onWin={refreshStats}
                onOpenOnlineLobby={() => openLobbyFor('ludo')}
                onLeaveRoom={activeRoom?.gameType === 'ludo' ? () => void handleLeaveActiveRoom() : undefined}
                onToast={toast}
              />
            )}
            {activeGame === 'xo' && (
              <TicTacToeGame
                onlineRoom={activeRoom?.gameType === 'xo' ? activeRoom : null}
                currentUid={userUid}
                onStatsChange={refreshStats}
                onOpenOnlineLobby={() => openLobbyFor('xo')}
                onLeaveRoom={activeRoom?.gameType === 'xo' ? () => void handleLeaveActiveRoom() : undefined}
                onToast={toast}
              />
            )}
            {activeGame === 'connect4' && (
              <ConnectFourGame
                onlineRoom={activeRoom?.gameType === 'connect4' ? activeRoom : null}
                currentUid={userUid}
                onStatsChange={refreshStats}
                onOpenOnlineLobby={() => openLobbyFor('connect4')}
                onLeaveRoom={activeRoom?.gameType === 'connect4' ? () => void handleLeaveActiveRoom() : undefined}
                onToast={toast}
              />
            )}
            {activeGame === 'snake' && <SnakeGame onStatsChange={refreshStats} />}
            {activeGame === 'memory' && <MemoryMatchGame onStatsChange={refreshStats} />}
            {activeGame === 'g2048' && <Game2048 onStatsChange={refreshStats} />}
          </div>
        )}
      </div>

      {lobbyOpen && (
        <GameRoomLobby
          defaultGame={lobbyDefaultGame}
          userUid={userUid}
          userName={userName}
          isSignedIn={isSignedIn}
          contacts={contacts}
          activeRoom={activeRoom}
          onRoomEntered={(room) => {
            setActiveRoomId(room.roomId);
            setActiveRoom(room);
            if (room.status === 'playing' || room.status === 'finished') {
              setLobbyOpen(false);
              setActiveGame(room.gameType);
            }
          }}
          onRoomLeft={() => {
            setActiveRoomId(null);
            setActiveRoom(null);
          }}
          onSignIn={onSignIn}
          onInviteFriend={onInviteFriend}
          onClose={() => setLobbyOpen(false)}
          onToast={toast}
        />
      )}
    </div>
  );
}
