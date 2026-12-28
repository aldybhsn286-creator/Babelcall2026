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
        onToast?.('BabelCall installed to your device.');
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
        title="Install BabelCall to your home screen"
      >
        <Download className="w-3.5 h-3.5 text-accent" />
        <span>Install App</span>
      </button>

      {guideOpen && (
        <div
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
                  Install BabelCall
                </h2>
              </div>
              <button
                onClick={() => setGuideOpen(false)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-ink-muted hover:text-ink hover:bg-surface-subtle cursor-pointer"
                aria-label="Close install instructions"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs leading-relaxed">
              <p className="text-ink-muted">
                Install BabelCall directly onto your home screen for full-screen video calls, faster startup, and no browser address bar.
              </p>

              {isIOS ? (
                <ol className="space-y-2.5 p-3.5 rounded-xl bg-surface-subtle border border-hairline list-decimal list-inside text-ink">
                  <li>
                    Open this page in <strong>Safari</strong> on iPhone or iPad.
                  </li>
                  <li className="flex items-center gap-1.5 flex-wrap">
                    <span>Tap the</span>
                    <strong className="inline-flex items-center gap-1">
                      <Share className="w-3.5 h-3.5 text-accent" /> Share
                    </strong>
                    <span>button in the Safari toolbar.</span>
                  </li>
                  <li>
                    Scroll down and tap <strong>Add to Home Screen</strong>, then <strong>Add</strong>.
                  </li>
                </ol>
              ) : (
                <ol className="space-y-2.5 p-3.5 rounded-xl bg-surface-subtle border border-hairline list-decimal list-inside text-ink">
                  <li>
                    {isAndroid ? (
                      <span>Open your hosted BabelCall link in <strong>Google Chrome</strong>.</span>
                    ) : (
                      <span>Open your hosted BabelCall link in <strong>Chrome or Edge</strong>.</span>
                    )}
                  </li>
                  <li>
                    Tap the{' '}
                    <strong className="inline-flex items-center gap-0.5">
                      <MoreVertical className="w-3.5 h-3.5 text-accent inline" /> menu
                    </strong>{' '}
                    button in the browser toolbar.
                  </li>
                  <li>
                    Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>, then confirm.
                  </li>
                </ol>
              )}

              <p className="text-[11px] text-ink-muted">
                Tip: If you are viewing inside an embedded preview frame, open the public hosted link in a standalone browser tab to trigger the native install prompt.
              </p>

              <button
                onClick={() => setGuideOpen(false)}
                className="w-full h-10 rounded-lg bg-ink hover:bg-ink/90 text-white text-xs font-semibold cursor-pointer"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
