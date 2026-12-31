import type { ExpoConfig } from 'expo/config';

// The test app can be installed next to the real one and may talk to a backend on this computer.
const test = process.env.DONE_TEST === '1';

const config: ExpoConfig = {
  // Its own name and id, so that it never replaces the Kotlin app.
  name: test ? 'Done React Test' : 'Done React',
  slug: 'done-react',
  version: process.env.DONE_VERSION ?? '2.10.2',
  orientation: 'default',
  icon: './assets/icon.png',
  userInterfaceStyle: 'automatic',
  backgroundColor: '#181818',
  platforms: ['android'],
  android: {
    package: test ? 'app.donetasks.react.test' : 'app.donetasks.react',
    versionCode: Number(process.env.DONE_VERSION_CODE ?? 2),
    allowBackup: false,
    // Reminders come at the exact minute.
    permissions: ['android.permission.USE_EXACT_ALARM', 'android.permission.SCHEDULE_EXACT_ALARM'],
    adaptiveIcon: {
      foregroundImage: './assets/icon-foreground.png',
      backgroundImage: './assets/icon-background.png',
    },
  },
  plugins: [
    ['expo-audio', { microphonePermission: false }],
    ['expo-secure-store', { configureAndroidBackup: false }],
    './plugins/shortPaths.js',
    ...(test ? [] : ['./plugins/releaseSigning.js']),
    'expo-sqlite',
    'expo-background-task',
    ['expo-notifications', { icon: './assets/icon-notification.png' }],
    ['expo-splash-screen', { backgroundColor: '#181818', image: './assets/icon-foreground.png', imageWidth: 200 }],
    ['expo-build-properties', {
      android: { minSdkVersion: 26, usesCleartextTraffic: process.env.DONE_HTTP === '1' },
    }],
  ],
};

export default config;
