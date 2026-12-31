import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import {
  AppLanguageOption,
  applyAppDocumentDirection,
  DEFAULT_APP_LANGUAGE,
  loadSavedAppLanguage,
  resolveAppLanguage,
  saveAppLanguage,
} from '../utils/appLanguage';
import {
  applyUiLanguage,
  stopUiTranslator,
  subscribeUiTranslationStatus,
} from '../utils/uiTranslator';

interface AppLanguageContextValue {
  appLanguage: AppLanguageOption;
  isTranslatingUi: boolean;
  setAppLanguage: (langOrName: AppLanguageOption | string) => void;
}

const AppLanguageContext = createContext<AppLanguageContextValue>({
  appLanguage: DEFAULT_APP_LANGUAGE,
  isTranslatingUi: false,
  setAppLanguage: () => {},
});

export function AppLanguageProvider({ children }: { children: ReactNode }) {
  const [appLanguage, setAppLanguageState] = useState<AppLanguageOption>(() =>
    loadSavedAppLanguage()
  );
  const [isTranslatingUi, setIsTranslatingUi] = useState(false);

  useEffect(() => {
    const unsub = subscribeUiTranslationStatus(setIsTranslatingUi);
    return () => {
      unsub();
      stopUiTranslator();
    };
  }, []);

  useEffect(() => {
    applyAppDocumentDirection(appLanguage);
    applyUiLanguage(appLanguage);
    // Catch any lazily rendered children on next frame
    const raf = window.requestAnimationFrame(() => {
      applyUiLanguage(appLanguage);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [appLanguage]);

  const setAppLanguage = useCallback((langOrName: AppLanguageOption | string) => {
    const resolved =
      typeof langOrName === 'string' ? resolveAppLanguage(langOrName) : langOrName;
    saveAppLanguage(resolved);
    applyAppDocumentDirection(resolved);
    setAppLanguageState(resolved);
  }, []);

  return (
    <AppLanguageContext.Provider value={{ appLanguage, isTranslatingUi, setAppLanguage }}>
      {children}
    </AppLanguageContext.Provider>
  );
}

export function useAppLanguage() {
  return useContext(AppLanguageContext);
}
