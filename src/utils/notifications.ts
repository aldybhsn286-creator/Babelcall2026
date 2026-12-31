// Audio and Web/Capacitor Push Notifications utility with active-thread suppression & deduplication

let sharedAudioCtx: AudioContext | null = null;
let activeRingtoneInterval: ReturnType<typeof setInterval> | null = null;
let activeOpenChatId: string | null = null;
const notifiedKeys = new Set<string>();
const MAX_NOTIFIED_KEYS = 250;

function getAudioContext(): AudioContext | null {
  try {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return null;
    if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
      sharedAudioCtx = new AudioContextClass();
    }
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

export function setActiveOpenChatId(chatId: string | null): void {
  activeOpenChatId = chatId;
}

export function getActiveOpenChatId(): string | null {
  return activeOpenChatId;
}

export function isChatCurrentlyVisible(chatId: string): boolean {
  return (
    activeOpenChatId === chatId &&
    typeof document !== 'undefined' &&
    document.visibilityState === 'visible' &&
    document.hasFocus()
  );
}

export function markNotificationDelivered(dedupKey: string): boolean {
  if (!dedupKey) return true;
  if (notifiedKeys.has(dedupKey)) return false;
  notifiedKeys.add(dedupKey);
  if (notifiedKeys.size > MAX_NOTIFIED_KEYS) {
    const oldest = notifiedKeys.values().next().value;
    if (oldest) notifiedKeys.delete(oldest);
  }
  return true;
}

export function playMessageChime() {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.14); // A5

    gain.gain.setValueAtTime(0.11, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.28);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start();
    osc.stop(ctx.currentTime + 0.28);
  } catch {
    // Audio context blocked or unsupported
  }
}

export function playBirdChirp() {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const notes = [
      { start: 0, f1: 1450, f2: 2450, dur: 0.09 },
      { start: 0.11, f1: 1650, f2: 2780, dur: 0.1 },
    ];
    for (const n of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.f1, t + n.start);
      osc.frequency.exponentialRampToValueAtTime(n.f2, t + n.start + n.dur * 0.65);
      osc.frequency.exponentialRampToValueAtTime(n.f1 * 1.15, t + n.start + n.dur);
      gain.gain.setValueAtTime(0.001, t + n.start);
      gain.gain.linearRampToValueAtTime(0.08, t + n.start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + n.start + n.dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t + n.start);
      osc.stop(t + n.start + n.dur + 0.02);
    }
  } catch {
    // Safe fallback if audio autoplay blocked
  }
}

export function playBeeBuzz() {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const gain = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(175, t);
    lfo.frequency.setValueAtTime(28, t);
    lfoGain.gain.setValueAtTime(22, t);
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(420, t);
    filter.Q.setValueAtTime(2.5, t);

    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.05, t + 0.04);
    gain.gain.linearRampToValueAtTime(0.035, t + 0.24);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.34);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc.start(t);
    lfo.start(t);
    osc.stop(t + 0.35);
    lfo.stop(t + 0.35);
  } catch {
    // Safe fallback if audio autoplay blocked
  }
}

export function playCallRingtone() {
  try {
    if (activeRingtoneInterval) return;
    const beep = () => {
      const ctx = getAudioContext();
      if (!ctx) return;
      try {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(440, ctx.currentTime);
        osc.frequency.setValueAtTime(554.37, ctx.currentTime + 0.1);

        gain.gain.setValueAtTime(0.14, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start();
        osc.stop(ctx.currentTime + 0.4);
      } catch {
        // ignore
      }
    };

    beep();
    activeRingtoneInterval = setInterval(beep, 2500);
  } catch {
    // ignore
  }
}

export function stopCallRingtone() {
  if (activeRingtoneInterval) {
    clearInterval(activeRingtoneInterval);
    activeRingtoneInterval = null;
  }
}

export type NotificationPermState = 'granted' | 'denied' | 'default' | 'unsupported';

export function getNotificationPermissionState(): NotificationPermState {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return Notification.permission;
}

export async function requestNotificationPermission(): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission === 'granted') return true;
  if (Notification.permission !== 'denied') {
    try {
      const res = await Notification.requestPermission();
      return res === 'granted';
    } catch {
      return false;
    }
  }
  return false;
}

