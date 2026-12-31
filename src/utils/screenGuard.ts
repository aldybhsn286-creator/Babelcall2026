const STORAGE_KEY = 'hummi.screenGuard.v1';

export interface ScreenGuardPrefs {
  blockScreenshots: boolean;
  watermarkEnabled: boolean;
}

export const DEFAULT_SCREEN_GUARD_PREFS: ScreenGuardPrefs = {
  blockScreenshots: true,
  watermarkEnabled: true,
};

interface HummiNativePrivacyBridge {
  setScreenshotBlocked?: (blocked: boolean) => void;
  isScreenshotBlocked?: () => boolean;
}

declare global {
  interface Window {
    HummiPrivacyBridge?: HummiNativePrivacyBridge;
  }
}

export function loadScreenGuardPrefs(): ScreenGuardPrefs {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SCREEN_GUARD_PREFS };
    const parsed = JSON.parse(raw) as Partial<ScreenGuardPrefs>;
    return {
      blockScreenshots:
        typeof parsed.blockScreenshots === 'boolean'
          ? parsed.blockScreenshots
          : DEFAULT_SCREEN_GUARD_PREFS.blockScreenshots,
      watermarkEnabled:
        typeof parsed.watermarkEnabled === 'boolean'
          ? parsed.watermarkEnabled
          : DEFAULT_SCREEN_GUARD_PREFS.watermarkEnabled,
    };
  } catch {
    return { ...DEFAULT_SCREEN_GUARD_PREFS };
  }
}

export function saveScreenGuardPrefs(prefs: ScreenGuardPrefs): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
  syncNativeScreenshotGuard(prefs.blockScreenshots);
}

/**
 * Syncs the screenshot blocking state with the Android Capacitor MainActivity
 * bridge (`WindowManager.LayoutParams.FLAG_SECURE`) when running inside the APK.
 */
export function syncNativeScreenshotGuard(blocked: boolean): void {
  try {
    window.HummiPrivacyBridge?.setScreenshotBlocked?.(blocked);
  } catch {
    // Ignore bridge errors on web/non-Android platforms
  }
}

/**
 * Builds a repeating diagonal SVG data-URI watermark to deter photo capture
 * using a second camera on protected profile photos, stories, and media.
 */
export function buildWatermarkSvgUrl(label: string): string {
  const safe = (label || 'HUMMi')
    .replace(/[<>&"']/g, '')
    .trim()
    .slice(0, 36);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="160" viewBox="0 0 240 160"><g transform="rotate(-24 120 80)" fill="rgba(255,255,255,0.16)" font-family="system-ui, sans-serif" font-size="13" font-weight="600" text-anchor="middle"><text x="120" y="62">${safe}</text><text x="120" y="84" font-size="10" fill="rgba(255,255,255,0.12)">HUMMi Protected</text></g></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}
