import { useMemo, useState } from 'react';
import {
  Clock,
  Loader2,
  Mail,
  MessageSquare,
  Phone,
  Search,
  Trash2,
  UserPlus,
  Video,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  buildMailtoHref,
  isValidEmailAddress,
  lookupByEmail,
  lookupByUsername,
  normalizeEmail,
  normalizeUsername,
  SavedContactRecord,
  UsernameHandleRecord,
} from '../lib/userService';
import { getPublicAppUrl } from '../config/appConfig';
import { CallMode, getLanguage } from '../shared/types';
import { resolveAvatarUrl } from '../utils/avatarPresets';

interface ContactsViewProps {
  onOpenProfile?: () => void;
  onCallUser: (target: UsernameHandleRecord, mode: CallMode) => void;
  onOpenChat?: (target: UsernameHandleRecord) => void;
  onOpenPeerProfile?: (target: UsernameHandleRecord) => void;
  onToast: (message: string) => void;
}

export function ContactsView({
  onOpenProfile,
  onCallUser,
  onOpenChat,
  onOpenPeerProfile,
  onToast,
}: ContactsViewProps) {
  void onOpenProfile;
  const {
    account,
    contacts,
    outgoingFriendRequests,
    signInWithGoogle,
    sendFriendRequest,
    removeFriend,
  } = useAuth();

  const [searchInput, setSearchInput] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResult, setSearchResult] = useState<UsernameHandleRecord | null>(null);
  const [searchNotFound, setSearchNotFound] = useState<string | null>(null);
  const [notFoundEmail, setNotFoundEmail] = useState<string | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [savingContact, setSavingContact] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteEmailError, setInviteEmailError] = useState<string | null>(null);

  const normalizedQuery = searchInput.trim().toLowerCase().replace(/^@+/, '');

  // Live prefix / first-letter / substring filtering of saved friends
  const filteredContacts = useMemo(() => {
    if (!normalizedQuery) return contacts;
    return contacts
      .filter((c) => {
        const name = (c.displayName || '').toLowerCase();
        const user = (c.username || '').toLowerCase();
        return (
          name.startsWith(normalizedQuery) ||
          user.startsWith(normalizedQuery) ||
          name.includes(normalizedQuery) ||
          user.includes(normalizedQuery)
        );
      })
      .sort((a, b) => {
        const aStarts =
          a.displayName.toLowerCase().startsWith(normalizedQuery) ||
          a.username.toLowerCase().startsWith(normalizedQuery);
        const bStarts =
          b.displayName.toLowerCase().startsWith(normalizedQuery) ||
          b.username.toLowerCase().startsWith(normalizedQuery);
        if (aStarts !== bStarts) return aStarts ? -1 : 1;
        return a.displayName.localeCompare(b.displayName);
      });
  }, [contacts, normalizedQuery]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = searchInput.trim();
    setSearchError(null);
    setSearchNotFound(null);
    setNotFoundEmail(null);
    setSearchResult(null);

    if (raw.includes('@') && raw.includes('.')) {
      const cleanEmail = normalizeEmail(raw);
      if (!isValidEmailAddress(cleanEmail)) {
        setSearchError('يرجى إدخال بريد إلكتروني صحيح.');
        return;
      }
      setSearching(true);
      try {
        const found = await lookupByEmail(cleanEmail).catch(() => null);
        if (!found) {
          setNotFoundEmail(cleanEmail);
          setSearchNotFound(`لا يوجد حساب مفعّل لـ "${cleanEmail}" بعد.`);
        } else {
          setSearchResult(found);
        }
      } finally {
        setSearching(false);
      }
      return;
    }

    const handle = normalizeUsername(searchInput);
    if (handle.length < 3) {
      if (filteredContacts.length === 0) {
        setSearchError('أدخل 3 أحرف على الأقل أو بريداً إلكترونياً.');
      }
      return;
    }

    setSearching(true);
    try {
      const found = await lookupByUsername(handle);
      if (!found) {
        setSearchNotFound(`لم يتم العثور على مستخدم بالمعرّف "${handle}".`);
      } else {
        setSearchResult(found);
      }
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'فشل البحث.');
    } finally {
      setSearching(false);
    }
  };

  const handleAddContact = async (target: UsernameHandleRecord) => {
    setSavingContact(true);
    try {
      const outcome = await sendFriendRequest(target);
      onToast(
        outcome === 'accepted'
          ? `تمت إضافة ${target.displayName} إلى أصدقائك.`
          : `تم إرسال طلب صداقة إلى ${target.displayName}.`
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'تعذر إرسال طلب الصداقة.');
    } finally {
      setSavingContact(false);
    }
  };

  const contactAsHandle = (c: SavedContactRecord): UsernameHandleRecord => ({
    uid: c.contactUid,
    username: c.username,
    displayName: c.displayName,
    language: c.language,
    personalRoomId: c.personalRoomId,
    photoURL: c.photoURL,
  });

  const isAlreadyFriend = (uid: string) => contacts.some((c) => c.contactUid === uid);

  return (
    <div dir="rtl" className="max-w-4xl mx-auto px-4 sm:px-6 py-5 sm:py-8 space-y-6">
      <div className="space-y-1">
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-ink">
          الأصدقاء
        </h1>
        <p className="text-xs sm:text-sm text-ink-muted max-w-xl leading-relaxed">
          ابحث بالاسم أو @username أو البريد الإلكتروني للعثور على الأصدقاء ومراسلتهم أو الاتصال بهم مباشرة.
        </p>
      </div>

      {/* Search user by name, first letter, or handle */}
      <section className="space-y-3">
        <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-ink-muted absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              dir="auto"
              value={searchInput}
              onChange={(e) => {
                setSearchInput(e.target.value);
                if (!e.target.value.trim()) {
                  setSearchResult(null);
                  setSearchNotFound(null);
                  setNotFoundEmail(null);
                  setSearchError(null);
                }
              }}
              placeholder="ابحث بالاسم أو @username أو البريد الإلكتروني…"
              className="w-full h-11 pr-10 pl-4 rounded-full bg-surface-subtle border border-hairline text-sm text-ink placeholder:text-ink-muted/70 focus:outline-none focus:ring-2 focus:ring-accent/40 text-right"
            />
          </div>
          <button
            type="submit"
            disabled={searching}
            className="h-11 px-5 rounded-full bg-accent-hover hover:bg-accent text-[#0B141A] text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            {searching && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>بحث عالمي</span>
          </button>
        </form>

        {/* Direct Invite Friend to HUMMi by Email Card */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!inviteEmail.trim()) return;
            const cleanEmail = normalizeEmail(inviteEmail);
            if (!isValidEmailAddress(cleanEmail)) {
              setInviteEmailError('يرجى إدخال بريد إلكتروني صحيح.');
              return;
            }
            setInviteEmailError(null);
            setSearchInput(cleanEmail);
            setSearchError(null);
            setSearchNotFound(null);
            setNotFoundEmail(null);
            setSearchResult(null);
            setSearching(true);
            void lookupByEmail(cleanEmail)
              .catch(() => null)
              .then((found) => {
                if (found) {
                  setSearchResult(found);
                  setInviteEmail('');
                } else {
                  setNotFoundEmail(cleanEmail);
                  setSearchNotFound(`الدعوة جاهزة للإرسال إلى "${cleanEmail}" للانضمام إلى HUMMi.`);
                }
              })
              .finally(() => setSearching(false));
          }}
          className="p-3.5 rounded-2xl bg-surface border border-accent/25 space-y-2.5"
        >
          <div className="flex items-center gap-2 text-xs font-bold text-ink">
            <Mail className="w-4 h-4 text-accent-hover shrink-0" />
            <span>دعوة صديق إلى التطبيق بالبريد الإلكتروني</span>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="email"
              dir="ltr"
              value={inviteEmail}
              onChange={(e) => {
                setInviteEmail(e.target.value);
                setInviteEmailError(null);
              }}
              placeholder="friend@example.com"
              className="flex-1 min-w-0 h-10 px-3.5 rounded-full bg-surface-subtle border border-hairline text-xs text-ink placeholder:text-ink-muted/60 focus:outline-none focus:ring-2 focus:ring-accent/40 text-left"
            />
            <button
              type="submit"
              disabled={searching || !inviteEmail.trim()}
              className="h-10 px-4 rounded-full bg-accent-hover hover:bg-accent disabled:opacity-45 text-[#0B141A] text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <Mail className="w-3.5 h-3.5" />
              <span>دعوة</span>
            </button>
          </div>
          {inviteEmailError && <p className="text-[11px] text-red-400">{inviteEmailError}</p>}
        </form>

        {searchError && <p className="text-xs text-red-400">{searchError}</p>}
        {searchNotFound && (
          <div className="flex flex-wrap items-center justify-between gap-2.5 p-3 rounded-2xl bg-surface-subtle border border-hairline text-xs">
            <span className="text-ink-muted">{searchNotFound}</span>
            {notFoundEmail && (
              <a
                href={buildMailtoHref(
                  notFoundEmail,
                  'دعوة للانضمام إلى HUMMi',
                  `مرحباً!\nدعاك ${account?.displayName || 'صديقك'} للانضمام إلى HUMMi للدردشة والمكالمات والألعاب الجماعية:\n${getPublicAppUrl()}${account ? `/u/${encodeURIComponent(account.username)}` : ''}`
                )}
                className="px-3.5 py-1.5 rounded-full bg-accent-hover hover:bg-accent text-[#0B141A] font-bold inline-flex items-center gap-1.5 shrink-0"
              >
                <Mail className="w-3.5 h-3.5" />
                <span>إرسال دعوة بالبريد</span>
              </a>
            )}
          </div>
        )}

        {searchResult && (
          <div className="p-3.5 rounded-2xl bg-surface border border-accent/30 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => (onOpenPeerProfile ? onOpenPeerProfile(searchResult) : onOpenChat?.(searchResult))}
              className="flex items-center gap-3 min-w-0 flex-1 text-right cursor-pointer rounded-xl p-1 -m-1 hover:bg-surface-subtle/60 transition-colors"
            >
              <div className="w-12 h-12 rounded-full overflow-hidden bg-surface-subtle flex items-center justify-center shrink-0">
                {resolveAvatarUrl(searchResult.photoURL) ? (
                  <img
                    src={resolveAvatarUrl(searchResult.photoURL)}
                    alt={searchResult.displayName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-base font-semibold text-ink">
                    {searchResult.displayName.slice(0, 1).toUpperCase()}
                  </span>
                )}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ink truncate">{searchResult.displayName}</p>
                <p className="text-xs text-ink-muted truncate">
                  <span dir="ltr" className="font-mono text-accent-hover">@{searchResult.username}</span>
                  <span className="mx-1.5" aria-hidden="true">·</span>
                  <span>يتحدث {getLanguage(searchResult.language).nativeLabel}</span>
                </p>
              </div>
            </button>

            <div className="flex items-center gap-1.5 shrink-0">
              {account &&
                account.uid !== searchResult.uid &&
                !isAlreadyFriend(searchResult.uid) &&
                (outgoingFriendRequests.some(
                  (r) => r.toUid === searchResult.uid && r.status === 'pending'
                ) ? (
                  <span
                    className="w-10 h-10 rounded-full bg-surface-subtle text-ink-muted flex items-center justify-center"
                    title="تم إرسال طلب الصداقة"
                    aria-label="تم إرسال طلب الصداقة"
                  >
                    <Clock className="w-4 h-4 text-accent-hover" />
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleAddContact(searchResult)}
                    disabled={savingContact}
                    className="w-10 h-10 rounded-full bg-surface-subtle hover:bg-hairline/80 text-accent-hover flex items-center justify-center cursor-pointer"
                    aria-label="إضافة صديق"
                    title="إضافة صديق"
                  >
                    {savingContact ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
                  </button>
                ))}

              {account?.uid !== searchResult.uid && (
                <>
                  {onOpenChat && (
                    <button
                      type="button"
                      onClick={() => onOpenChat(searchResult)}
                      className="w-10 h-10 rounded-full bg-surface-subtle hover:bg-hairline text-accent-hover flex items-center justify-center cursor-pointer"
                      aria-label={`مراسلة ${searchResult.displayName}`}
                      title="دردشة نصية"
                    >
                      <MessageSquare className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onCallUser(searchResult, 'audio')}
                    className="w-10 h-10 rounded-full bg-surface-subtle hover:bg-hairline text-accent-hover flex items-center justify-center cursor-pointer"
                    aria-label={`مكالمة صوتية مع ${searchResult.displayName}`}
                    title="مكالمة صوتية"
                  >
                    <Phone className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onCallUser(searchResult, 'video')}
                    className="w-10 h-10 rounded-full bg-accent-hover hover:bg-accent text-[#0B141A] flex items-center justify-center cursor-pointer"
                    aria-label={`مكالمة فيديو مع ${searchResult.displayName}`}
                    title="مكالمة فيديو"
                  >
                    <Video className="w-4 h-4" />
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Saved Friends */}
      <section className="space-y-3 pt-4 border-t border-hairline">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-ink">الأصدقاء المحفوظون</h2>
          {account && filteredContacts.length > 0 && (
            <span className="text-xs font-mono text-ink-muted tabular-nums">{filteredContacts.length}</span>
          )}
        </div>

        {!account ? (
          <div className="rounded-2xl bg-surface border border-hairline p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-ink-muted">
              سجّل الدخول بحساب جوجل لحفظ الأصدقاء والبحث عنهم وإضافتهم.
            </p>
            <button
              onClick={signInWithGoogle}
              className="h-10 px-4 rounded-full bg-accent-hover hover:bg-accent text-[#0B141A] text-xs font-bold shrink-0 cursor-pointer"
            >
              تسجيل الدخول بحساب Google
            </button>
          </div>
        ) : contacts.length === 0 ? (
          <p className="text-xs text-ink-muted">
            ابحث بالمعرّف أو البريد الإلكتروني أعلاه لإضافة الأصدقاء والاتصال بهم بضغطة واحدة.
          </p>
        ) : filteredContacts.length === 0 ? (
          <p className="text-xs text-ink-muted">
            لا يوجد أصدقاء محفوظون يطابقون «{searchInput}». اضغط "بحث عالمي" للبحث بالمعرّف.
          </p>
        ) : (
          <div className="divide-y divide-hairline rounded-2xl bg-surface border border-hairline overflow-hidden">
            {filteredContacts.map((contact) => (
              <div
                key={contact.contactUid}
                className="px-4 py-3.5 flex items-center justify-between gap-3"
              >
                <button
                  type="button"
                  onClick={() => onOpenChat?.(contactAsHandle(contact))}
                  className="flex items-center gap-3 min-w-0 flex-1 text-right cursor-pointer"
                >
                  <div className="w-11 h-11 rounded-full overflow-hidden bg-surface-subtle flex items-center justify-center shrink-0">
                    {resolveAvatarUrl(contact.photoURL) ? (
                      <img
                        src={resolveAvatarUrl(contact.photoURL)}
                        alt={contact.displayName}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="text-sm font-semibold text-ink">
                        {contact.displayName.slice(0, 1).toUpperCase()}
                      </span>
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-ink truncate">{contact.displayName}</p>
                    <p className="text-xs text-ink-muted truncate">
                      <span dir="ltr" className="font-mono text-accent-hover">@{contact.username}</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span>{getLanguage(contact.language).nativeLabel}</span>
                    </p>
                  </div>
                </button>

                <div className="flex items-center gap-1.5 shrink-0">
                  {onOpenChat && (
                    <button
                      onClick={() => onOpenChat(contactAsHandle(contact))}
                      className="w-10 h-10 rounded-full bg-surface-subtle hover:bg-hairline flex items-center justify-center text-accent-hover cursor-pointer"
                      aria-label={`مراسلة ${contact.displayName}`}
                      title="مراسلة"
                    >
                      <MessageSquare className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    onClick={() => onCallUser(contactAsHandle(contact), 'audio')}
                    className="w-10 h-10 rounded-full bg-surface-subtle hover:bg-hairline flex items-center justify-center text-accent-hover cursor-pointer"
                    aria-label={`مكالمة صوتية مع ${contact.displayName}`}
                    title="مكالمة صوتية"
                  >
                    <Phone className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => onCallUser(contactAsHandle(contact), 'video')}
                    className="h-10 px-3.5 rounded-full bg-accent-hover hover:bg-accent text-[#0B141A] inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer"
                  >
                    <Video className="w-3.5 h-3.5" />
                    <span>فيديو</span>
                  </button>
                  <button
                    onClick={() => removeFriend(contact.contactUid)}
                    className="w-10 h-10 rounded-full hover:bg-red-950/60 flex items-center justify-center text-ink-muted hover:text-red-400 cursor-pointer"
                    aria-label={`حذف ${contact.displayName}`}
                    title="حذف"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
