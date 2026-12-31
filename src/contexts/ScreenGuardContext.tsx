import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from './AuthContext';
import {
  buildWatermarkSvgUrl,
  loadScreenGuardPrefs,
  saveScreenGuardPrefs,
  syncNativeScreenshotGuard,
} from '../utils/screenGuard';

interface ScreenGuardContextValue {
  blockScreenshots: boolean;
  watermarkEnabled: boolean;
  isObscured: boolean;
  watermarkStyle: React.CSSProperties;
  setBlockScreenshots: (enabled: boolean) => void;
  setWatermarkEnabled: (enabled: boolean) => void;
  triggerTemporaryShield: (reason?: string, durationMs?: number) => void;
  dismissShield: () => void;
}

const ScreenGuardContext = createContext<ScreenGuardContextValue | null>(null);

export function ScreenGuardProvider({ children }: { children: React.ReactNode }) {
  const { account, user } = useAuth();
  const [prefs, setPrefs] = useState(() => loadScreenGuardPrefs());
  const [isObscured, setIsObscured] = useState(false);
  const [shieldReason, setShieldReason] = useState<string>('تم إخفاء المحتوى مؤقتاً لحماية خصوصيتك');
  const shieldTimerRef = useRef<number | null>(null);

  const blockScreenshots = prefs.blockScreenshots;
  const watermarkEnabled = prefs.watermarkEnabled;

  const setBlockScreenshots = useCallback((enabled: boolean) => {
    setPrefs((prev) => {
      const next = { ...prev, blockScreenshots: enabled };
      saveScreenGuardPrefs(next);
      return next;
    });
    if (!enabled) {
      setIsObscured(false);
    }
  }, []);

  const setWatermarkEnabled = useCallback((enabled: boolean) => {
    setPrefs((prev) => {
      const next = { ...prev, watermarkEnabled: enabled };
      saveScreenGuardPrefs(next);
      return next;
    });
  }, []);

  const dismissShield = useCallback(() => {
    if (shieldTimerRef.current) {
      window.clearTimeout(shieldTimerRef.current);
      shieldTimerRef.current = null;
    }
    setIsObscured(false);
  }, []);

  const triggerTemporaryShield = useCallback((reason?: string, durationMs = 2400) => {
    setShieldReason(reason || 'تم منع التقاط الشاشة لحماية الخصوصية');
    setIsObscured(true);
    if (shieldTimerRef.current) {
      window.clearTimeout(shieldTimerRef.current);
    }
    shieldTimerRef.current = window.setTimeout(() => {
      shieldTimerRef.current = null;
      if (document.visibilityState === 'visible') {
        setIsObscured(false);
      }
    }, durationMs);
  }, []);

  // Sync HTML class and native Android FLAG_SECURE whenever toggle changes
  useEffect(() => {
    document.documentElement.classList.toggle('hummi-screen-guard', blockScreenshots);
    syncNativeScreenshotGuard(blockScreenshots);
    return () => {
      if (!blockScreenshots) {
        document.documentElement.classList.remove('hummi-screen-guard');
      }
    };
  }, [blockScreenshots]);

  // Web/browser multi-layer anti-screenshot & anti-capture listeners
  useEffect(() => {
    if (!blockScreenshots) {
      setIsObscured(false);
      return;
    }

    const clearClipboardSilently = () => {
      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          void navigator.clipboard.writeText('').catch(() => {});
        }
      } catch {
        // Ignore clipboard permission denials
      }
    };

    const handleKeyEvent = (e: KeyboardEvent) => {
      const key = (e.key || '').toLowerCase();
      const isPrintScreen = key === 'printscreen' || e.code === 'PrintScreen';
      const isPrintShortcut = (e.ctrlKey || e.metaKey) && key === 'p';
      const isSaveShortcut = (e.ctrlKey || e.metaKey) && key === 's';
      const isWinSnipShortcut = (e.metaKey || e.ctrlKey) && e.shiftKey && key === 's';
      const isMacShotShortcut =
        e.metaKey && e.shiftKey && (key === '3' || key === '4' || key === '5' || key === '6');

      if (isPrintScreen || isPrintShortcut || isSaveShortcut || isWinSnipShortcut || isMacShotShortcut) {
        e.preventDefault();
        e.stopPropagation();
        if (isPrintScreen) {
          clearClipboardSilently();
        }
        triggerTemporaryShield(
          isPrintShortcut
            ? 'تم تعطيل طباعة وحفظ الشاشة لحماية الخصوصية'
            : 'تم منع التقاط لقطة الشاشة لحماية المحادثات والصور',
          2600
        );
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        setShieldReason('تم إخفاء المحتوى مؤقتاً لمنع التصوير في الخلفية');
        setIsObscured(true);
      } else {
        setIsObscured(false);
      }
    };

    const handleWindowBlur = () => {
      window.setTimeout(() => {
        if (!document.hasFocus() && document.visibilityState === 'hidden') {
          setShieldReason('تم إخفاء المحتوى مؤقتاً لحماية خصوصيتك');
          setIsObscured(true);
        }
      }, 60);
    };

    const handleWindowFocus = () => {
      if (!shieldTimerRef.current) {
        setIsObscured(false);
      }
    };

    const handleBeforePrint = () => {
      setShieldReason('تم تعطيل الطباعة وحفظ الصفحة لحماية الخصوصية');
      setIsObscured(true);
    };

    const handleAfterPrint = () => {
      setIsObscured(false);
    };

    const handleContextMenu = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (target.closest('[data-protected-media="true"]')) {
        e.preventDefault();
        triggerTemporaryShield('الصور والوسائط محمية من الحفظ أو النسخ', 1200);
      }
    };

    const handleDragStart = (e: DragEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (target.closest('[data-protected-media="true"], .screen-guard-protected')) {
        e.preventDefault();
      }
    };

    window.addEventListener('keydown', handleKeyEvent, true);
    window.addEventListener('keyup', handleKeyEvent, true);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleWindowBlur);
    window.addEventListener('focus', handleWindowFocus);
    window.addEventListener('beforeprint', handleBeforePrint);
    window.addEventListener('afterprint', handleAfterPrint);
    document.addEventListener('contextmenu', handleContextMenu, true);
    document.addEventListener('dragstart', handleDragStart, true);

    return () => {
      window.removeEventListener('keydown', handleKeyEvent, true);
      window.removeEventListener('keyup', handleKeyEvent, true);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('focus', handleWindowFocus);
      window.removeEventListener('beforeprint', handleBeforePrint);
      window.removeEventListener('afterprint', handleAfterPrint);
      document.removeEventListener('contextmenu', handleContextMenu, true);
      document.removeEventListener('dragstart', handleDragStart, true);
      if (shieldTimerRef.current) {
        window.clearTimeout(shieldTimerRef.current);
        shieldTimerRef.current = null;
      }
    };
  }, [blockScreenshots, triggerTemporaryShield]);

  const watermarkLabel = useMemo(() => {
    const handle = account?.username ? `@${account.username}` : '';
    const display = handle || user?.email?.split('@')[0] || 'HUMMi';
    const datePart = new Date().toLocaleDateString('en-GB', {
      day: '2-digit',
      month: '2-digit',
    });
    return `${display} • ${datePart}`;
  }, [account?.username, user?.email]);

  const watermarkStyle = useMemo<React.CSSProperties>(() => {
    if (!blockScreenshots || !watermarkEnabled) return {};
    return {
      backgroundImage: buildWatermarkSvgUrl(watermarkLabel),
      backgroundRepeat: 'repeat',
      backgroundSize: '240px 160px',
    };
  }, [blockScreenshots, watermarkEnabled, watermarkLabel]);

  const value = useMemo<ScreenGuardContextValue>(
    () => ({
      blockScreenshots,
      watermarkEnabled,
      isObscured,
      watermarkStyle,
      setBlockScreenshots,
      setWatermarkEnabled,
      triggerTemporaryShield,
      dismissShield,
    }),
    [
      blockScreenshots,
      watermarkEnabled,
      isObscured,
      watermarkStyle,
      setBlockScreenshots,
      setWatermarkEnabled,
      triggerTemporaryShield,
      dismissShield,
    ]
  );

  return (
    <ScreenGuardContext.Provider value={value}>
      <div className={isObscured && blockScreenshots ? 'blur-2xl opacity-15 pointer-events-none select-none transition-opacity duration-100 h-full' : 'h-full'}>
        {children}
      </div>

      {/* Global Privacy Curtain shown during screenshot shortcuts / tab switch / print */}
      {blockScreenshots && isObscured && (
        <div
          dir="rtl"
          onClick={dismissShield}
          className="fixed inset-0 z-[200] bg-[#0B141A]/95 backdrop-blur-xl flex flex-col items-center justify-center p-6 text-center text-white select-none cursor-pointer"
        >
          <div className="w-16 h-16 rounded-full bg-[#0A332C] border border-[#25D366]/45 flex items-center justify-center mb-4 shadow-2xl">
            <ShieldAlert className="w-8 h-8 text-[#25D366]" />
          </div>
          <h2 className="text-lg font-bold">الشاشة محمية</h2>
          <p className="mt-2 text-sm text-[#8696A0] max-w-xs leading-relaxed">
            {shieldReason}
          </p>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              dismissShield();
            }}
            className="mt-6 px-5 h-10 rounded-full bg-[#00A884] hover:bg-[#25D366] text-[#0B141A] text-xs font-bold cursor-pointer"
          >
            متابعة التصفح
          </button>
        </div>
      )}
    </ScreenGuardContext.Provider>
  );
}

export function useScreenGuard(): ScreenGuardContextValue {
  const ctx = useContext(ScreenGuardContext);
  if (!ctx) {
    throw new Error('useScreenGuard must be used inside ScreenGuardProvider');
  }
  return ctx;
}
