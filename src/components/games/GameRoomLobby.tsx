import { useState } from 'react';
import {
  Check,
  Copy,
  Crown,
  Loader2,
  Mail,
  Play,
  Send,
  Share2,
  Users,
  X,
} from 'lucide-react';
import {
  buildMailtoHref,
  isValidEmailAddress,
  lookupByEmail,
  normalizeEmail,
  SavedContactRecord,
} from '../../lib/userService';
import {
  createGameRoom,
  GameRoomState,
  getGameInviteUrl,
  getGameLabelAr,
  joinGameRoom,
  leaveGameRoom,
  normalizeGameRoomCode,
  OnlineGameType,
  startGameRoom,
} from '../../lib/gameRoomService';
import { resolveAvatarUrl } from '../../utils/avatarPresets';
import { copyTextToClipboard } from '../../utils/share';
import { gameSfx } from './gameAudio';

const COLOR_BADGE: Record<string, { label: string; bg: string }> = {
  red: { label: 'أحمر', bg: '#EF4444' },
  green: { label: 'أخضر', bg: '#22C55E' },
  yellow: { label: 'أصفر', bg: '#EAB308' },
  blue: { label: 'أزرق', bg: '#3B82F6' },
  X: { label: 'X', bg: '#25D366' },
  O: { label: 'O', bg: '#38BDF8' },
  emerald: { label: 'أخضر', bg: '#25D366' },
  amber: { label: 'أصفر', bg: '#F59E0B' },
};

interface GameRoomLobbyProps {
  defaultGame?: OnlineGameType;
  userUid: string;
  userName: string;
  isSignedIn: boolean;
  contacts: SavedContactRecord[];
  activeRoom: GameRoomState | null;
  onRoomEntered: (room: GameRoomState) => void;
  onRoomLeft: () => void;
  onSignIn?: () => void;
  onInviteFriend?: (contact: SavedContactRecord, room: GameRoomState) => Promise<void>;
  onClose: () => void;
  onToast: (msg: string) => void;
}

