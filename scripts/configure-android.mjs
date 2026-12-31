import fs from 'node:fs';
import path from 'node:path';

/**
 * Ensures the Capacitor Android manifest always retains required WebRTC permissions
 * and optional hardware declarations after `npx cap add android` / `npx cap sync android`.
 */
const manifestPath = path.resolve('android/app/src/main/AndroidManifest.xml');

const REQUIRED_PERMISSIONS = [
  'android.permission.INTERNET',
  'android.permission.ACCESS_NETWORK_STATE',
  'android.permission.CAMERA',
  'android.permission.RECORD_AUDIO',
  'android.permission.MODIFY_AUDIO_SETTINGS',
  'android.permission.BLUETOOTH_CONNECT',
];

const OPTIONAL_FEATURES = [
  'android.hardware.camera',
  'android.hardware.camera.autofocus',
  'android.hardware.microphone',
];

if (!fs.existsSync(manifestPath)) {
  console.error(`[configure-android] Missing ${manifestPath}. Run "npx cap add android" first.`);
  process.exit(1);
}

let xml = fs.readFileSync(manifestPath, 'utf8');

for (const perm of REQUIRED_PERMISSIONS) {
  if (!xml.includes(`android:name="${perm}"`)) {
    xml = xml.replace(
      /<application\b/,
      `    <uses-permission android:name="${perm}" />\n\n    <application`
    );
  }
}

for (const feat of OPTIONAL_FEATURES) {
  if (!xml.includes(`android:name="${feat}"`)) {
    xml = xml.replace(
      /<application\b/,
      `    <uses-feature android:name="${feat}" android:required="false" />\n\n    <application`
    );
  }
}

if (!xml.includes('android:supportsRtl="true"')) {
  xml = xml.replace(/<application\b/, '<application android:supportsRtl="true"');
}

fs.writeFileSync(manifestPath, xml, 'utf8');
console.log('[configure-android] Verified WebRTC permissions and features in AndroidManifest.xml');

// Enable Google Sign-In dependencies for @capacitor-firebase/authentication
const variablesPath = path.resolve('android/variables.gradle');
if (fs.existsSync(variablesPath)) {
  let vars = fs.readFileSync(variablesPath, 'utf8');
  if (!vars.includes('rgcfaIncludeGoogle')) {
    vars = vars.replace(/\bext\s*\{/, 'ext {\n    rgcfaIncludeGoogle = true');
    fs.writeFileSync(variablesPath, vars, 'utf8');
    console.log('[configure-android] Enabled rgcfaIncludeGoogle = true in android/variables.gradle');
  } else if (/rgcfaIncludeGoogle\s*=\s*false/.test(vars)) {
    vars = vars.replace(/rgcfaIncludeGoogle\s*=\s*false/, 'rgcfaIncludeGoogle = true');
    fs.writeFileSync(variablesPath, vars, 'utf8');
    console.log('[configure-android] Switched rgcfaIncludeGoogle to true in android/variables.gradle');
  }
}

const googleServicesPath = path.resolve('android/app/google-services.json');
if (fs.existsSync(googleServicesPath)) {
  console.log('[configure-android] Verified android/app/google-services.json is present');
  const assetsDir = path.resolve('android/app/src/main/assets');
  fs.mkdirSync(assetsDir, { recursive: true });
  fs.copyFileSync(googleServicesPath, path.join(assetsDir, 'hummi-firebase.json'));
  console.log('[configure-android] Copied google-services.json fallback to assets/hummi-firebase.json');
} else {
  console.warn('[configure-android] WARNING: android/app/google-services.json is missing — native Google Sign-In requires it.');
}
