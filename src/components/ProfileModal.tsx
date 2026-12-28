import { useState } from 'react';
import { Check, Copy, Loader2, LogOut, X } from 'lucide-react';
import {
  DuckMode,
  PRESET_VOICES,
  PresetVoice,
  SUPPORTED_LANGUAGES,
  UserProfile,
} from '../shared/types';
import {
  CloudUserProfile,
  getProfileShareUrl,
  isValidUsernameFormat,
  normalizeUsername,
} from '../lib/userService';

interface ProfileModalProps {
  profile: UserProfile;
  account: CloudUserProfile | null;
  onSaveLocal: (next: UserProfile) => void;
  onSaveCloud: (updates: {
    username: string;
    displayName: string;
    bio: string;
    language: string;
    targetLanguage: string;
    voice: PresetVoice;
    duckMode: DuckMode;
  }) => Promise<CloudUserProfile>;
  onSignInGoogle: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onClose: () => void;
}

export function ProfileModal({
  profile,
  account,
  onSaveLocal,
  onSaveCloud,
  onSignInGoogle,
  onSignOut,
  onClose,
}: ProfileModalProps) {
  const [name, setName] = useState(account?.displayName ?? profile.name);
  const [username, setUsername] = useState(account?.username ?? '');
  const [bio, setBio] = useState(account?.bio ?? '');
  const [language, setLanguage] = useState(account?.language ?? profile.language);
  const [targetLanguage, setTargetLanguage] = useState(account?.targetLanguage ?? profile.targetLanguage);
  const [voice, setVoice] = useState<PresetVoice>(account?.voice ?? profile.voice);
  const [duckMode, setDuckMode] = useState<DuckMode>(account?.duckMode ?? profile.duckMode);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedHandle, setCopiedHandle] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const normalizedHandle = normalizeUsername(username);
  const handleValid = !account || isValidUsernameFormat(normalizedHandle);

  const handleCopyHandle = async () => {
    if (!account) return;
    try {
      await navigator.clipboard.writeText(account.username);
      setCopiedHandle(true);
      setTimeout(() => setCopiedHandle(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleCopyShare = async () => {
    if (!account) return;
    try {
      await navigator.clipboard.writeText(getProfileShareUrl(account.username));
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (account) {
      if (!isValidUsernameFormat(normalizedHandle)) {
        setError('Username must be 3–24 characters using lowercase letters, numbers, or underscores.');
        return;
      }
      setSaving(true);
      try {
        const updated = await onSaveCloud({
          username: normalizedHandle,
          displayName: name.trim() || 'Caller',
          bio: bio.trim(),
          language,
          targetLanguage,
          voice,
          duckMode,
        });
        onSaveLocal({
          name: updated.displayName,
          language: updated.language,
          targetLanguage: updated.targetLanguage,
          voice: updated.voice,
          duckMode: updated.duckMode,
        });
        onClose();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to save profile.');
      } finally {
        setSaving(false);
      }
    } else {
      onSaveLocal({
        name: name.trim() || 'Caller',
        language,
        targetLanguage,
        voice,
        duckMode,
      });
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md max-h-[90vh] flex flex-col rounded-2xl bg-surface text-ink border border-hairline shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-hairline shrink-0">
          <h2 className="text-base font-semibold">
            {account ? 'Your Profile & Settings' : 'Profile & Calling Preferences'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-md text-ink-muted hover:text-ink hover:bg-surface-subtle cursor-pointer"
            aria-label="Close preferences"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto scrollbar-quiet p-6 space-y-4 text-sm">
          {account ? (
            <div className="flex items-center justify-between gap-3 pb-4 border-b border-hairline">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-full overflow-hidden bg-surface-subtle flex items-center justify-center shrink-0">
                  {account.photoURL ? (
                    <img
                      src={account.photoURL}
                      alt={account.displayName}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-sm font-semibold">{account.displayName.slice(0, 1).toUpperCase()}</span>
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-mono font-semibold text-accent truncate">{account.username}</p>
                  <p className="text-xs text-ink-muted font-mono tabular-nums">Room {account.personalRoomId}</p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={handleCopyHandle}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-accent text-white text-xs font-medium cursor-pointer"
                >
                  {copiedHandle ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedHandle ? 'Copied' : 'Copy handle'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopyShare}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-accent-soft text-accent text-xs font-medium cursor-pointer"
                >
                  {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedLink ? 'Copied' : 'Link'}</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="p-3.5 rounded-xl bg-surface-subtle flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-ink">Sign in with Google</p>
                <p className="text-[11px] text-ink-muted">Get a clean shareable handle</p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await onSignInGoogle();
                  onClose();
                }}
                className="px-3.5 py-2 rounded-lg bg-ink hover:bg-ink/90 text-white text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
              >
                Sign in
              </button>
            </div>
          )}

          <label className="block">
            <span className="text-xs font-medium text-ink-muted block mb-1.5">Display name</span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={48}
              className="w-full h-10 px-3 rounded-lg bg-surface-subtle text-ink text-sm focus:outline-none focus:ring-2 focus:ring-accent/30"
            />
          </label>

          {account && (
            <>
              <label className="block">
                <span className="text-xs font-medium text-ink-muted block mb-1.5">
                  Personal handle (friends paste this to call you)
                </span>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 24))}
                  maxLength={24}
                  className={`w-full h-10 px-3 rounded-lg bg-surface-subtle font-mono text-sm text-ink focus:outline-none focus:ring-2 ${
                    handleValid ? 'focus:ring-accent/30' : 'ring-2 ring-red-400'
                  }`}
                />
                <span className="block mt-1 text-[11px] text-ink-muted">
                  3–24 lowercase letters or numbers (underscores optional).
                </span>
              </label>

              <label className="block">
                <span className="text-xs font-medium text-ink-muted block mb-1.5">Short bio (optional)</span>
                <input
                  type="text"
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  maxLength={160}
                  dir="auto"
                  placeholder="e.g. Arabic & English calls"
                  className="w-full h-10 px-3 rounded-lg bg-surface-subtle text-ink text-sm focus:outline-none focus:ring-2 focus:ring-accent/30"
                />
              </label>
            </>
          )}

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-medium text-ink-muted block mb-1.5">Language I speak</span>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full h-10 px-2.5 rounded-lg bg-surface-subtle text-ink text-xs focus:outline-none focus:ring-2 focus:ring-accent/30"
              >
                {SUPPORTED_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label} ({l.nativeLabel})
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-medium text-ink-muted block mb-1.5">Default target</span>
              <select
                value={targetLanguage}
                onChange={(e) => setTargetLanguage(e.target.value)}
                className="w-full h-10 px-2.5 rounded-lg bg-surface-subtle text-ink text-xs focus:outline-none focus:ring-2 focus:ring-accent/30"
              >
                {SUPPORTED_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label} ({l.nativeLabel})
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="block">
            <span className="text-xs font-medium text-ink-muted block mb-1.5">Interpreter voice</span>
            <select
              value={voice}
              onChange={(e) => setVoice(e.target.value as PresetVoice)}
              className="w-full h-10 px-2.5 rounded-lg bg-surface-subtle text-ink text-xs focus:outline-none focus:ring-2 focus:ring-accent/30"
            >
              {PRESET_VOICES.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label} — {v.detail}
                </option>
              ))}
            </select>
          </label>

          <div>
            <span className="text-xs font-medium text-ink-muted block mb-1.5">Original peer audio mixing</span>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-surface-subtle">
              {(
                [
                  { id: 'duck', label: 'Duck 14%' },
                  { id: 'mute_original', label: 'Mute' },
                  { id: 'mix', label: 'Full Mix' },
                ] as { id: DuckMode; label: string }[]
              ).map((opt) => (
                <button
                  type="button"
                  key={opt.id}
                  onClick={() => setDuckMode(opt.id)}
                  className={`py-2 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    duckMode === opt.id ? 'bg-surface text-ink shadow-xs' : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {error && <p className="text-xs text-red-600">{error}</p>}
        </div>

        <div className="flex items-center justify-between gap-2 px-6 py-3.5 border-t border-hairline bg-canvas/50 shrink-0">
          {account ? (
            <button
              type="button"
              onClick={async () => {
                await onSignOut();
                onClose();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-red-600 hover:bg-red-50 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign out</span>
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-xs font-medium text-ink-muted hover:text-ink cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || !handleValid}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-accent hover:bg-accent-hover text-white text-xs font-medium transition-colors cursor-pointer disabled:opacity-50"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{account ? 'Save profile' : 'Save'}</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
