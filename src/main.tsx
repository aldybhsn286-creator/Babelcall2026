import { createRoot } from 'react-dom/client';
import { Capacitor } from '@capacitor/core';
import App from './App.tsx';
import { AuthProvider } from './contexts/AuthContext';
import { AppLanguageProvider } from './contexts/AppLanguageContext';
import { ScreenGuardProvider } from './contexts/ScreenGuardContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { initAutoUpdate } from './utils/autoUpdate';
import './index.css';

if (!Capacitor.isNativePlatform()) {
  initAutoUpdate();
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <AppLanguageProvider>
      <AuthProvider>
        <ScreenGuardProvider>
          <App />
        </ScreenGuardProvider>
      </AuthProvider>
    </AppLanguageProvider>
  </ErrorBoundary>
);
