import { useState } from 'react';
import { Download, MoreVertical, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  onToast?: (message: string) => void;
}

export function PWAInstallButton({ onToast }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [guideOpen, setGuideOpen] = useState(false);

  // Hide when already running as an installed standalone PWA or native APK
  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const result = await install();
      if (result === 'accepted') {
        onToast?.('تم تثبيت تطبيق HUMMi على جهازك.');
      } else if (result === 'unavailable') {
        setGuideOpen(true);
      }
      return;
    }
    setGuideOpen(true);
  };

  return (
    <>
      <button
        onClick={() => void handleClick()}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface border border-hairline text-xs font-medium text-ink hover:bg-surface-subtle transition-colors cursor-pointer whitespace-nowrap"
        title="تثبيت HUMMi على الشاشة الرئيسية"
      >
        <Download className="w-3.5 h-3.5 text-accent" />
        <span>تثبيت التطبيق</span>
      </button>

      {guideOpen && (
        <div
          dir="rtl"
          className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="install-app-title"
        >
          <div className="w-full max-w-sm rounded-2xl bg-surface border border-hairline shadow-2xl overflow-hidden text-ink">
            <div className="flex items-center justify-between px-5 h-14 border-b border-hairline">
              <div className="flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-accent" />
                <h2 id="install-app-title" className="text-sm font-semibold">
                  تثبيت HUMMi
                </h2>
              </div>
              <button
                onClick={() => setGuideOpen(false)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-ink-muted hover:text-ink hover:bg-surface-subtle cursor-pointer"
                aria-label="إغلاق تعليمات التثبيت"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs leading-relaxed">
              <p className="text-ink-muted">
                ثبّت HUMMi مباشرة على شاشتك الرئيسية لمكالمات فيديو بملء الشاشة وتشغيل أسرع بدون شريط عنوان المتصفح.
              </p>

              {isIOS ? (
                <ol className="space-y-2.5 p-3.5 rounded-xl bg-surface-subtle border border-hairline list-decimal list-inside text-ink">
                  <li>
                    افتح هذه الصفحة في متصفح <strong>Safari</strong> على آيفون أو آيباد.
                  </li>
                  <li className="flex items-center gap-1.5 flex-wrap">
                    <span>اضغط على زر</span>
                    <strong className="inline-flex items-center gap-1">
                      <Share className="w-3.5 h-3.5 text-accent" /> مشاركة
                    </strong>
                    <span>في شريط أدوات Safari.</span>
                  </li>
                  <li>
                    مرّر للأسفل واضغط <strong>إضافة إلى الشاشة الرئيسية</strong>، ثم <strong>إضافة</strong>.
                  </li>
                </ol>
              ) : (
                <ol className="space-y-2.5 p-3.5 rounded-xl bg-surface-subtle border border-hairline list-decimal list-inside text-ink">
                  <li>
                    {isAndroid ? (
                      <span>افتح رابط HUMMi في متصفح <strong>Google Chrome</strong>.</span>
                    ) : (
                      <span>افتح رابط HUMMi في متصفح <strong>Chrome أو Edge</strong>.</span>
                    )}
                  </li>
                  <li>
                    اضغط على زر{' '}
                    <strong className="inline-flex items-center gap-0.5">
                      <MoreVertical className="w-3.5 h-3.5 text-accent inline" /> القائمة
                    </strong>{' '}
                    في شريط أدوات المتصفح.
                  </li>
                  <li>
                    اضغط <strong>تثبيت التطبيق</strong> أو <strong>إضافة إلى الشاشة الرئيسية</strong>، ثم أكّد.
                  </li>
                </ol>
              )}

              <p className="text-[11px] text-ink-muted">
                نصيحة: إذا كنت تشاهد التطبيق داخل إطار معاينة مضمّن، افتح الرابط المباشر في تبويب متصفح مستقل لتفعيل نافذة التثبيت التلقائية.
              </p>

              <button
                onClick={() => setGuideOpen(false)}
                className="w-full h-10 rounded-lg bg-accent-hover hover:bg-accent text-[#0B141A] text-xs font-semibold cursor-pointer"
              >
                حسناً
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
