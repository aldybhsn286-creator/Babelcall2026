import { useState } from 'react';
import { Check, Copy, Globe, Link2, Share2, Smartphone, X } from 'lucide-react';
import { getPublicAppUrl, savePublicAppUrl } from '../config/appConfig';
import { copyTextToClipboard, sharePublicLink } from '../utils/share';
import { generateRoomCode, getInviteUrl } from '../utils/storage';
import { CloudUserProfile, getProfileShareUrl } from '../lib/userService';

interface ShareAppModalProps {
  account: CloudUserProfile | null;
  onClose: () => void;
  onToast: (message: string) => void;
}

export function ShareAppModal({ account, onClose, onToast }: ShareAppModalProps) {
  const [publicUrl, setPublicUrl] = useState<string>(() => getPublicAppUrl());
  const [urlDraft, setUrlDraft] = useState<string>(() => getPublicAppUrl());
  const [urlError, setUrlError] = useState<string | null>(null);
  const [savedFlag, setSavedFlag] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [inviteRoomCode] = useState<string>(() => account?.personalRoomId || generateRoomCode());

  const profileShareUrl = account ? getProfileShareUrl(account.username) : null;
  const inviteUrl = getInviteUrl(inviteRoomCode, 'video');

  const markCopied = (key: string, label: string) => {
    setCopiedKey(key);
    onToast(label);
    window.setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 2000);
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
    onToast('Public app URL saved.');
    window.setTimeout(() => setSavedFlag(false), 1800);
  };

  const handleNativeShareApp = async () => {
    const outcome = await sharePublicLink({
      title: 'BabelCall — Live Translated Calls',
      text: account
        ? `Join me on BabelCall for live translated voice and video calls. My handle is ${account.username}.`
        : 'Join me on BabelCall for real-time voice and video calls with live AI translation.',
      url: publicUrl,
      dialogTitle: 'Share BabelCall App',
    });
    if (outcome === 'clipboard') {
      markCopied('app', 'Public app link copied to clipboard.');
    } else if (outcome === 'native' || outcome === 'web') {
      onToast('Share sheet opened.');
    } else if (outcome === 'failed') {
      onToast('Could not share — copy the link below.');
    }
  };

  const handleShareProfile = async () => {
    if (!account || !profileShareUrl) return;
    const outcome = await sharePublicLink({
      title: `Call ${account.displayName} on BabelCall`,
      text: `Add or call me on BabelCall using my handle: ${account.username}`,
      url: profileShareUrl,
      dialogTitle: 'Share My Handle Link',
    });
    if (outcome === 'clipboard') {
      markCopied('profile', 'Handle link copied to clipboard.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-app-title"
    >
      <div className="w-full max-w-md rounded-2xl bg-surface border border-hairline shadow-2xl overflow-hidden text-ink">
        <div className="flex items-center justify-between px-5 h-14 border-b border-hairline">
          <div className="flex items-center gap-2">
            <Share2 className="w-4 h-4 text-accent" />
            <h2 id="share-app-title" className="text-sm font-semibold">
              Share BabelCall
            </h2>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-ink-muted hover:text-ink hover:bg-surface-subtle cursor-pointer"
            aria-label="Close share dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 text-xs">
          {/* Primary Share App action */}
          <div className="p-4 rounded-xl bg-accent-soft border border-accent/20 space-y-3">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-accent text-white flex items-center justify-center shrink-0">
                <Globe className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-ink">Public Hosted App Link</p>
                <p className="text-ink-muted font-mono text-[11px] truncate mt-0.5">{publicUrl}</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => void handleNativeShareApp()}
                className="h-10 rounded-lg bg-accent hover:bg-accent-hover text-white font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Share App</span>
              </button>
              <button
                onClick={async () => {
                  const ok = await copyTextToClipboard(publicUrl);
                  if (ok) markCopied('app', 'Public app link copied.');
                }}
                className="h-10 rounded-lg bg-surface hover:bg-surface-subtle border border-hairline text-ink font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {copiedKey === 'app' ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedKey === 'app' ? 'Copied' : 'Copy Link'}</span>
              </button>
            </div>
          </div>

          {/* Copy Invite / Handle Link */}
          <div className="space-y-2.5">
            <p className="text-xs font-semibold text-ink">Invite &amp; Handle Links</p>

            {account && profileShareUrl ? (
              <div className="flex items-center gap-2 p-2.5 rounded-xl bg-surface-subtle border border-hairline">
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] text-ink-muted">Your handle (no @)</p>
                  <p className="font-mono text-sm font-semibold text-ink truncate">{account.username}</p>
                </div>
                <button
                  onClick={async () => {
                    const ok = await copyTextToClipboard(account.username);
                    if (ok) markCopied('handle', `Handle "${account.username}" copied.`);
                  }}
                  className="h-8 px-2.5 rounded-lg bg-surface border border-hairline text-ink font-medium inline-flex items-center gap-1 hover:bg-canvas cursor-pointer shrink-0"
                >
                  {copiedKey === 'handle' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>Handle</span>
                </button>
                <button
                  onClick={() => void handleShareProfile()}
                  className="h-8 px-2.5 rounded-lg bg-accent hover:bg-accent-hover text-white font-medium inline-flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <Link2 className="w-3.5 h-3.5" />
                  <span>Share</span>
                </button>
              </div>
            ) : (
              <p className="text-[11px] text-ink-muted leading-relaxed">
                Sign in with Google to get a permanent copyable handle link you can share with friends.
              </p>
            )}

            <div className="flex items-center gap-2 p-2.5 rounded-xl bg-surface-subtle border border-hairline">
              <div className="min-w-0 flex-1">
                <p className="text-[11px] text-ink-muted">Room invite link</p>
                <p className="font-mono text-[11px] text-ink truncate">{inviteUrl}</p>
              </div>
              <button
                onClick={async () => {
                  const ok = await copyTextToClipboard(inviteUrl);
                  if (ok) markCopied('invite', `Invite link for ${inviteRoomCode} copied.`);
                }}
                className="h-8 px-3 rounded-lg bg-surface border border-hairline text-ink font-medium inline-flex items-center gap-1.5 hover:bg-canvas cursor-pointer shrink-0"
              >
                {copiedKey === 'invite' ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedKey === 'invite' ? 'Copied' : 'Copy Invite'}</span>
              </button>
            </div>
          </div>

          {/* Public domain override (blocks internal AI Studio URLs) */}
          <form onSubmit={handleSavePublicUrl} className="pt-3 border-t border-hairline space-y-2">
            <label className="block text-[11px] font-medium text-ink-muted">
              Custom public domain (used in shared links &amp; invites)
            </label>
            <div className="flex items-center gap-2">
              <input
                type="url"
                value={urlDraft}
                onChange={(e) => {
                  setUrlDraft(e.target.value);
                  setUrlError(null);
                }}
                placeholder="https://babelcall.app"
                className="flex-1 h-9 px-3 rounded-lg bg-surface-subtle border border-hairline font-mono text-xs text-ink focus:outline-none focus:ring-2 focus:ring-accent/30"
              />
              <button
                type="submit"
                className="h-9 px-3 rounded-lg bg-ink hover:bg-ink/90 text-white text-xs font-medium cursor-pointer shrink-0"
              >
                {savedFlag ? 'Saved' : 'Save'}
              </button>
            </div>
            {urlError ? (
              <p className="text-[11px] text-red-600">{urlError}</p>
            ) : (
              <p className="text-[11px] text-ink-muted flex items-start gap-1.5 leading-relaxed">
                <Smartphone className="w-3.5 h-3.5 shrink-0 mt-0.5 text-accent" />
                <span>
                  AI Studio preview links are automatically excluded so friends only receive your public hosted domain.
                </span>
              </p>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}
