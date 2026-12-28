import { useState } from 'react';
import {
  Check,
  Copy,
  Link2,
  Loader2,
  LogOut,
  Pencil,
  Phone,
  Search,
  Trash2,
  UserPlus,
  Video,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  getProfileShareUrl,
  lookupByUsername,
  normalizeUsername,
  SavedContactRecord,
  UsernameHandleRecord,
} from '../lib/userService';
import { CallMode, getLanguage } from '../shared/types';

interface ContactsViewProps {
  onOpenProfile: () => void;
  onCallUser: (target: UsernameHandleRecord, mode: CallMode) => void;
  onToast: (message: string) => void;
}

export function ContactsView({ onOpenProfile, onCallUser, onToast }: ContactsViewProps) {
  const {
    account,
    accountLoading,
    authError,
    contacts,
    signInWithGoogle,
    signOutUser,
    addFriend,
    removeFriend,
  } = useAuth();

  const [searchInput, setSearchInput] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResult, setSearchResult] = useState<UsernameHandleRecord | null>(null);
  const [searchNotFound, setSearchNotFound] = useState<string | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [copiedHandle, setCopiedHandle] = useState(false);
  const [copiedProfile, setCopiedProfile] = useState(false);
  const [savingContact, setSavingContact] = useState(false);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const handle = normalizeUsername(searchInput);
    setSearchError(null);
    setSearchNotFound(null);
    setSearchResult(null);

    if (handle.length < 3) {
      setSearchError('Enter at least 3 letters or numbers to search.');
      return;
    }

    setSearching(true);
    try {
      const found = await lookupByUsername(handle);
      if (!found) {
        setSearchNotFound(`No user found with handle "${handle}".`);
      } else {
        setSearchResult(found);
      }
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Lookup failed.');
    } finally {
      setSearching(false);
    }
  };

  const handleCopyHandle = async () => {
    if (!account) return;
    try {
      await navigator.clipboard.writeText(account.username);
      setCopiedHandle(true);
      onToast(`Handle "${account.username}" copied.`);
      window.setTimeout(() => setCopiedHandle(false), 2000);
    } catch {
      onToast(`Your handle: ${account.username}`);
    }
  };

  const handleCopyMyLink = async () => {
    if (!account) return;
    const url = getProfileShareUrl(account.username);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedProfile(true);
      onToast('Profile call link copied.');
      window.setTimeout(() => setCopiedProfile(false), 2000);
    } catch {
      onToast(`Share your handle: ${account.username}`);
    }
  };

  const handleAddContact = async (target: UsernameHandleRecord) => {
    setSavingContact(true);
    try {
      await addFriend(target);
      onToast(`Saved ${target.username} to your friends.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not save friend.');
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
    <div className="max-w-5xl mx-auto px-5 sm:px-8 py-6 sm:py-10 space-y-8">
      <div className="space-y-1.5">
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-ink">
          Profile &amp; Friends
        </h1>
        <p className="text-sm text-ink-muted max-w-xl">
          Sign in with Google to get a clean, unique handle so friends can paste it to find you and call you directly with live translation.
        </p>
      </div>

      {/* Account / Profile card */}
      <section className="rounded-2xl bg-surface border border-hairline p-5 sm:p-6">
        {accountLoading ? (
          <div className="flex items-center gap-3 py-4 text-sm text-ink-muted">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Loading your profile…</span>
          </div>
        ) : account ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
            <div className="flex items-center gap-4 min-w-0">
              <div className="w-16 h-16 rounded-full overflow-hidden bg-surface-subtle border border-hairline flex items-center justify-center shrink-0">
                {account.photoURL ? (
                  <img
                    src={account.photoURL}
                    alt={account.displayName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-xl font-semibold text-ink">
                    {account.displayName.slice(0, 1).toUpperCase()}
                  </span>
                )}
              </div>

              <div className="min-w-0 space-y-1">
                <h2 className="text-lg font-semibold text-ink truncate">{account.displayName}</h2>
                <p className="text-xs text-ink-muted flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="font-mono font-semibold text-accent">{account.username}</span>
                  <span aria-hidden="true">·</span>
                  <span>{getLanguage(account.language).label} → {getLanguage(account.targetLanguage).label}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">Room {account.personalRoomId}</span>
                </p>
                {account.bio && (
                  <p dir="auto" className="text-xs text-ink-muted pt-0.5 max-w-md">
                    {account.bio}
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                onClick={handleCopyHandle}
                className="inline-flex items-center gap-1.5 h-10 px-4 rounded-lg bg-accent hover:bg-accent-hover text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
              >
                {copiedHandle ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedHandle ? 'Handle copied' : 'Copy handle'}</span>
              </button>

              <button
                onClick={handleCopyMyLink}
                className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-lg bg-surface border border-hairline hover:bg-surface-subtle text-ink text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
              >
                {copiedProfile ? <Check className="w-3.5 h-3.5 text-accent" /> : <Link2 className="w-3.5 h-3.5 text-accent" />}
                <span>{copiedProfile ? 'Link copied' : 'Copy link'}</span>
              </button>

              <button
                onClick={onOpenProfile}
                className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-lg bg-surface-subtle hover:bg-hairline/70 text-ink text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Edit</span>
              </button>

              <button
                onClick={signOutUser}
                className="inline-flex items-center justify-center w-10 h-10 rounded-lg bg-surface border border-hairline text-ink-muted hover:text-red-600 hover:border-red-200 transition-colors cursor-pointer"
                aria-label="Sign out"
                title="Sign out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-ink">Create your caller profile</h2>
              <p className="text-xs text-ink-muted max-w-md leading-relaxed">
                Sign in with your Google account to automatically get a unique handle, share your link, and receive direct ringing calls.
              </p>
              {authError && <p className="text-xs text-red-600 pt-1">{authError}</p>}
            </div>

            <button
              onClick={signInWithGoogle}
              className="inline-flex items-center justify-center gap-2.5 h-11 px-5 rounded-lg bg-ink hover:bg-ink/90 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                />
                <path
                  fill="#34A853"
                  d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 000 10.76l3.98-3.09z"
                />
                <path
                  fill="#EA4335"
                  d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                />
              </svg>
              <span>Continue with Google</span>
            </button>
          </div>
        )}
      </section>

      {/* Search user by handle */}
      <section className="space-y-4">
        <h2 className="text-sm font-semibold text-ink">Find someone by handle</h2>
        <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Paste handle or link (e.g. alex4829)"
              className="w-full h-11 pl-10 pr-4 rounded-lg bg-surface border border-hairline font-mono text-sm text-ink placeholder:text-ink-muted/70 focus:outline-none focus:ring-2 focus:ring-accent/30"
            />
          </div>
          <button
            type="submit"
            disabled={searching}
            className="h-11 px-5 rounded-lg bg-ink hover:bg-ink/90 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            {searching && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>Find user</span>
          </button>
        </form>

        {searchError && <p className="text-xs text-red-600">{searchError}</p>}
        {searchNotFound && <p className="text-xs text-ink-muted">{searchNotFound}</p>}

        {searchResult && (
          <div className="p-4 rounded-xl bg-surface border border-accent/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-12 h-12 rounded-full overflow-hidden bg-surface-subtle flex items-center justify-center shrink-0">
                {searchResult.photoURL ? (
                  <img
                    src={searchResult.photoURL}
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
                  <span className="font-mono text-accent">{searchResult.username}</span>
                  <span className="mx-1.5" aria-hidden="true">·</span>
                  <span>Speaks {getLanguage(searchResult.language).label}</span>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {account && account.uid !== searchResult.uid && !isAlreadyFriend(searchResult.uid) && (
                <button
                  onClick={() => handleAddContact(searchResult)}
                  disabled={savingContact}
                  className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-surface-subtle hover:bg-hairline/80 text-ink text-xs font-medium cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Save friend</span>
                </button>
              )}

              {account?.uid !== searchResult.uid && (
                <>
                  <button
                    onClick={() => onCallUser(searchResult, 'audio')}
                    className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-surface border border-hairline hover:bg-surface-subtle text-ink text-xs font-medium cursor-pointer"
                  >
                    <Phone className="w-3.5 h-3.5 text-accent" />
                    <span>Voice</span>
                  </button>
                  <button
                    onClick={() => onCallUser(searchResult, 'video')}
                    className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-accent hover:bg-accent-hover text-white text-xs font-medium cursor-pointer"
                  >
                    <Video className="w-3.5 h-3.5" />
                    <span>Video call</span>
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
          <h2 className="text-sm font-semibold text-ink">Saved friends</h2>
          {account && contacts.length > 0 && (
            <span className="text-xs font-mono text-ink-muted tabular-nums">{contacts.length}</span>
          )}
        </div>

        {!account ? (
          <p className="text-xs text-ink-muted">
            Sign in with Google to save friends and see them across all your devices.
          </p>
        ) : contacts.length === 0 ? (
          <p className="text-xs text-ink-muted">
            Paste a friend’s handle above to add them here for one-tap calling.
          </p>
        ) : (
          <div className="divide-y divide-hairline rounded-xl bg-surface border border-hairline overflow-hidden">
            {contacts.map((contact) => (
              <div
                key={contact.contactUid}
                className="px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-full overflow-hidden bg-surface-subtle flex items-center justify-center shrink-0">
                    {contact.photoURL ? (
                      <img
                        src={contact.photoURL}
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
                    <p className="text-sm font-medium text-ink truncate">{contact.displayName}</p>
                    <p className="text-xs text-ink-muted truncate">
                      <span className="font-mono">{contact.username}</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span>{getLanguage(contact.language).label}</span>
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() => onCallUser(contactAsHandle(contact), 'audio')}
                    className="w-9 h-9 rounded-lg bg-surface-subtle hover:bg-hairline/80 flex items-center justify-center text-accent cursor-pointer"
                    aria-label={`Voice call ${contact.displayName}`}
                    title="Voice call"
                  >
                    <Phone className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => onCallUser(contactAsHandle(contact), 'video')}
                    className="h-9 px-3.5 rounded-lg bg-accent hover:bg-accent-hover text-white inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer"
                  >
                    <Video className="w-3.5 h-3.5" />
                    <span>Call</span>
                  </button>
                  <button
                    onClick={() => removeFriend(contact.contactUid)}
                    className="w-9 h-9 rounded-lg hover:bg-red-50 flex items-center justify-center text-ink-muted hover:text-red-600 cursor-pointer"
                    aria-label={`Remove ${contact.displayName}`}
                    title="Remove friend"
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
