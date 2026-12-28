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
