const PUBLIC_APP_URL_KEY = 'babelcall.publicAppUrl.v1';

/**
 * Default public hosted URL used when sharing BabelCall from an internal preview
 * or inside a native Capacitor WebView (`https://localhost`).
 * Users can override this in the Share App modal with their own deployed domain.
 */
export const DEFAULT_PUBLIC_APP_URL =
  'https://ais-pre-ktqrntzuuy26hvohwgguei-1054963625307.europe-west2.run.app';

export function isInternalPreviewOrLocalUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host.endsWith('.local') ||
      host.includes('ais-dev-') ||
      host.includes('ais-pre-') ||
      host.includes('aistudio.google.com')
    );
  } catch {
    return true;
  }
}

export function normalizePublicAppUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  const candidate = trimmed.startsWith('http://') || trimmed.startsWith('https://')
    ? trimmed
    : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (isInternalPreviewOrLocalUrl(parsed.toString())) return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

export function getPublicAppUrl(): string {
  try {
    const saved = localStorage.getItem(PUBLIC_APP_URL_KEY);
    if (saved) {
      const normalized = normalizePublicAppUrl(saved);
      if (normalized) return normalized;
    }
  } catch {
    // Ignore storage failures
  }

  if (typeof window !== 'undefined') {
    const origin = window.location.origin;
    if (origin && !isInternalPreviewOrLocalUrl(origin)) {
      return origin;
    }
  }

  return DEFAULT_PUBLIC_APP_URL;
}

export function savePublicAppUrl(rawUrl: string): { ok: true; url: string } | { ok: false; error: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    try {
      localStorage.removeItem(PUBLIC_APP_URL_KEY);
    } catch {
      // Ignore
    }
    return { ok: true, url: getPublicAppUrl() };
  }

  const normalized = normalizePublicAppUrl(trimmed);
  if (!normalized) {
    return {
      ok: false,
      error: 'Enter your public hosted HTTPS domain (AI Studio preview and localhost links are not allowed).',
    };
  }

  try {
    localStorage.setItem(PUBLIC_APP_URL_KEY, normalized);
  } catch {
    // Ignore storage failures
  }
  return { ok: true, url: normalized };
}

const APK_URL_KEY = 'babelcall.apkDownloadUrl.v1';

export const APP_VERSION = '1.0.0';
export const APP_BUILD_LABEL = 'Android APK · Capacitor 9';
export const GITHUB_REPO = 'aldybhsn286-creator/Babelcall2026';
export const GITHUB_RELEASES_URL = `https://github.com/${GITHUB_REPO}/releases`;
export const GITHUB_ACTIONS_URL = `https://github.com/${GITHUB_REPO}/actions`;
/**
 * Default direct download link pointing to the automated GitHub Release APK
 * published by `.github/workflows/android-apk.yml`.
 */
export const DEFAULT_APK_DOWNLOAD_URL = `https://github.com/${GITHUB_REPO}/releases/download/latest/app-debug.apk`;

export function getApkDownloadUrl(): string {
  try {
    const saved = localStorage.getItem(APK_URL_KEY);
    if (saved) {
      if (saved.includes('Babelcall2026-apk')) {
        localStorage.removeItem(APK_URL_KEY);
        return DEFAULT_APK_DOWNLOAD_URL;
      }
      const parsed = new URL(saved);
      if (parsed.protocol === 'https:' && !isInternalPreviewOrLocalUrl(saved)) {
        return saved;
      }
    }
  } catch {
    // Ignore
  }
  return DEFAULT_APK_DOWNLOAD_URL;
}

export function saveApkDownloadUrl(
  rawUrl: string
): { ok: true; url: string } | { ok: false; error: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    try {
      localStorage.removeItem(APK_URL_KEY);
    } catch {
      // Ignore
    }
    return { ok: true, url: '' };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return { ok: false, error: 'APK release URL must start with https://.' };
    }
    if (isInternalPreviewOrLocalUrl(parsed.toString())) {
      return {
        ok: false,
        error: 'Use a public APK download link (such as GitHub Releases or Actions), not an internal preview URL.',
      };
    }
    localStorage.setItem(APK_URL_KEY, parsed.toString());
    return { ok: true, url: parsed.toString() };
  } catch {
    return { ok: false, error: 'Enter a valid HTTPS URL to your APK release or artifact.' };
  }
}