export async function openNativeAppNotificationSettings(): Promise<boolean> {
  try {
    const cap = (
      window as unknown as {
        Capacitor?: {
          isNativePlatform?: () => boolean;
          Plugins?: {
            NativeSettings?: {
              openAndroid?: (opts: { option: string }) => Promise<void>;
            };
          };
        };
      }
    ).Capacitor;
    if (cap?.isNativePlatform?.() && cap.Plugins?.NativeSettings?.openAndroid) {
      await cap.Plugins.NativeSettings.openAndroid({ option: 'application_details' });
      return true;
    }
  } catch {
    // Fallback to manual instructions
  }
  return false;
}

export interface PushNotificationOptions {
  tag?: string;
  dedupKey?: string;
  iconUrl?: string;
  chatId?: string;
  onClick?: () => void;
}

export function showPushNotification(
  title: string,
  body: string,
  iconUrlOrOptions?: string | PushNotificationOptions,
  legacyOnClick?: () => void
) {
  const opts: PushNotificationOptions =
    typeof iconUrlOrOptions === 'object' && iconUrlOrOptions !== null
      ? iconUrlOrOptions
      : { iconUrl: iconUrlOrOptions, onClick: legacyOnClick };

  if (opts.dedupKey && !markNotificationDelivered(opts.dedupKey)) {
    return;
  }
  if (opts.chatId && isChatCurrentlyVisible(opts.chatId)) {
    return;
  }

  try {
    if (typeof window === 'undefined' || !('Notification' in window) || Notification.permission !== 'granted') {
      return;
    }
    const tag = opts.tag || (opts.chatId ? `hummi-chat-${opts.chatId}` : 'hummi-notify');
    const notification = new Notification(title, {
      body: body || 'New message',
      icon: opts.iconUrl || '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      tag,
    });
    if (opts.onClick) {
      notification.onclick = () => {
        window.focus();
        opts.onClick?.();
        notification.close();
      };
    }
  } catch {
    // Ignore if browser/WebView blocks direct Notification constructor
  }
}

/**
 * Registers Capacitor Push Notifications (FCM on Android) safely when the native plugin
 * is available in the APK build. No-op in standard web browsers.
 */
export async function initCapacitorPushNotifications(
  onToken?: (token: string) => void,
  onNotificationReceived?: (payload: { title?: string; body?: string; data?: Record<string, unknown> }) => void
): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  const pushPlugin = (
    window as unknown as {
      Capacitor?: {
        isNativePlatform?: () => boolean;
        Plugins?: {
          PushNotifications?: {
            requestPermissions?: () => Promise<{ receive: string }>;
            register?: () => Promise<void>;
            addListener?: (
              eventName: string,
              cb: (data: Record<string, unknown>) => void
            ) => Promise<{ remove: () => void }>;
          };
        };
      };
    }
  ).Capacitor?.Plugins?.PushNotifications;

  if (!pushPlugin?.requestPermissions || !pushPlugin.register) return false;

  try {
    const perm = await pushPlugin.requestPermissions();
    if (perm.receive !== 'granted') return false;

    if (pushPlugin.addListener) {
      await pushPlugin.addListener('registration', (tokenData) => {
        if (typeof tokenData.value === 'string') {
          onToken?.(tokenData.value);
        }
      });
      await pushPlugin.addListener('pushNotificationReceived', (notification) => {
        onNotificationReceived?.({
          title: typeof notification.title === 'string' ? notification.title : undefined,
          body: typeof notification.body === 'string' ? notification.body : undefined,
          data:
            notification.data && typeof notification.data === 'object'
              ? (notification.data as Record<string, unknown>)
              : undefined,
        });
      });
    }

    await pushPlugin.register();
    return true;
  } catch {
    return false;
  }
}
