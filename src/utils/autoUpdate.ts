/**
 * Seamless Auto-Update Manager for HUMMi (Web / PWA / Capacitor WebView).
 *
 * - Registers `/sw.js` with `updateViaCache: 'none'` so browsers always fetch the latest SW.
 * - Checks `/api/version` (falling back to `/version.json`) on startup, window focus,
 *   and `visibilitychange` (when user reopens the app).
 * - If a newer build/version string is detected, clears old caches, triggers SW update,
 *   and silently reloads ONCE per version without prompting the user for a new link.
 *
 * Android APK OTA (Live Updates) Note:
 * To ship JS/CSS updates directly to installed Android APKs without rebuilding the APK,
 * install a live-update plugin (e.g. `@capawesome/capacitor-live-update` or Capgo),
 * host the signed `dist/` zip bundle at your HTTPS CDN, and invoke the native sync check
 * inside `checkCapacitorNativeOtaUpdate()` below.
 */

const VERSION_STORAGE_KEY = 'babelcall.appVersion';
const RELOAD_GUARD_KEY = 'babelcall.reloadedForVersion';

interface VersionPayload {
  version?: string;
  build?: string;
}

async function fetchLatestVersion(): Promise<string | null> {
  const endpoints = ['/api/version', '/version.json'];
  for (const url of endpoints) {
    try {
      const res = await fetch(`${url}?t=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) continue;
      const data = (await res.json()) as VersionPayload;
      const tag = [data.version, data.build].filter(Boolean).join('+').trim();
      if (tag) return tag;
    } catch {
      // Try next fallback endpoint
    }
  }
  return null;
}

async function clearAllCaches(): Promise<void> {
  try {
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((key) => caches.delete(key)));
    }
  } catch {
    // Non-critical
  }
}

async function checkCapacitorNativeOtaUpdate(): Promise<void> {
  try {
    const cap = (
      window as unknown as {
        Capacitor?: {
          isNativePlatform?: () => boolean;
          Plugins?: {
            LiveUpdate?: { sync?: () => Promise<{ nextBundleId?: string }> };
            CapacitorUpdater?: { notifyAppReady?: () => Promise<void> };
          };
        };
      }
    ).Capacitor;
    if (!cap?.isNativePlatform?.()) return;
    await cap.Plugins?.CapacitorUpdater?.notifyAppReady?.();
    await cap.Plugins?.LiveUpdate?.sync?.();
  } catch {
    // Optional OTA plugin not bundled yet
  }
}

export function initAutoUpdate(): () => void {
  if (typeof window === 'undefined') return () => {};

  let isChecking = false;

  const checkForUpdate = async (initialBoot = false) => {
    if (isChecking || !navigator.onLine) return;
    isChecking = true;
    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker
          .getRegistration()
          .catch(() => undefined);
        void reg?.update().catch(() => {});
      }

      const latest = await fetchLatestVersion();
      if (!latest) return;

      const stored = window.localStorage.getItem(VERSION_STORAGE_KEY);
      if (!stored) {
        window.localStorage.setItem(VERSION_STORAGE_KEY, latest);
        return;
      }

      if (stored !== latest) {
        const alreadyReloadedFor = window.sessionStorage.getItem(RELOAD_GUARD_KEY);
        window.localStorage.setItem(VERSION_STORAGE_KEY, latest);
        await clearAllCaches();

        if ('serviceWorker' in navigator) {
          const reg = await navigator.serviceWorker.getRegistration().catch(() => undefined);
          reg?.waiting?.postMessage({ type: 'SKIP_WAITING' });
        }

        if (alreadyReloadedFor !== latest) {
          window.sessionStorage.setItem(RELOAD_GUARD_KEY, latest);
          // Avoid interrupting an active call route
          if (!window.location.pathname.startsWith('/room/') || initialBoot) {
            window.location.reload();
          }
        }
      }
    } finally {
      isChecking = false;
    }
  };

  if ('serviceWorker' in navigator && import.meta.env.PROD) {
    navigator.serviceWorker
      .register('/sw.js', { updateViaCache: 'none' })
      .then((reg) => {
        reg.addEventListener('updatefound', () => {
          const worker = reg.installing;
          worker?.addEventListener('statechange', () => {
            if (worker.state === 'installed' && navigator.serviceWorker.controller) {
              worker.postMessage({ type: 'SKIP_WAITING' });
            }
          });
        });
      })
      .catch(() => {});

    let refreshed = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (refreshed) return;
      if (window.location.pathname.startsWith('/room/')) return;
      refreshed = true;
      window.location.reload();
    });
  }

  void checkCapacitorNativeOtaUpdate();
  void checkForUpdate(true);

  const onFocus = () => void checkForUpdate(false);
  const onVisibility = () => {
    if (document.visibilityState === 'visible') {
      void checkForUpdate(false);
    }
  };

  window.addEventListener('focus', onFocus);
  document.addEventListener('visibilitychange', onVisibility);
  const intervalId = window.setInterval(() => void checkForUpdate(false), 15 * 60 * 1000);

  return () => {
    window.removeEventListener('focus', onFocus);
    document.removeEventListener('visibilitychange', onVisibility);
    window.clearInterval(intervalId);
  };
}
