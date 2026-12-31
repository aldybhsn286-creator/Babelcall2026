import { useState } from 'react';
import { Copy, Headphones, Link2, Loader2, Mail, Phone, Video, X } from 'lucide-react';
import { CallMode } from '../shared/types';
import {
  buildMailtoHref,
  isValidEmailAddress,
  lookupByEmail,
  normalizeEmail,
  UsernameHandleRecord,
} from '../lib/userService';
import { generateRoomCode, getInviteUrl } from '../utils/storage';
import { copyTextToClipboard } from '../utils/share';

interface NewCallSheetProps {
  initialRoomCode?: string;
  currentUid?: string;
  currentName?: string;
  onStartNewCall: (mode: CallMode) => void;
  onStartSoloBooth: () => void;
  onJoinRoom: (roomCode: string, mode: CallMode) => void;
  onCallUser?: (target: UsernameHandleRecord, mode: CallMode) => void;
  onToast?: (msg: string) => void;
  onClose: () => void;
}

export function NewCallSheet({
  initialRoomCode = '',
  currentUid = '',
  currentName = 'HUMMi User',
  onStartNewCall,
  onStartSoloBooth,
  onJoinRoom,
  onCallUser,
  onToast,
  onClose,
}: NewCallSheetProps) {
  const [roomCode, setRoomCode] = useState(initialRoomCode);
  const [joinMode, setJoinMode] = useState<CallMode>('video');

  const [inviteEmail, setInviteEmail] = useState('');
  const [emailMode, setEmailMode] = useState<'video' | 'audio'>('video');
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [pendingMailInvite, setPendingMailInvite] = useState<{
    email: string;
    roomId: string;
    mode: 'video' | 'audio';
  } | null>(null);

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = roomCode.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
    if (!clean) return;
    onJoinRoom(clean, joinMode);
    onClose();
  };

  const handleInviteByEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = normalizeEmail(inviteEmail);
    setEmailError(null);
    setPendingMailInvite(null);
    if (!isValidEmailAddress(cleanEmail)) {
      setEmailError('يرجى إدخال بريد إلكتروني صحيح.');
      return;
    }
    setEmailBusy(true);
    try {
      const found = await lookupByEmail(cleanEmail).catch(() => null);
      if (found) {
        if (found.uid === currentUid) {
          setEmailError('لا يمكنك دعوة نفسك.');
          return;
        }
        if (onCallUser) {
          onClose();
          onCallUser(found, emailMode);
          return;
        }
      }
      const generatedRoom = generateRoomCode();
      setPendingMailInvite({ email: cleanEmail, roomId: generatedRoom, mode: emailMode });
    } finally {
      setEmailBusy(false);
    }
  };

  const getCallMailtoHref = (email: string, roomId: string, mode: 'video' | 'audio') => {
    const url = getInviteUrl(roomId, mode);
    const kind = mode === 'video' ? 'فيديو' : 'صوتية';
    const subject = `دعوة لمكالمة ${kind} على HUMMi (كود: ${roomId})`;
    const body = `مرحباً!\nدعاك ${currentName} لمكالمة ${kind} مباشرة على HUMMi.\n\nكود الغرفة: ${roomId}\nرابط الانضمام:\n${url}`;
    return buildMailtoHref(email, subject, body);
  };

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-call-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-surface text-ink border-t sm:border border-hairline shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1.5 rounded-full bg-hairline mx-auto mt-3 sm:hidden shrink-0" />

        <div className="flex items-center justify-between px-5 py-4 border-b border-hairline shrink-0">
          <h2 id="new-call-title" className="text-base font-bold">
            بدء مكالمة أو غرفة جديدة
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full flex items-center justify-center text-ink-muted hover:text-ink hover:bg-surface-subtle cursor-pointer"
            aria-label="إغلاق"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs overflow-y-auto scrollbar-quiet">
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => {
                onClose();
                onStartNewCall('video');
              }}
              className="p-4 rounded-2xl bg-accent-hover hover:bg-accent text-[#0B141A] text-right transition-colors cursor-pointer flex flex-col gap-3"
            >
              <Video className="w-6 h-6" />
              <div>
                <p className="text-sm font-bold">مكالمة فيديو</p>
                <p className="text-[11px] opacity-80 mt-0.5">كاميرا + ترجمة فورية</p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onStartNewCall('audio');
              }}
              className="p-4 rounded-2xl bg-surface-subtle hover:bg-hairline border border-hairline text-ink text-right transition-colors cursor-pointer flex flex-col gap-3"
            >
              <Phone className="w-6 h-6 text-accent-hover" />
              <div>
                <p className="text-sm font-bold">مكالمة صوتية</p>
                <p className="text-[11px] text-ink-muted mt-0.5">صوت نقي + خفض تلقائي</p>
              </div>
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              onClose();
              onStartSoloBooth();
            }}
            className="w-full p-3.5 rounded-2xl bg-surface-subtle hover:bg-hairline border border-hairline flex items-center gap-3 text-right transition-colors cursor-pointer"
          >
            <div className="w-10 h-10 rounded-full bg-accent-soft text-accent-hover flex items-center justify-center shrink-0">
              <Headphones className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-ink">كابينة المترجم الفوري (فردي)</p>
              <p className="text-[11px] text-ink-muted">جرّب الترجمة الصوتية الفورية وحدك</p>
            </div>
          </button>

          {/* Host / Invite by Email */}
          <form
            onSubmit={(e) => void handleInviteByEmail(e)}
            className="pt-3 border-t border-hairline space-y-2.5"
          >
            <label className="flex items-center gap-1.5 text-xs font-semibold text-ink">
              <Mail className="w-3.5 h-3.5 text-accent-hover" />
              <span>استضافة / دعوة عبر البريد الإلكتروني</span>
            </label>
            <div className="flex items-center gap-2">
              <input
                type="email"
                dir="ltr"
                value={inviteEmail}
                onChange={(e) => {
                  setInviteEmail(e.target.value);
                  setEmailError(null);
                  setPendingMailInvite(null);
                }}
                placeholder="friend@example.com"
                className="flex-1 min-w-0 h-11 px-3 rounded-xl bg-surface-subtle border border-hairline text-xs text-ink placeholder:text-ink-muted/60 focus:outline-none focus:ring-2 focus:ring-accent/40 text-left"
              />
              <div className="flex items-center gap-1 p-1 rounded-xl bg-surface-subtle border border-hairline shrink-0">
                <button
                  type="button"
                  onClick={() => setEmailMode('video')}
                  className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
                    emailMode === 'video' ? 'bg-accent-soft text-accent-hover' : 'text-ink-muted'
                  }`}
                >
                  فيديو
                </button>
                <button
                  type="button"
                  onClick={() => setEmailMode('audio')}
                  className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
                    emailMode === 'audio' ? 'bg-accent-soft text-accent-hover' : 'text-ink-muted'
                  }`}
                >
                  صوت
                </button>
              </div>
            </div>
            <button
              type="submit"
              disabled={emailBusy || !inviteEmail.trim()}
              className="w-full h-10 rounded-xl bg-surface-subtle hover:bg-hairline border border-accent/40 text-accent-hover text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-45 cursor-pointer"
            >
              {emailBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Mail className="w-3.5 h-3.5" />}
              <span>اتصال / دعوة البريد</span>
            </button>

            {emailError && <p className="text-[11px] text-red-400">{emailError}</p>}

            {pendingMailInvite && (
              <div className="p-3 rounded-xl bg-surface-subtle border border-sky-400/35 space-y-2 text-[11px]">
                <p className="text-ink-muted leading-relaxed">
                  لا يوجد حساب HUMMi مفعّل لهذا البريد بعد. تم إنشاء غرفة بكود{' '}
                  <strong dir="ltr" className="font-mono text-ink">
                    {pendingMailInvite.roomId}
                  </strong>
                  :
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={getCallMailtoHref(
                      pendingMailInvite.email,
                      pendingMailInvite.roomId,
                      pendingMailInvite.mode
                    )}
                    className="px-3 py-1.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-[#0B141A] font-bold inline-flex items-center gap-1"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>إرسال دعوة بالبريد</span>
                  </a>
                  <button
                    type="button"
                    onClick={async () => {
                      const url = getInviteUrl(pendingMailInvite.roomId, pendingMailInvite.mode);
                      const ok = await copyTextToClipboard(url);
                      if (ok) onToast?.('تم نسخ رابط الغرفة');
                    }}
                    className="px-3 py-1.5 rounded-xl bg-surface border border-hairline text-ink font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>نسخ الرابط</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onJoinRoom(pendingMailInvite.roomId, pendingMailInvite.mode);
                      onClose();
                    }}
                    className="px-3 py-1.5 rounded-xl bg-accent-hover text-[#0B141A] font-bold cursor-pointer"
                  >
                    دخول الغرفة الآن
                  </button>
                </div>
              </div>
            )}
          </form>

          <form
            onSubmit={handleJoin}
            className="pt-3 border-t border-hairline space-y-2.5"
          >
            <label className="block text-xs font-semibold text-ink">
              انضمام لغرفة بكود الدعوة
            </label>
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Link2 className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  dir="ltr"
                  value={roomCode}
                  onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                  placeholder="K7M-9P2"
                  maxLength={16}
                  className="w-full h-11 pl-9 pr-3 rounded-xl bg-surface-subtle border border-hairline font-mono text-sm tracking-wider text-ink placeholder:text-ink-muted/60 focus:outline-none focus:ring-2 focus:ring-accent/40 text-left"
                />
              </div>

              <div className="flex items-center gap-1 p-1 rounded-xl bg-surface-subtle border border-hairline shrink-0">
                <button
                  type="button"
                  onClick={() => setJoinMode('video')}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
                    joinMode === 'video' ? 'bg-accent-soft text-accent-hover' : 'text-ink-muted'
                  }`}
                >
                  فيديو
                </button>
                <button
                  type="button"
                  onClick={() => setJoinMode('audio')}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
                    joinMode === 'audio' ? 'bg-accent-soft text-accent-hover' : 'text-ink-muted'
                  }`}
                >
                  صوت
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={!roomCode.trim()}
              className="w-full h-11 rounded-xl bg-accent-hover hover:bg-accent text-[#0B141A] text-xs font-bold disabled:opacity-40 transition-colors cursor-pointer"
            >
              انضمام للمكالمة الآن
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
