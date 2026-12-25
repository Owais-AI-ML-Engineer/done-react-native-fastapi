import type { ExpoConfig } from 'expo/config';

// The test app can be installed next to the real one and may talk to a backend on this computer.
const test = process.env.DONE_TEST === '1';

const config: ExpoConfig = {
  name: test ? 'Done Test' : 'Done',
  slug: 'done',
  version: process.env.DONE_VERSION ?? '2.0.0',
  orientation: 'default',
  icon: './assets/icon.png',
  userInterfaceStyle: 'automatic',
  backgroundColor: '#181818',
  platforms: ['android'],
  android: {
    package: test ? 'app.donetasks.mobile.test' : 'app.donetasks.mobile',
    versionCode: Number(process.env.DONE_VERSION_CODE ?? 10),
    allowBackup: false,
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
