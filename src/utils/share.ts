import { Capacitor } from '@capacitor/core';
import { Share } from '@capacitor/share';

export type ShareOutcome = 'native' | 'web' | 'clipboard' | 'cancelled' | 'failed';

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below for restricted WebViews
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export async function sharePublicLink(payload: {
  title: string;
  text: string;
  url: string;
  dialogTitle?: string;
}): Promise<ShareOutcome> {
  // 1. Native Capacitor Share plugin on Android / iOS
  if (Capacitor.isNativePlatform()) {
    try {
      const can = await Share.canShare();
      if (can.value) {
        await Share.share({
          title: payload.title,
          text: payload.text,
          url: payload.url,
          dialogTitle: payload.dialogTitle || payload.title,
        });
        return 'native';
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message.toLowerCase() : '';
      if (msg.includes('cancel') || msg.includes('dismiss')) {
        return 'cancelled';
      }
      // Fall through to clipboard fallback
    }
  }

  // 2. Web Share API on supporting mobile/desktop browsers
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({
        title: payload.title,
        text: payload.text,
        url: payload.url,
      });
      return 'web';
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return 'cancelled';
      }
      // Fall through to clipboard fallback
    }
  }

  // 3. Clipboard fallback
  const copied = await copyTextToClipboard(payload.url);
  return copied ? 'clipboard' : 'failed';
}
