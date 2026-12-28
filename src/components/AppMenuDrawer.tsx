import { useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  Link2,
  PlusSquare,
  Share2,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import {
  APP_BUILD_LABEL,
  APP_VERSION,
  getApkDownloadUrl,
  getPublicAppUrl,
  GITHUB_ACTIONS_URL,
  GITHUB_RELEASES_URL,
  GITHUB_REPO,
  saveApkDownloadUrl,
} from '../config/appConfig';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { CloudUserProfile, getProfileShareUrl } from '../lib/userService';
import { copyTextToClipboard, sharePublicLink } from '../utils/share';
import { generateRoomCode, getInviteUrl } from '../utils/storage';

interface AppMenuDrawerProps {
  account: CloudUserProfile | null;
  onOpenShareModal: () => void;
  onClose: () => void;
  onToast: (message: string) => void;
}

export function AppMenuDrawer({
  account,
  onOpenShareModal,
  onClose,
  onToast,
}: AppMenuDrawerProps) {
  const { isInstallable, isInstalled, isNative, isIOS, isAndroid, install } = usePWAInstall();
  const [apkUrl, setApkUrl] = useState<string>(() => getApkDownloadUrl());
  const [apkDraft, setApkDraft] = useState<string>(() => getApkDownloadUrl());
  const [apkError, setApkError] = useState<string | null>(null);
  const [editingUrl, setEditingUrl] = useState<boolean>(() => !getApkDownloadUrl());
  const [pwaHelpOpen, setPwaHelpOpen] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const urlInputRef = useRef<HTMLInputElement | null>(null);

  const publicUrl = getPublicAppUrl();
  const profileShareUrl = account ? getProfileShareUrl(account.username) : null;

  const markCopied = (key: string, msg: string) => {
    setCopiedKey(key);
    onToast(msg);
    window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000);
  };

  const handleSaveApkUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const res = saveApkDownloadUrl(apkDraft);
    if (!res.ok) {
      setApkError(res.error);
      return;
    }
    setApkError(null);
    setApkUrl(res.url);
    setApkDraft(res.url);
    if (res.url) {
      setEditingUrl(false);
      onToast('APK release URL saved.');
    } else {
      onToast('APK release URL cleared.');
    }
  };

  const handleShareApp = async () => {
    const outcome = await sharePublicLink({
      title: 'BabelCall — Live Translated Calls',
      text: account
        ? `Join me on BabelCall for live translated voice and video calls. My handle is ${account.username}.`
        : 'Join me on BabelCall for real-time voice and video calls with live AI translation.',
      url: publicUrl,
      dialogTitle: 'Share BabelCall App',
    });
    if (outcome === 'clipboard') {
      markCopied('share', 'Public app link copied to clipboard.');
    } else if (outcome === 'native' || outcome === 'web') {
      onToast('Share sheet opened.');
    }
  };

  const handleInstallPwa = async () => {
    if (isInstallable) {
      const outcome = await install();
      if (outcome === 'accepted') {
        onToast('BabelCall added to your Home Screen.');
      }
      return;
    }
    setPwaHelpOpen((prev) => !prev);
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex justify-end bg-black/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="app-menu-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md h-full bg-surface text-ink border-l border-hairline shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 h-16 border-b border-hairline shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-accent text-white flex items-center justify-center shrink-0">
              <Smartphone className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 id="app-menu-title" className="text-sm font-semibold truncate">
                BabelCall App &amp; Downloads
              </h2>
              <p className="text-[11px] font-mono text-ink-muted truncate">
                v{APP_VERSION} · {APP_BUILD_LABEL}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-ink-muted hover:text-ink hover:bg-surface-subtle cursor-pointer"
            aria-label="Close app menu"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto scrollbar-quiet p-5 space-y-6 text-xs">
          {/* Primary: Real Android APK Download Card */}
          <section className="p-4 rounded-2xl bg-ink text-white space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-mono text-emerald-300">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                  <span>{apkUrl ? 'Release Ready' : 'Configure APK URL'}</span>
                  <span className="text-white/30">·</span>
                  <span>v{APP_VERSION}</span>
                </div>
                <h3 className="text-base font-semibold tracking-tight">Download Android APK</h3>
                <p className="text-xs text-white/70 leading-relaxed">
                  Install the native Capacitor Android build with full camera, microphone, and WebRTC support.
                </p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
                <Download className="w-5 h-5 text-emerald-300" />
              </div>
            </div>

            {apkUrl ? (
              <div className="space-y-2.5">
                <a
                  href={apkUrl}
                  download
                  rel="noopener noreferrer"
                  onClick={() => onToast('Starting Android APK download…')}
                  className="w-full h-11 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-ink font-semibold text-xs inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <Download className="w-4 h-4" />
                  <span>Download APK (v{APP_VERSION})</span>
                </a>
                <div className="flex items-center justify-between gap-2 text-[11px] text-white/65">
                  <span className="font-mono truncate">{GITHUB_REPO}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingUrl((v) => !v);
                      window.setTimeout(() => urlInputRef.current?.focus(), 60);
                    }}
                    className="text-emerald-300 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {editingUrl ? 'Hide URL' : 'Change URL'}
                  </button>
                </div>
                <div className="flex items-center gap-3 text-[11px] text-white/75 pt-0.5">
                  <a
                    href={GITHUB_ACTIONS_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 hover:text-emerald-300 transition-colors"
                  >
                    <span>Build Status</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                  <span className="text-white/25" aria-hidden="true">·</span>
                  <a
                    href={GITHUB_RELEASES_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 hover:text-emerald-300 transition-colors"
                  >
                    <span>All Releases</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setEditingUrl(true);
                  window.setTimeout(() => urlInputRef.current?.focus(), 60);
                }}
                className="w-full h-11 rounded-xl bg-white/15 hover:bg-white/20 text-white font-semibold text-xs inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Add APK Release Link to Enable Download</span>
              </button>
            )}

            {editingUrl && (
              <form
                onSubmit={handleSaveApkUrl}
                className="pt-3 border-t border-white/15 space-y-2"
              >
                <label className="block text-[11px] text-white/75">
                  Direct HTTPS APK link (GitHub Releases or Actions artifact)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    ref={urlInputRef}
                    type="url"
                    value={apkDraft}
                    onChange={(e) => {
                      setApkDraft(e.target.value);
                      setApkError(null);
                    }}
                    placeholder="https://github.com/org/repo/releases/latest/download/app-debug.apk"
                    className="flex-1 h-9 px-3 rounded-lg bg-white/10 border border-white/20 font-mono text-[11px] text-white placeholder:text-white/40 focus:outline-none focus:ring-2 focus:ring-emerald-400/50"
                  />
                  <button
                    type="submit"
                    className="h-9 px-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-ink text-xs font-semibold cursor-pointer shrink-0"
                  >
                    Save
                  </button>
                </div>
                {apkError ? (
                  <p className="text-[11px] text-red-300">{apkError}</p>
                ) : (
                  <p className="text-[10px] text-white/55 leading-relaxed">
                    Build workflow: <span className="font-mono">.github/workflows/android-apk.yml</span> generates the debug APK artifact automatically on push.
                  </p>
                )}
              </form>
            )}

            {/* Step-by-step Android install notes */}
            <div className="pt-3 border-t border-white/10 space-y-2">
              <p className="text-[11px] font-semibold text-white/85 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-300" />
                <span>Android Install Steps</span>
              </p>
              <ol className="space-y-1.5 text-[11px] text-white/70 list-decimal pl-4 leading-relaxed">
                <li>Tap <strong>Download APK</strong> above and open the downloaded file.</li>
                <li>If prompted, enable <strong>Install unknown apps</strong> for your browser.</li>
                <li>Open BabelCall and allow <strong>Camera</strong> &amp; <strong>Microphone</strong> permissions.</li>
              </ol>
            </div>
          </section>

          {/* Share App & Invite Links (strictly public hosted URL) */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-ink">Share BabelCall</h3>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenShareModal();
                }}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-accent hover:underline cursor-pointer"
              >
                <span>Domain settings</span>
                <ExternalLink className="w-3 h-3" />
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-surface-subtle border border-hairline space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] text-ink-muted">Public hosted URL</p>
                  <p className="font-mono text-xs font-medium text-ink truncate">{publicUrl}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleShareApp()}
                  className="h-9 px-3.5 rounded-lg bg-accent hover:bg-accent-hover text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Share</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await copyTextToClipboard(publicUrl);
                    if (ok) markCopied('app', 'Public app link copied.');
                  }}
                  className="h-9 px-3 rounded-lg bg-surface hover:bg-canvas border border-hairline text-ink font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {copiedKey === 'app' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedKey === 'app' ? 'Copied link' : 'Copy App Link'}</span>
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    const url = profileShareUrl || getInviteUrl(generateRoomCode(), 'video');
                    const ok = await copyTextToClipboard(url);
                    if (ok) {
                      markCopied(
                        'invite',
                        profileShareUrl ? 'Handle link copied.' : 'Room invite link copied.'
                      );
                    }
                  }}
                  className="h-9 px-3 rounded-lg bg-surface hover:bg-canvas border border-hairline text-ink font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {copiedKey === 'invite' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Link2 className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {copiedKey === 'invite'
                      ? 'Copied'
                      : profileShareUrl
                      ? 'Copy Handle Link'
                      : 'Copy Invite Link'}
                  </span>
                </button>
              </div>
            </div>
          </section>

          {/* Secondary: PWA Add to Home Screen */}
          {!isNative && (
            <section className="pt-4 border-t border-hairline space-y-2">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-ink">
                    {isInstalled ? 'Web app installed' : 'Add to Home Screen (Web App)'}
                  </p>
                  <p className="text-[11px] text-ink-muted leading-snug">
                    Lightweight browser shortcut — secondary option if you skip the APK.
                  </p>
                </div>

                {!isInstalled && (
                  <button
                    type="button"
                    onClick={() => void handleInstallPwa()}
                    className="h-8 px-3 rounded-lg bg-surface-subtle hover:bg-canvas border border-hairline text-ink text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <PlusSquare className="w-3.5 h-3.5 text-ink-muted" />
                    <span>{isInstallable ? 'Add' : 'How'}</span>
                    {!isInstallable &&
                      (pwaHelpOpen ? (
                        <ChevronUp className="w-3 h-3" />
                      ) : (
                        <ChevronDown className="w-3 h-3" />
                      ))}
                  </button>
                )}
              </div>

              {pwaHelpOpen && !isInstalled && (
                <div className="p-3 rounded-xl bg-surface-subtle border border-hairline text-[11px] text-ink-muted space-y-1.5 leading-relaxed">
                  {isIOS ? (
                    <p>
                      In Safari, tap <strong>Share</strong> → <strong>Add to Home Screen</strong> →{' '}
                      <strong>Add</strong>.
                    </p>
                  ) : isAndroid ? (
                    <p>
                      In Chrome, tap the <strong>⋮ menu</strong> → <strong>Install app</strong> or{' '}
                      <strong>Add to Home screen</strong>.
                    </p>
                  ) : (
                    <p>
                      Open your browser menu and choose <strong>Install BabelCall</strong> or{' '}
                      <strong>Add to Home Screen</strong>.
                    </p>
                  )}
                </div>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
