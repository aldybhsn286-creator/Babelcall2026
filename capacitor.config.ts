import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Capacitor configuration for packaging BabelCall as an Android APK.
 *
 * Deployment notes:
 * - Static SPA bundle is served from `dist/` inside the WebView at https://localhost.
 * - For live `/ws/translate` and `/api/*` calls on mobile devices, either point
 *   `server.url` at your deployed public HTTPS origin (Vercel/Cloud Run/Firebase)
 *   OR configure your runtime Signaling & TURN endpoints inside the in-app Network Settings drawer.
 * - Never put AI Studio internal preview URLs (ais-dev-* / ais-pre-*) in this config.
 */
const config: CapacitorConfig = {
  // Keep appId unchanged ('app.babelcall.mobile') so Android upgrades & keystore stay intact.
  appId: 'app.babelcall.mobile',
  appName: 'HUMMi',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    iosScheme: 'https',
    // Allow Firebase Auth & Google Sign-In domains plus optional custom WSS/HTTPS signaling
    allowNavigation: [
      '*.firebaseapp.com',
      '*.googleapis.com',
      'accounts.google.com',
      '*.google.com',
    ],
  },
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
  plugins: {
    Share: {},
    FirebaseAuthentication: {
      skipNativeAuth: true,
      providers: ['google.com'],
    },
  },
};

export default config;
