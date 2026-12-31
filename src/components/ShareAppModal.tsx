import { useState } from 'react';
import {
  Check,
  ChevronDown,
  Copy,
  Globe,
  Link2,
  Loader2,
  Mail,
  MessageSquare,
  Share2,
  UserPlus,
  X,
} from 'lucide-react';
import { getPublicAppUrl, savePublicAppUrl } from '../config/appConfig';
import { copyTextToClipboard, sharePublicLink } from '../utils/share';
import {
  buildMailtoHref,
  CloudUserProfile,
  getProfileShareUrl,
  isValidEmailAddress,
  lookupByEmail,
  normalizeEmail,
  UsernameHandleRecord,
} from '../lib/userService';
import { resolveAvatarUrl } from '../utils/avatarPresets';

interface ShareAppModalProps {
  account: CloudUserProfile | null;
  onSendFriendRequest?: (target: UsernameHandleRecord) => Promise<'pending' | 'accepted'>;
  onOpenChat?: (target: UsernameHandleRecord) => void;
  onClose: () => void;
  onToast: (message: string) => void;
}

export function ShareAppModal({
  account,
  onSendFriendRequest,
  onOpenChat,
  onClose,
  onToast,
}: ShareAppModalProps) {
  const [publicUrl, setPublicUrl] = useState<string>(() => getPublicAppUrl());
  const [urlDraft, setUrlDraft] = useState<string>(() => getPublicAppUrl());
  const [urlError, setUrlError] = useState<string | null>(null);
  const [savedFlag, setSavedFlag] = useState(false);
  const [domainOpen, setDomainOpen] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [inviteEmail, setInviteEmail] = useState('');
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [foundUser, setFoundUser] = useState<UsernameHandleRecord | null>(null);
  const [readyEmailInvite, setReadyEmailInvite] = useState<string | null>(null);
  const [addingFriend, setAddingFriend] = useState(false);
  const [friendReqSent, setFriendReqSent] = useState(false);

  const profileShareUrl = account ? getProfileShareUrl(account.username) : null;
  const inviteTargetUrl = profileShareUrl || publicUrl;

  const markCopied = (key: string, label: string) => {
    setCopiedKey(key);
    onToast(label);
    window.setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 2000);
  };

  const buildAppInviteMessage = () => {
    const inviter = account?.displayName || 'صديقك';
    const handleLine = account?.username ? `\nمعرّفي: @${account.username}` : '';
    return `مرحباً!\nدعاك ${inviter} للانضمام إلى تطبيق HUMMi للمكالمات والدردشة والألعاب الجماعية مع الأصدقاء.${handleLine}\n\nافتح التطبيق من هنا:\n${inviteTargetUrl}`;
  };

  const buildAppMailtoHref = (toEmail: string) =>
    buildMailtoHref(
      toEmail,
      `${account?.displayName || 'صديق'} يدعوك للانضمام إلى HUMMi`,
      buildAppInviteMessage()
    );

  const handleCheckEmailAndInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = normalizeEmail(inviteEmail);
    setEmailError(null);
    setFoundUser(null);
    setReadyEmailInvite(null);
    setFriendReqSent(false);

    if (!isValidEmailAddress(cleanEmail)) {
      setEmailError('يرجى إدخال بريد إلكتروني صحيح.');
      return;
    }

    setEmailBusy(true);
    try {
      const existing = account ? await lookupByEmail(cleanEmail).catch(() => null) : null;
      if (existing) {
        if (account && existing.uid === account.uid) {
          setEmailError('هذا هو بريدك الإلكتروني الشخصي.');
          return;
        }
        setFoundUser(existing);
        return;
      }
      setReadyEmailInvite(cleanEmail);
    } finally {
      setEmailBusy(false);
    }
  };

  const handleAddFoundFriend = async () => {
    if (!foundUser || !onSendFriendRequest) return;
    setAddingFriend(true);
    try {
      const outcome = await onSendFriendRequest(foundUser);
      setFriendReqSent(true);
      onToast(
        outcome === 'accepted'
          ? `تمت إضافة ${foundUser.displayName} إلى أصدقائك`
          : `تم إرسال طلب صداقة إلى ${foundUser.displayName}`
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'تعذر إرسال طلب الصداقة.');
    } finally {
      setAddingFriend(false);
    }
  };

  const handleSavePublicUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const res = savePublicAppUrl(urlDraft);
    if (!res.ok) {
      setUrlError(res.error);
      return;
    }
    setUrlError(null);
    setPublicUrl(res.url);
    setUrlDraft(res.url);
    setSavedFlag(true);
    onToast('تم حفظ رابط التطبيق العام.');
    window.setTimeout(() => setSavedFlag(false), 1800);
  };

  const handleNativeShareApp = async () => {
    const outcome = await sharePublicLink({
      title: 'انضم إليّ على HUMMi',
      text: buildAppInviteMessage(),
      url: inviteTargetUrl,
      dialogTitle: 'دعوة صديق إلى HUMMi',
    });
    if (outcome === 'clipboard') {
      markCopied('app', 'تم نسخ رابط الدعوة.');
    } else if (outcome === 'native' || outcome === 'web') {
      onToast('تم فتح نافذة المشاركة.');
    } else if (outcome === 'failed') {
      onToast('تعذرت المشاركة — انسخ الرابط بالأسفل.');
    }
  };

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-[75] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-app-title"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-[#111B21] border border-white/10 shadow-2xl overflow-hidden text-ink max-h-[90vh] flex flex-col"
      >
        <div className="flex items-center justify-between px-5 py-4 bg-[#182329] border-b border-white/5 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-[#25D366]/15 text-[#25D366] flex items-center justify-center shrink-0">
              <UserPlus className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h2 id="share-app-title" className="text-sm font-bold truncate">
                دعوة صديق إلى HUMMi
              </h2>
              <p className="text-[11px] text-ink-muted truncate">
                أرسل دعوة بالبريد الإلكتروني أو رابط مباشر للتطبيق
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full flex items-center justify-center text-ink-muted hover:text-ink hover:bg-white/10 cursor-pointer shrink-0"
            aria-label="إغلاق"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 text-xs overflow-y-auto scrollbar-quiet">
          {/* Primary: Invite Friend to App by Email */}
          <form
            onSubmit={(e) => void handleCheckEmailAndInvite(e)}
            className="p-4 rounded-2xl bg-[#182329] border border-[#25D366]/35 space-y-3"
          >
            <div className="flex items-center gap-2">
              <Mail className="w-4 h-4 text-[#25D366] shrink-0" />
              <p className="text-sm font-bold text-ink">دعوة صديق عبر البريد الإلكتروني</p>
            </div>
            <p className="text-[11px] text-ink-muted leading-relaxed">
              أدخل بريد صديقك الإلكتروني. إذا كان لديه حساب بالفعل فسيظهر لإضافته فوراً، وإلا سنجهز لك دعوة بريدية جاهزة للإرسال.
            </p>
            <div className="flex items-center gap-2">
              <input
                type="email"
                dir="ltr"
                value={inviteEmail}
                onChange={(e) => {
                  setInviteEmail(e.target.value);
                  setEmailError(null);
                  setFoundUser(null);
                  setReadyEmailInvite(null);
                  setFriendReqSent(false);
                }}
                placeholder="friend@example.com"
                className="flex-1 min-w-0 h-11 px-3.5 rounded-xl bg-[#0B141A] border border-white/10 text-xs text-ink placeholder:text-ink-muted/60 focus:outline-none focus:ring-2 focus:ring-[#25D366] text-left"
              />
              <button
                type="submit"
                disabled={emailBusy || !inviteEmail.trim()}
                className="h-11 px-4 rounded-xl bg-[#25D366] hover:bg-[#00A884] disabled:opacity-45 text-[#0B141A] text-xs font-black inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                {emailBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mail className="w-4 h-4" />}
                <span>دعوة</span>
              </button>
            </div>

            {emailError && <p className="text-[11px] text-red-400">{emailError}</p>}

            {foundUser && (
              <div className="p-3 rounded-xl bg-[#0A332C] border border-[#25D366]/40 space-y-2.5">
                <p className="text-[11px] text-emerald-200 font-semibold">
                  هذا الصديق موجود بالفعل على HUMMi!
                </p>
                <div className="flex items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-10 h-10 rounded-full overflow-hidden bg-[#22323A] flex items-center justify-center shrink-0">
                      {resolveAvatarUrl(foundUser.photoURL) ? (
                        <img
                          src={resolveAvatarUrl(foundUser.photoURL)}
                          alt={foundUser.displayName}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-sm font-bold text-[#25D366]">
                          {foundUser.displayName.slice(0, 1).toUpperCase()}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <p dir="auto" data-no-translate="true" className="text-xs font-bold text-white truncate">
                        {foundUser.displayName}
                      </p>
                      <p dir="ltr" data-no-translate="true" className="text-[10.5px] text-emerald-200/80 font-mono truncate">
                        @{foundUser.username}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {onSendFriendRequest && (
                      <button
                        type="button"
                        disabled={addingFriend || friendReqSent}
                        onClick={() => void handleAddFoundFriend()}
                        className="px-3 py-1.5 rounded-full bg-[#25D366] hover:bg-[#00A884] disabled:opacity-70 text-[#0B141A] text-[11px] font-black inline-flex items-center gap-1 cursor-pointer"
                      >
                        {addingFriend ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : friendReqSent ? (
                          <Check className="w-3 h-3" />
                        ) : (
                          <UserPlus className="w-3 h-3" />
                        )}
                        <span>{friendReqSent ? 'تم الإرسال' : 'إضافة'}</span>
                      </button>
                    )}
                    {onOpenChat && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenChat(foundUser);
                        }}
                        className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
                        title="فتح الدردشة"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {readyEmailInvite && (
              <div className="p-3 rounded-xl bg-[#0B141A] border border-sky-400/35 space-y-2.5">
                <p className="text-[11px] text-ink-muted leading-relaxed">
                  جاهز لدعوة{' '}
                  <strong dir="ltr" className="text-ink font-mono">
                    {readyEmailInvite}
                  </strong>
                  ! اضغط أدناه لفتح تطبيق البريد مع رابط HUMMi جاهزاً:
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={buildAppMailtoHref(readyEmailInvite)}
                    onClick={() => onToast('جارٍ فتح تطبيق البريد مع الدعوة')}
                    className="px-4 py-2 rounded-xl bg-[#25D366] hover:bg-[#00A884] text-[#0B141A] text-xs font-black inline-flex items-center gap-1.5"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>إرسال دعوة بالبريد</span>
                  </a>
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await copyTextToClipboard(buildAppInviteMessage());
                      if (ok) markCopied('emailMsg', 'تم نسخ رسالة ورابط الدعوة.');
                    }}
                    className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-ink text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedKey === 'emailMsg' ? (
                      <Check className="w-3.5 h-3.5 text-[#25D366]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedKey === 'emailMsg' ? 'تم النسخ' : 'نسخ الدعوة'}</span>
                  </button>
                </div>
              </div>
            )}
          </form>

          {/* Share App Link Directly */}
          <div className="p-4 rounded-2xl bg-[#182329] border border-white/5 space-y-3">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#25D366]/15 text-[#25D366] flex items-center justify-center shrink-0">
                <Globe className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-ink">رابط دعوة التطبيق</p>
                <p dir="ltr" className="text-ink-muted font-mono text-[10.5px] truncate mt-0.5 text-left">
                  {inviteTargetUrl}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => void handleNativeShareApp()}
                className="h-10 rounded-xl bg-[#25D366] hover:bg-[#00A884] text-[#0B141A] font-black inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>مشاركة الدعوة</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  const ok = await copyTextToClipboard(inviteTargetUrl);
                  if (ok) markCopied('app', 'تم نسخ رابط التطبيق.');
                }}
                className="h-10 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-ink font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {copiedKey === 'app' ? (
                  <Check className="w-3.5 h-3.5 text-[#25D366]" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedKey === 'app' ? 'تم النسخ' : 'نسخ الرابط'}</span>
              </button>
            </div>

            {account && (
              <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-white/5">
                <div className="min-w-0">
                  <p className="text-[10.5px] text-ink-muted">معرّفك الشخصي</p>
                  <p dir="ltr" className="font-mono text-xs font-bold text-[#25D366] truncate">
                    @{account.username}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await copyTextToClipboard(account.username);
                    if (ok) markCopied('handle', `تم نسخ المعرّف "${account.username}".`);
                  }}
                  className="h-8 px-3 rounded-lg bg-white/5 hover:bg-white/10 text-ink font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                >
                  {copiedKey === 'handle' ? (
                    <Check className="w-3.5 h-3.5 text-[#25D366]" />
                  ) : (
                    <Link2 className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedKey === 'handle' ? 'تم النسخ' : 'نسخ المعرّف'}</span>
                </button>
              </div>
            )}
          </div>

          {/* Collapsible Custom Domain Setting */}
          <div className="rounded-2xl border border-white/5 overflow-hidden">
            <button
              type="button"
              onClick={() => setDomainOpen((v) => !v)}
              className="w-full px-4 py-3 flex items-center justify-between text-[11px] font-semibold text-ink-muted hover:text-ink hover:bg-white/5 cursor-pointer"
            >
              <span>تخصيص دومين الرابط (متقدم)</span>
              <ChevronDown className={`w-4 h-4 transition-transform ${domainOpen ? 'rotate-180' : ''}`} />
            </button>
            {domainOpen && (
              <form onSubmit={handleSavePublicUrl} className="px-4 pb-4 pt-1 space-y-2">
                <div className="flex items-center gap-2">
                  <input
                    type="url"
                    dir="ltr"
                    value={urlDraft}
                    onChange={(e) => {
                      setUrlDraft(e.target.value);
                      setUrlError(null);
                    }}
                    placeholder={publicUrl}
                    className="flex-1 h-9 px-3 rounded-lg bg-[#0B141A] border border-white/10 font-mono text-[11px] text-ink focus:outline-none focus:ring-1 focus:ring-[#25D366] text-left"
                  />
                  <button
                    type="submit"
                    className="h-9 px-3 rounded-lg bg-[#25D366] hover:bg-[#00A884] text-[#0B141A] text-xs font-bold cursor-pointer shrink-0"
                  >
                    {savedFlag ? 'تم الحفظ' : 'حفظ'}
                  </button>
                </div>
                {urlError && <p className="text-[11px] text-red-400">{urlError}</p>}
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
