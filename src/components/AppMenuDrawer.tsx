import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  Link2,
  Loader2,
  PlusSquare,
  RefreshCw,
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

type ReleaseProbeState = 'checking' | 'ready' | 'missing' | 'custom';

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
  const [editingUrl, setEditingUrl] = useState<boolean>(false);
  const [releaseState, setReleaseState] = useState<ReleaseProbeState>('checking');
  const [resolvedDownloadUrl, setResolvedDownloadUrl] = useState<string>(() => getApkDownloadUrl());
  const [apkMeta, setApkMeta] = useState<{ sizeMb?: string; updatedAt?: string }>({});
  const [pwaHelpOpen, setPwaHelpOpen] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const urlInputRef = useRef<HTMLInputElement | null>(null);

  const publicUrl = getPublicAppUrl();
  const profileShareUrl = account ? getProfileShareUrl(account.username) : null;

  const probeGitHubRelease = async (currentUrl: string) => {
    const isDefaultRepoRelease = currentUrl.includes(`${GITHUB_REPO}/releases`);
    if (!currentUrl || !isDefaultRepoRelease) {
      setResolvedDownloadUrl(currentUrl);
      setReleaseState(currentUrl ? 'custom' : 'missing');
      return;
    }

    setReleaseState('checking');
    try {
      const res = await fetch(
        `https://api.github.com/repos/${GITHUB_REPO}/releases/tags/latest`,
        { headers: { Accept: 'application/vnd.github+json' } }
      );
      if (!res.ok) {
        setReleaseState('missing');
        setResolvedDownloadUrl(currentUrl);
        return;
      }
      const data = (await res.json()) as {
        assets?: Array<{
          name?: string;
          browser_download_url?: string;
          size?: number;
          updated_at?: string;
        }>;
      };
      const apkAsset = data.assets?.find(
        (a) => typeof a.name === 'string' && a.name.toLowerCase().endsWith('.apk')
      );
      if (apkAsset?.browser_download_url) {
        setResolvedDownloadUrl(apkAsset.browser_download_url);
        setApkMeta({
          sizeMb:
            typeof apkAsset.size === 'number' && apkAsset.size > 0
              ? `${(apkAsset.size / (1024 * 1024)).toFixed(1)} MB`
              : undefined,
          updatedAt: apkAsset.updated_at
            ? new Date(apkAsset.updated_at).toLocaleDateString('ar-EG', {
                day: 'numeric',
                month: 'short',
              })
            : undefined,
        });
        setReleaseState('ready');
      } else {
        setApkMeta({});
        setReleaseState('missing');
      }
    } catch {
      setApkMeta({});
      setReleaseState('missing');
    }
  };

  useEffect(() => {
    void probeGitHubRelease(apkUrl);
  }, [apkUrl]);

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
      onToast('تم حفظ رابط APK.');
    } else {
      onToast('تمت استعادة الرابط الافتراضي.');
    }
  };

  const handleShareApp = async () => {
    const outcome = await sharePublicLink({
      title: 'HUMMi — مكالمات مترجمة فورياً',
      text: account
        ? `تواصل معي على HUMMi لمكالمات صوت وفيديو فورية. معرّفي: ${account.username}`
        : 'جرّب HUMMi لمكالمات الفيديو والصوت بترجمة فورية.',
      url: publicUrl,
      dialogTitle: 'مشاركة HUMMi',
    });
    if (outcome === 'clipboard') {
      markCopied('share', 'تم نسخ رابط التطبيق.');
    } else if (outcome === 'native' || outcome === 'web') {
      onToast('تم فتح نافذة المشاركة.');
    }
  };

  const handleInstallPwa = async () => {
    if (isInstallable) {
      const outcome = await install();
      if (outcome === 'accepted') {
        onToast('تمت إضافة التطبيق إلى الشاشة الرئيسية.');
      }
      return;
    }
    setPwaHelpOpen((prev) => !prev);
  };

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-[70] flex justify-end bg-black/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="app-menu-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md h-full bg-surface text-ink border-r border-hairline shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 h-16 border-b border-hairline shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-accent-soft text-accent-hover flex items-center justify-center shrink-0">
              <Smartphone className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 id="app-menu-title" className="text-sm font-semibold truncate">
                تطبيق الأندرويد والتحميلات
              </h2>
              <p dir="ltr" className="text-[11px] font-mono text-ink-muted truncate">
                v{APP_VERSION} · {APP_BUILD_LABEL}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-9 h-9 rounded-lg flex items-center justify-center text-ink-muted hover:text-ink hover:bg-surface-subtle cursor-pointer"
            aria-label="إغلاق القائمة"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto scrollbar-quiet p-5 space-y-5 text-xs">
          {/* Primary: Android APK Card */}
          <section className="p-4 rounded-2xl bg-canvas border border-hairline space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-medium">
                  {releaseState === 'checking' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-accent-hover" />
                  ) : releaseState === 'missing' ? (
                    <AlertCircle className="w-3.5 h-3.5 text-amber-400" />
                  ) : (
                    <Check className="w-3.5 h-3.5 text-accent-hover" />
                  )}
                  <span
                    className={
                      releaseState === 'missing' ? 'text-amber-300' : 'text-accent-hover'
                    }
                  >
                    {releaseState === 'checking'
                      ? 'جارٍ التحقق من أحدث إصدار APK…'
                      : releaseState === 'missing'
                      ? 'بانتظار بناء GitHub'
                      : 'جاهز للتحميل'}
                  </span>
                </div>
                <h3 className="text-base font-bold text-ink">تحميل تطبيق الأندرويد APK</h3>
                <p className="text-xs text-ink-muted leading-relaxed">
                  نسخة أندرويد الأصلية تدعم الكاميرا والميكروفون ومكالمات WebRTC وحماية منع لقطات الشاشة (FLAG_SECURE).
                </p>
                {(apkMeta.sizeMb || apkMeta.updatedAt) && (
                  <p className="text-[11px] font-medium text-[#25D366]">
                    {[apkMeta.sizeMb ? `الحجم: ${apkMeta.sizeMb}` : '', apkMeta.updatedAt ? `آخر تحديث: ${apkMeta.updatedAt}` : '']
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => void probeGitHubRelease(apkUrl)}
                className="w-9 h-9 rounded-xl bg-surface-subtle hover:bg-hairline text-ink-muted hover:text-ink flex items-center justify-center shrink-0 cursor-pointer"
                title="إعادة فحص الإصدار"
                aria-label="إعادة فحص الإصدار"
              >
                <RefreshCw className={`w-4 h-4 ${releaseState === 'checking' ? 'animate-spin' : ''}`} />
              </button>
            </div>

            {releaseState === 'missing' && (
              <div className="p-3 rounded-xl bg-amber-950/45 border border-amber-500/30 text-[11px] text-amber-100 space-y-2 leading-relaxed">
                <p className="font-semibold text-amber-300">
                  لماذا لم يبدأ تحميل APK؟
                </p>
                <p>
                  المستودع <span dir="ltr" className="font-mono">{GITHUB_REPO}</span> لا يحتوي على ملف إصدار <span dir="ltr" className="font-mono">latest</span> منشور بعد. ارفع الكود على GitHub وانتظر نحو 3 دقائق حتى يكتمل <span dir="ltr" className="font-mono">Build Android APK</span> في تبويب Actions.
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <a
                    href={GITHUB_ACTIONS_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 font-semibold"
                  >
                    <span>فتح GitHub Actions</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                  <a
                    href={GITHUB_RELEASES_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-subtle hover:bg-hairline text-ink font-medium"
                  >
                    <span>صفحة الإصدارات</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>
            )}

            {resolvedDownloadUrl && (
              <div className="flex items-center gap-2">
                <a
                  href={resolvedDownloadUrl}
                  download="HUMMi-app-debug.apk"
                  rel="noopener noreferrer"
                  onClick={() => onToast('جارٍ بدء تحميل تطبيق HUMMi (APK)…')}
                  className={`flex-1 h-11 rounded-xl font-bold text-xs inline-flex items-center justify-center gap-2 transition-colors ${
                    releaseState === 'missing'
                      ? 'bg-surface-subtle hover:bg-hairline text-ink border border-hairline'
                      : 'bg-accent-hover hover:bg-accent text-[#0B141A]'
                  }`}
                >
                  <Download className="w-4 h-4" />
                  <span>تحميل APK الآن</span>
                </a>
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await copyTextToClipboard(resolvedDownloadUrl);
                    if (ok) markCopied('apkLink', 'تم نسخ رابط تحميل APK.');
                  }}
                  className="h-11 w-11 rounded-xl bg-surface-subtle hover:bg-hairline border border-hairline text-ink flex items-center justify-center shrink-0 cursor-pointer"
                  title="نسخ رابط تحميل APK"
                  aria-label="نسخ رابط تحميل APK"
                >
                  {copiedKey === 'apkLink' ? (
                    <Check className="w-4 h-4 text-[#25D366]" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                </button>
              </div>
            )}

            <div className="flex items-center justify-between gap-2 text-[11px] text-ink-muted">
              <span dir="ltr" className="font-mono truncate">{GITHUB_REPO}</span>
              <button
                type="button"
                onClick={() => {
                  setEditingUrl((v) => !v);
                  window.setTimeout(() => urlInputRef.current?.focus(), 60);
                }}
                className="text-accent-hover hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                {editingUrl ? 'إخفاء الرابط' : 'تغيير رابط APK'}
              </button>
            </div>

            {editingUrl && (
              <form
                onSubmit={handleSaveApkUrl}
                className="pt-3 border-t border-hairline space-y-2"
              >
                <label className="block text-[11px] text-ink-muted">
                  رابط APK مباشر (HTTPS من GitHub Releases أو غيره)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    ref={urlInputRef}
                    dir="ltr"
                    type="url"
                    value={apkDraft}
                    onChange={(e) => {
                      setApkDraft(e.target.value);
                      setApkError(null);
                    }}
                    placeholder="https://github.com/org/repo/releases/download/latest/app-debug.apk"
                    className="flex-1 h-9 px-3 rounded-lg bg-surface-subtle border border-hairline font-mono text-[11px] text-ink placeholder:text-ink-muted/60 focus:outline-none focus:ring-2 focus:ring-accent/40"
                  />
                  <button
                    type="submit"
                    className="h-9 px-3 rounded-lg bg-accent-hover hover:bg-accent text-[#0B141A] text-xs font-semibold cursor-pointer shrink-0"
                  >
                    حفظ
                  </button>
                </div>
                {apkError && <p className="text-[11px] text-red-400">{apkError}</p>}
              </form>
            )}

            {/* Step-by-step Android install notes */}
            <div className="pt-3 border-t border-hairline space-y-2">
              <p className="text-[11px] font-semibold text-ink flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-accent-hover" />
                <span>خطوات التثبيت على أندرويد</span>
              </p>
              <ol className="space-y-1.5 text-[11px] text-ink-muted list-decimal pr-4 leading-relaxed">
                <li>اضغط <strong>تحميل APK</strong> بعد اكتمال البناء في GitHub Actions.</li>
                <li>اسمح بتثبيت <strong>التطبيقات من مصادر غير معروفة</strong> لمتصفحك إذا طُلب منك ذلك.</li>
                <li>افتح HUMMi وامنحه صلاحيات <strong>الكاميرا والميكروفون</strong>.</li>
              </ol>
            </div>
          </section>

          {/* Share App & Invite Links */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-ink">مشاركة التطبيق والروابط</h3>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenShareModal();
                }}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-accent-hover hover:underline cursor-pointer"
              >
                <span>إعدادات الدومين</span>
                <ExternalLink className="w-3 h-3" />
              </button>
            </div>

            <div className="p-3.5 rounded-2xl bg-surface-subtle border border-hairline space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] text-ink-muted">رابط التطبيق العام</p>
                  <p dir="ltr" className="font-mono text-xs font-medium text-ink truncate">{publicUrl}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleShareApp()}
                  className="h-9 px-3.5 rounded-xl bg-accent-hover hover:bg-accent text-[#0B141A] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>مشاركة</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await copyTextToClipboard(publicUrl);
                    if (ok) markCopied('app', 'تم نسخ رابط التطبيق.');
                  }}
                  className="h-9 px-3 rounded-xl bg-surface hover:bg-canvas border border-hairline text-ink font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {copiedKey === 'app' ? (
                    <Check className="w-3.5 h-3.5 text-accent-hover" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedKey === 'app' ? 'تم النسخ' : 'نسخ رابط التطبيق'}</span>
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    const url = profileShareUrl || getInviteUrl(generateRoomCode(), 'video');
                    const ok = await copyTextToClipboard(url);
                    if (ok) {
                      markCopied('invite', profileShareUrl ? 'تم نسخ رابط ملفك الشخصي.' : 'تم نسخ رابط الدعوة.');
                    }
                  }}
                  className="h-9 px-3 rounded-xl bg-surface hover:bg-canvas border border-hairline text-ink font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {copiedKey === 'invite' ? (
                    <Check className="w-3.5 h-3.5 text-accent-hover" />
                  ) : (
                    <Link2 className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {copiedKey === 'invite'
                      ? 'تم النسخ'
                      : profileShareUrl
                      ? 'نسخ رابط ملفك'
                      : 'نسخ رابط الدعوة'}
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
                    {isInstalled ? 'تطبيق الويب مثبّت' : 'إضافة للشاشة الرئيسية (تطبيق ويب)'}
                  </p>
                  <p className="text-[11px] text-ink-muted leading-snug">
                    خيار خفيف عبر المتصفح إذا لم تقم بتثبيت APK بعد.
                  </p>
                </div>

                {!isInstalled && (
                  <button
                    type="button"
                    onClick={() => void handleInstallPwa()}
                    className="h-9 px-3 rounded-xl bg-surface-subtle hover:bg-hairline border border-hairline text-ink text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <PlusSquare className="w-3.5 h-3.5 text-ink-muted" />
                    <span>{isInstallable ? 'إضافة' : 'الطريقة'}</span>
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
                      في متصفح Safari، اضغط <strong>مشاركة</strong> ثم <strong>إضافة إلى الشاشة الرئيسية</strong>.
                    </p>
                  ) : isAndroid ? (
                    <p>
                      في متصفح Chrome، اضغط <strong>القائمة ⋮</strong> ثم <strong>تثبيت التطبيق</strong> أو <strong>إضافة إلى الشاشة الرئيسية</strong>.
                    </p>
                  ) : (
                    <p>
                      من قائمة المتصفح اختر <strong>تثبيت HUMMi</strong>.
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
