import * as BackgroundTask from 'expo-background-task';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';

import { isNewer } from './logic/version.ts';
import { notifiedVersion } from './storage.ts';

const RELEASES = process.env.EXPO_PUBLIC_RELEASES;
const JOB = 'look-for-update';
const NOTICE = 'update';

export const VERSION = Constants.expoConfig!.version!;

export type Release = { version: string; notes: string };

/** The newest release on GitHub; null when it can't be reached. */
export async function latestRelease(): Promise<Release | null> {
  try {
    const reply = await fetch(`https://api.github.com/repos/${RELEASES}/releases/latest`, { cache: 'no-store' });
    if (!reply.ok) return null;
    const release = await reply.json();
    return { version: release.tag_name.replace(/^v/, ''), notes: (release.body ?? '').trim() };
  } catch {
    return null;
  }
}

export const isNew = (release: Release | null): release is Release =>
  release !== null && isNewer(release.version, VERSION);

export const downloadUrl = (version: string) =>
  `https://github.com/${RELEASES}/releases/download/v${version}/Done.apk`;

// Looks for a new version a few times a day, also while the app is closed.
TaskManager.defineTask(JOB, async () => {
  const release = await latestRelease();
  if (!release) return BackgroundTask.BackgroundTaskResult.Failed;
  if (isNew(release)) await notifyOnce(release.version);
  return BackgroundTask.BackgroundTaskResult.Success;
});

/** One notification for each version, so that it never nags. */
async function notifyOnce(version: string) {
  const { granted } = await Notifications.getPermissionsAsync();
  if (!granted || notifiedVersion.get() === version) return;
  await Notifications.scheduleNotificationAsync({
    identifier: NOTICE,
    content: { title: 'Update available', body: `Done ${version} is ready. Tap to update.` },
    trigger: { channelId: 'updates' },
  });
  notifiedVersion.set(version);
}

export async function startUpdateNotices() {
  await Notifications.setNotificationChannelAsync('updates', {
    name: 'App updates', importance: Notifications.AndroidImportance.DEFAULT,
  });
  // Android shows this question by itself only until the user has answered it.
  await Notifications.requestPermissionsAsync();
  await BackgroundTask.registerTaskAsync(JOB, { minimumInterval: 6 * 60 });
}

/** The app shows the update itself while it is open. */
export const removeUpdateNotice = () => Notifications.dismissNotificationAsync(NOTICE).catch(() => {});