export function GameRoomLobby({
  defaultGame = 'ludo',
  userUid,
  userName,
  isSignedIn,
  contacts,
  activeRoom,
  onRoomEntered,
  onRoomLeft,
  onSignIn,
  onInviteFriend,
  onClose,
  onToast,
}: GameRoomLobbyProps) {
  const [selectedGame, setSelectedGame] = useState<OnlineGameType>(defaultGame);
  const [maxPlayers, setMaxPlayers] = useState<2 | 4>(2);
  const [joinCode, setJoinCode] = useState('');
  const [busy, setBusy] = useState<'create' | 'join' | 'start' | 'leave' | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [invitedUids, setInvitedUids] = useState<Record<string, boolean>>({});
  const [invitingUid, setInvitingUid] = useState<string | null>(null);

  const [emailDraft, setEmailDraft] = useState('');
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailResult, setEmailResult] = useState<
    | null
    | { status: 'invited_in_app'; email: string; displayName: string; username: string }
    | { status: 'already_in_room'; email: string; displayName: string }
    | { status: 'not_registered'; email: string }
    | { status: 'self'; email: string }
  >(null);

  const runEmailInviteForRoom = async (room: GameRoomState, rawEmail: string) => {
    const cleanEmail = normalizeEmail(rawEmail);
    if (!isValidEmailAddress(cleanEmail)) {
      onToast('أدخل بريداً إلكترونياً صحيحاً.');
      return;
    }
    setEmailBusy(true);
    setEmailResult(null);
    try {
      const found = await lookupByEmail(cleanEmail).catch(() => null);
      if (found) {
        if (found.uid === userUid) {
          setEmailResult({ status: 'self', email: cleanEmail });
          onToast('هذا بريدك الإلكتروني الخاص.');
          return;
        }
        if (room.playerUids.includes(found.uid)) {
          setEmailResult({ status: 'already_in_room', email: cleanEmail, displayName: found.displayName });
          onToast(`${found.displayName} موجود بالفعل في الغرفة.`);
          return;
        }
        if (onInviteFriend) {
          await onInviteFriend(
            {
              contactUid: found.uid,
              username: found.username,
              displayName: found.displayName,
              language: found.language,
              personalRoomId: found.personalRoomId,
              photoURL: found.photoURL,
            },
            room
          );
          setInvitedUids((prev) => ({ ...prev, [found.uid]: true }));
          setEmailResult({
            status: 'invited_in_app',
            email: cleanEmail,
            displayName: found.displayName,
            username: found.username,
          });
          setEmailDraft('');
          gameSfx.match();
          onToast(`تم إرسال دعوة داخل التطبيق إلى ${found.displayName} ✓`);
          return;
        }
      }
      setEmailResult({ status: 'not_registered', email: cleanEmail });
    } finally {
      setEmailBusy(false);
    }
  };

  const handleCreate = async () => {
    if (!isSignedIn) {
      onSignIn?.();
      return;
    }
    const pendingEmail = emailDraft.trim();
    if (pendingEmail && !isValidEmailAddress(pendingEmail)) {
      onToast('أدخل بريداً إلكترونياً صحيحاً.');
      return;
    }
    setBusy('create');
    gameSfx.tap();
    try {
      const room = await createGameRoom({
        gameType: selectedGame,
        maxPlayers: selectedGame === 'ludo' ? maxPlayers : 2,
        hostUid: userUid,
        hostName: userName,
      });
      onRoomEntered(room);
      if (pendingEmail) {
        onToast(`تم إنشاء الغرفة ${room.roomId} — جارٍ إرسال الدعوة…`);
        void runEmailInviteForRoom(room, pendingEmail);
      } else {
        onToast(`تم إنشاء الغرفة ${room.roomId} — ادعُ أصدقاءك!`);
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'تعذّر إنشاء الغرفة حالياً.');
    } finally {
      setBusy(null);
    }
  };

  const handleJoin = async () => {
    if (!isSignedIn) {
      onSignIn?.();
      return;
    }
    const clean = normalizeGameRoomCode(joinCode);
    if (clean.length < 4) {
      onToast('أدخل كود غرفة مكوناً من 4 إلى 6 أحرف أو أرقام.');
      return;
    }
    setBusy('join');
    gameSfx.tap();
    try {
      const room = await joinGameRoom({ roomId: clean, userUid, userName });
      onRoomEntered(room);
      onToast(`تم الانضمام إلى غرفة ${getGameLabelAr(room.gameType)}!`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'تعذّر الانضمام إلى الغرفة.');
    } finally {
      setBusy(null);
    }
  };

  const handleStart = async () => {
    if (!activeRoom) return;
    setBusy('start');
    try {
      await startGameRoom(activeRoom);
      gameSfx.match();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'تعذّر بدء المباراة.');
    } finally {
      setBusy(null);
    }
  };

  const handleLeave = async () => {
    if (!activeRoom) return;
    setBusy('leave');
    try {
      await leaveGameRoom(activeRoom, userUid);
      onRoomLeft();
    } finally {
      setBusy(null);
    }
  };

  const handleCopyCode = async () => {
    if (!activeRoom) return;
    const ok = await copyTextToClipboard(activeRoom.roomId);
    if (ok) {
      setCopiedCode(true);
      onToast('تم نسخ كود الغرفة');
      window.setTimeout(() => setCopiedCode(false), 1800);
    }
  };

  const handleShareLink = async () => {
    if (!activeRoom) return;
    const url = getGameInviteUrl(activeRoom.roomId);
    const text = `تعال العب ${getGameLabelAr(activeRoom.gameType)} معي على HUMMi!\nكود الغرفة: ${activeRoom.roomId}\n${url}`;
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({ title: `دعوة ${getGameLabelAr(activeRoom.gameType)}`, text, url });
        return;
      } catch {
        // fallback to clipboard
      }
    }
    const ok = await copyTextToClipboard(text);
    if (ok) onToast('تم نسخ رابط الدعوة لمشاركته مع الأصدقاء');
  };

  const handleSendInvite = async (c: SavedContactRecord) => {
    if (!activeRoom || !onInviteFriend) return;
    setInvitingUid(c.contactUid);
    try {
      await onInviteFriend(c, activeRoom);
      setInvitedUids((prev) => ({ ...prev, [c.contactUid]: true }));
      gameSfx.match();
      onToast(`تم إرسال الدعوة إلى ${c.displayName} ✓`);
    } catch {
      onToast('تعذّر إرسال الدعوة.');
    } finally {
      setInvitingUid(null);
    }
  };

  const isHost = Boolean(activeRoom && activeRoom.hostUid === userUid);
  const getRoomEmailHref = (toEmail: string, room: GameRoomState) => {
    const url = getGameInviteUrl(room.roomId);
    const label = getGameLabelAr(room.gameType);
    const subject = `انضم إليّ في ${label} على HUMMi (الكود: ${room.roomId})`;
    const body = `مرحباً!\nدعاك ${userName} للعب ${label} على تطبيق HUMMi.\n\nكود الغرفة: ${room.roomId}\nرابط الانضمام:\n${url}\n\nبانتظارك في الغرفة!`;
    return buildMailtoHref(toEmail, subject, body);
  };
  const handleCopyInviteForRoom = async (room: GameRoomState) => {
    const url = getGameInviteUrl(room.roomId);
    const text = `تعال العب ${getGameLabelAr(room.gameType)} معي على HUMMi!\nكود الغرفة: ${room.roomId}\n${url}`;
    const ok = await copyTextToClipboard(text);
    if (ok) onToast('تم نسخ رابط الدعوة لإرساله بالبريد');
  };

  return (
    <div
      className="fixed inset-0 z-[90] bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        dir="rtl"
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-[#111B21] border border-white/10 shadow-2xl overflow-hidden max-h-[88vh] flex flex-col"
      >
        <div className="flex items-center justify-between px-5 py-4 bg-[#182329] border-b border-white/5 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-[#25D366]/15 text-[#25D366] flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-ink truncate">
                {activeRoom ? `غرفة ${getGameLabelAr(activeRoom.gameType)}` : 'العب أونلاين مع الأصدقاء'}
              </h3>
              <p className="text-[11px] text-ink-muted truncate">
                {activeRoom ? 'شارك الكود أو أرسل دعوة فورية' : 'استضف غرفة خاصة أو انضم بكود'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full hover:bg-white/10 text-ink-muted flex items-center justify-center cursor-pointer"
            aria-label="إغلاق"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto scrollbar-quiet p-5 space-y-5">
          {!isSignedIn ? (
            <div className="text-center py-6 space-y-3">
              <p className="text-sm font-bold text-ink">سجّل الدخول للعب أونلاين مع الأصدقاء</p>
              <p className="text-xs text-ink-muted leading-relaxed">
                استضف غرفاً خاصة لألعاب لودو وإكس أو وأربعة على التوالي مع مزامنة فورية للأدوار بين الأجهزة.
              </p>
              <button
                type="button"
                onClick={onSignIn}
                className="px-6 py-2.5 rounded-full bg-[#25D366] hover:bg-[#00A884] text-[#0B141A] text-xs font-bold cursor-pointer"
              >
                تسجيل الدخول بجوجل
              </button>
            </div>
          ) : activeRoom ? (
            /* Waiting Room View */
            <div className="space-y-4">
              {/* Room Code Card */}
              <div className="rounded-2xl bg-[#182329] border border-[#25D366]/30 p-4 text-center space-y-2.5">
                <p className="text-[11px] text-ink-muted font-semibold">كود الغرفة</p>
                <p
                  dir="ltr"
                  data-no-translate="true"
                  className="text-3xl font-black font-mono tracking-[0.22em] text-[#25D366]"
                >
                  {activeRoom.roomId}
                </p>
                <div className="flex items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => void handleCopyCode()}
                    className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold text-ink inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedCode ? <Check className="w-3.5 h-3.5 text-[#25D366]" /> : <Copy className="w-3.5 h-3.5 text-[#25D366]" />}
                    <span>{copiedCode ? 'تم النسخ' : 'نسخ الكود'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleShareLink()}
                    className="px-3.5 py-2 rounded-xl bg-[#25D366]/15 hover:bg-[#25D366]/25 text-xs font-bold text-[#25D366] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>مشاركة الرابط</span>
                  </button>
                </div>
              </div>

              {/* Joined Seats */}
              <div className="space-y-2">
                <p className="text-xs font-bold text-ink-muted">
                  اللاعبون ({activeRoom.playerUids.length}/{activeRoom.maxPlayers})
                </p>
                <div className="space-y-1.5">
                  {activeRoom.playerUids.map((uid) => {
                    const name = activeRoom.playerNames[uid] || 'لاعب';
                    const colorKey = activeRoom.playerColors[uid] || 'red';
                    const badge = COLOR_BADGE[colorKey] || { label: colorKey, bg: '#25D366' };
                    return (
                      <div
                        key={uid}
                        className="px-3.5 py-2.5 rounded-xl bg-[#182329] border border-white/5 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="w-3.5 h-3.5 rounded-full shrink-0 ring-2 ring-white/20"
                            style={{ backgroundColor: badge.bg }}
                          />
                          <span dir="auto" data-no-translate="true" className="text-sm font-bold text-ink truncate">
                            {name}
                            {uid === userUid ? ' (أنت)' : ''}
                          </span>
                          {uid === activeRoom.hostUid && (
                            <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                          )}
                        </div>
                        <span className="text-[11px] font-bold text-ink-muted shrink-0">
                          {badge.label}
                        </span>
                      </div>
                    );
                  })}
                  {Array.from({ length: Math.max(0, activeRoom.maxPlayers - activeRoom.playerUids.length) }).map((_, idx) => (
                    <div
                      key={`empty-${idx}`}
                      className="px-3.5 py-2.5 rounded-xl border border-dashed border-white/10 text-xs text-ink-muted flex items-center gap-2"
                    >
                      <Loader2 className="w-3.5 h-3.5 animate-spin opacity-60" />
                      <span>بانتظار انضمام صديق…</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Invite / Host by Email */}
              <div className="rounded-2xl bg-[#182329] border border-white/10 p-3.5 space-y-2.5">
                <div className="flex items-center gap-2">
                  <Mail className="w-4 h-4 text-[#25D366] shrink-0" />
                  <p className="text-xs font-bold text-ink">استضافة / دعوة بالبريد الإلكتروني</p>
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void runEmailInviteForRoom(activeRoom, emailDraft);
                  }}
                  className="flex items-center gap-2"
                >
                  <input
                    type="email"
                    dir="ltr"
                    value={emailDraft}
                    onChange={(e) => {
                      setEmailDraft(e.target.value);
                      if (emailResult) setEmailResult(null);
                    }}
                    placeholder="friend@example.com"
                    className="flex-1 min-w-0 h-10 px-3 rounded-xl bg-[#0B141A] border border-white/10 text-xs text-ink placeholder:text-ink-muted/60 focus:outline-none focus:ring-2 focus:ring-[#25D366] text-left"
                  />
                  <button
                    type="submit"
                    disabled={emailBusy || !emailDraft.trim()}
                    className="h-10 px-3.5 rounded-xl bg-[#25D366] hover:bg-[#00A884] disabled:opacity-45 text-[#0B141A] text-xs font-black inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    {emailBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                    <span>دعوة</span>
                  </button>
                </form>

                {emailResult?.status === 'invited_in_app' && (
                  <div className="p-2.5 rounded-xl bg-[#0A332C] border border-[#25D366]/35 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="text-emerald-100 font-semibold">
                      <Check className="w-3.5 h-3.5 inline text-[#25D366] ml-1" />
                      تم إرسال دعوة فورية داخل التطبيق إلى{' '}
                      <strong data-no-translate="true">{emailResult.displayName}</strong>
                    </span>
                    <a
                      href={getRoomEmailHref(emailResult.email, activeRoom)}
                      className="text-[#25D366] underline font-bold shrink-0"
                    >
                      إرسال بريد أيضاً
                    </a>
                  </div>
                )}

                {emailResult?.status === 'already_in_room' && (
                  <p className="text-[11px] text-[#25D366] font-semibold">
                    {emailResult.displayName} موجود بالفعل في الغرفة ✓
                  </p>
                )}

                {emailResult?.status === 'self' && (
                  <p className="text-[11px] text-amber-300">هذا بريدك الإلكتروني الخاص.</p>
                )}

                {emailResult?.status === 'not_registered' && (
                  <div className="p-3 rounded-xl bg-[#0B141A] border border-sky-400/30 space-y-2 text-[11px]">
                    <p className="text-ink-muted leading-relaxed">
                      لم يتم العثور على حساب موثّق بهذا البريد بعد. أرسل الدعوة عبر تطبيق البريد لينضم مباشرة:
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={getRoomEmailHref(emailResult.email, activeRoom)}
                        className="px-3 py-1.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-[#0B141A] font-black inline-flex items-center gap-1.5"
                      >
                        <Mail className="w-3.5 h-3.5" />
                        <span>إرسال بالبريد</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => void handleCopyInviteForRoom(activeRoom)}
                        className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-ink font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>نسخ الرابط</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Direct Friend Invite List */}
              {contacts.length > 0 && onInviteFriend && (
                <div className="space-y-2">
                  <p className="text-xs font-bold text-ink-muted">دعوة صديق عبر المحادثة</p>
                  <div className="max-h-44 overflow-y-auto scrollbar-quiet space-y-1.5">
                    {contacts.map((c) => {
                      const av = resolveAvatarUrl(c.photoURL);
                      const inRoom = activeRoom.playerUids.includes(c.contactUid);
                      const sent = invitedUids[c.contactUid];
                      return (
                        <div
                          key={c.contactUid}
                          className="px-3 py-2 rounded-xl bg-[#182329] border border-white/5 flex items-center justify-between gap-2.5"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-9 h-9 rounded-full overflow-hidden bg-[#22323A] flex items-center justify-center shrink-0">
                              {av ? (
                                <img src={av} alt={c.displayName} className="w-full h-full object-cover" />
                              ) : (
                                <span className="text-xs font-bold text-[#25D366]">
                                  {c.displayName.slice(0, 1).toUpperCase()}
                                </span>
                              )}
                            </div>
                            <div className="min-w-0">
                              <p dir="auto" data-no-translate="true" className="text-xs font-bold text-ink truncate">
                                {c.displayName}
                              </p>
                              <p dir="ltr" data-no-translate="true" className="text-[10.5px] text-ink-muted font-mono truncate">
                                @{c.username}
                              </p>
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={inRoom || sent || invitingUid === c.contactUid}
                            onClick={() => void handleSendInvite(c)}
                            className={`px-3 py-1.5 rounded-full text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0 transition-colors ${
                              inRoom
                                ? 'bg-white/5 text-ink-muted cursor-default'
                                : sent
                                ? 'bg-[#0A332C] text-[#25D366] cursor-default'
                                : 'bg-[#25D366] hover:bg-[#00A884] text-[#0B141A]'
                            }`}
                          >
                            {invitingUid === c.contactUid ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : inRoom ? (
                              <span>منضم</span>
                            ) : sent ? (
                              <>
                                <Check className="w-3 h-3" />
                                <span>تم الإرسال</span>
                              </>
                            ) : (
                              <>
                                <Send className="w-3 h-3" />
                                <span>دعوة</span>
                              </>
                            )}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Start / Leave Actions */}
              <div className="flex items-center gap-2.5 pt-1">
                {isHost && activeRoom.status === 'waiting' && (
                  <button
                    type="button"
                    disabled={activeRoom.playerUids.length < 2 || busy === 'start'}
                    onClick={() => void handleStart()}
                    className="flex-1 h-11 rounded-2xl bg-[#25D366] hover:bg-[#00A884] disabled:opacity-45 text-[#0B141A] text-sm font-black inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {busy === 'start' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4 fill-current" />}
                    <span>بدء المباراة</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={busy === 'leave'}
                  onClick={() => void handleLeave()}
                  className="px-4 h-11 rounded-2xl bg-red-950/40 hover:bg-red-950/60 border border-red-500/30 text-red-300 text-xs font-bold cursor-pointer"
                >
                  مغادرة
                </button>
              </div>
            </div>
          ) : (
            /* Create or Join Form */
            <div className="space-y-5">
              <div className="space-y-3">
                <p className="text-xs font-bold text-ink">1. استضافة غرفة جديدة</p>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'ludo', label: 'لودو' },
                      { id: 'connect4', label: 'أربعة على التوالي' },
                      { id: 'xo', label: 'إكس أو' },
                    ] as { id: OnlineGameType; label: string }[]
                  ).map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => {
                        gameSfx.tap();
                        setSelectedGame(g.id);
                      }}
                      className={`py-2.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                        selectedGame === g.id
                          ? 'bg-[#25D366]/15 border-[#25D366] text-[#25D366]'
                          : 'bg-[#182329] border-white/5 text-ink-muted hover:text-ink'
                      }`}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>

                {selectedGame === 'ludo' && (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setMaxPlayers(2)}
                      className={`py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                        maxPlayers === 2
                          ? 'bg-[#25D366]/15 border-[#25D366] text-[#25D366]'
                          : 'bg-[#182329] border-white/5 text-ink-muted'
                      }`}
                    >
                      لاعبان (1 ضد 1)
                    </button>
                    <button
                      type="button"
                      onClick={() => setMaxPlayers(4)}
                      className={`py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                        maxPlayers === 4
                          ? 'bg-[#25D366]/15 border-[#25D366] text-[#25D366]'
                          : 'bg-[#182329] border-white/5 text-ink-muted'
                      }`}
                    >
                      حتى 4 لاعبين
                    </button>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="text-[11px] text-ink-muted flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5 text-[#25D366]" />
                    <span>دعوة بالبريد الإلكتروني مباشرة (اختياري)</span>
                  </label>
                  <input
                    type="email"
                    dir="ltr"
                    value={emailDraft}
                    onChange={(e) => setEmailDraft(e.target.value)}
                    placeholder="friend@example.com"
                    className="w-full h-10 px-3.5 rounded-xl bg-[#182329] border border-white/10 text-xs text-ink placeholder:text-ink-muted/60 focus:outline-none focus:ring-2 focus:ring-[#25D366] text-left"
                  />
                </div>

                <button
                  type="button"
                  disabled={busy === 'create'}
                  onClick={() => void handleCreate()}
                  className="w-full h-11 rounded-2xl bg-[#25D366] hover:bg-[#00A884] disabled:opacity-60 text-[#0B141A] text-sm font-black inline-flex items-center justify-center gap-2 cursor-pointer shadow-lg"
                >
                  {busy === 'create' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Crown className="w-4 h-4" />}
                  <span>
                    {emailDraft.trim()
                      ? `إنشاء غرفة ${getGameLabelAr(selectedGame)} وإرسال الدعوة`
                      : `إنشاء غرفة ${getGameLabelAr(selectedGame)}`}
                  </span>
                </button>
              </div>

              <div className="h-px bg-white/10" />

              <div className="space-y-2.5">
                <p className="text-xs font-bold text-ink">2. الانضمام بكود غرفة صديق</p>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={joinCode}
                    onChange={(e) => setJoinCode(normalizeGameRoomCode(e.target.value))}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') void handleJoin();
                    }}
                    placeholder="مثال: A7K9M2"
                    dir="ltr"
                    maxLength={8}
                    className="flex-1 h-11 px-4 rounded-2xl bg-[#182329] border border-white/10 text-center font-mono font-bold tracking-[0.2em] text-sm text-ink focus:outline-none focus:ring-2 focus:ring-[#25D366]"
                  />
                  <button
                    type="button"
                    disabled={busy === 'join' || joinCode.length < 4}
                    onClick={() => void handleJoin()}
                    className="px-5 h-11 rounded-2xl bg-sky-500 hover:bg-sky-400 disabled:opacity-45 text-[#0B141A] text-xs font-black cursor-pointer inline-flex items-center gap-1.5"
                  >
                    {busy === 'join' && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>انضمام</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
