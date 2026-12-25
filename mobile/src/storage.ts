import * as SecureStore from 'expo-secure-store';
import Storage from 'expo-sqlite/kv-store';

import DonePhone from '../modules/done-phone';
import { MODELS, type AiOptions } from './logic/api.ts';
import type { Task } from './logic/tasks.ts';
import type { Theme } from './ui/theme.ts';

function read<T>(key: string, missing: T): T {
  const text = Storage.getItemSync(key);
  return text === null ? missing : JSON.parse(text);
}

const write = (key: string, value: unknown) => Storage.setItemSync(key, JSON.stringify(value));

/** Logins and API keys are encrypted with a key that never leaves the Android Keystore. */
function readSecret<T>(key: string): Record<string, T> {
  const text = SecureStore.getItem(key);
  return text === null ? {} : JSON.parse(text);
}

function writeSecret<T>(key: string, owner: string, value: T | null) {
  const all = readSecret<T>(key);
  if (value === null) delete all[owner];
  else all[owner] = value;
  SecureStore.setItem(key, JSON.stringify(all));
}

export const taskStore = {
  load: () => read<Task[]>('tasks', []),
  save: (tasks: Task[]) => write('tasks', tasks),
};

export const accountStore = {
  /** Whose tasks are on this phone; stays set when the session expires. */
  get email() {
    return read<string | null>('email', null);
  },
  set email(email: string | null) {
    write('email', email);
  },
  /** Accounts that can be opened without a password. */
  get savedAccounts() {
    return Object.keys(readSecret<string>('sessions')).sort();
  },
  refreshToken: (email: string) => readSecret<string>('sessions')[email] ?? null,
  setRefreshToken: (email: string, token: string | null) => writeSecret('sessions', email, token),
  get skippedLogin() {
    return read('skippedLogin', false);
  },
  set skippedLogin(skipped: boolean) {
    write('skippedLogin', skipped);
  },
};

export type Settings = { theme: Theme; apiKeys: string[]; ai: AiOptions; phoneSpeech: boolean };

type SavedSettings = Omit<Settings, 'apiKeys'>;

/** Every account has its own API keys, and so has the app while nobody is logged in. */
const ownerOf = (email: string | null) => email ?? '';

export const settingsStore = {
  load(email: string | null): Settings {
    const saved = read<SavedSettings>('settings', {
      theme: 'DARK', ai: { model: null, accurate: false }, phoneSpeech: false,
    });
    // A model that a later version no longer offers falls back to automatic.
    const model = MODELS.includes(saved.ai.model ?? '') ? saved.ai.model : null;
    const apiKeys = readSecret<string[]>('apiKeys')[ownerOf(email)] ?? [];
    return { ...saved, ai: { ...saved.ai, model }, apiKeys };
  },
  save({ apiKeys, ...rest }: Settings, email: string | null) {
    write('settings', rest);
    writeSecret('apiKeys', ownerOf(email), apiKeys);
  },
  deleteKeysOf: (email: string) => writeSecret('apiKeys', email, null),
};

/** The photo is a small square JPEG as base64. */
export type Profile = { name: string; photo: string | null };

export const NO_PROFILE: Profile = { name: '', photo: null };

/** Every account has its own name and photo, kept on this phone. */
export const profileStore = {
  load: (email: string) => read<Profile>(`profile:${email}`, NO_PROFILE),
  save: (email: string, profile: Profile) => write(`profile:${email}`, profile),
  delete: (email: string) => Storage.removeItemSync(`profile:${email}`),
};

export const notifiedVersion = {
  get: () => read<string | null>('notifiedVersion', null),
  set: (version: string) => write('notifiedVersion', version),
};

/** Takes over everything that Done 1.x saved, once. The old copy is removed only after that worked. */
export function moveFromOldApp() {
  const old = DonePhone.readOldApp();
  if (!old) return;
  const { account, tasks, settings, profile, updates } = old;

  if (tasks.tasks) {
    taskStore.save(
      JSON.parse(tasks.tasks).map((t: any): Task => ({
        id: t.id,
        title: t.title,
        description: t.description,
        category: t.category,
        completed_at: t.completedAt ?? null,
        updated_at: t.updatedAt ?? t.completedAt ?? t.id,
        deleted: t.deleted ?? false,
      })),
    );
  }

  if (account.email) accountStore.email = account.email;
  if (account.skippedLogin) accountStore.skippedLogin = true;
  for (const [key, token] of Object.entries(account)) {
    if (key.startsWith('refreshToken:') && token) accountStore.setRefreshToken(key.slice(13), token);
  }

  if (Object.keys(settings).length > 0) {
    write('settings', {
      theme: settings.theme ?? (settings.dark === false ? 'LIGHT' : 'DARK'),
      ai: { model: settings.model ?? null, accurate: settings.accurate ?? false },
      phoneSpeech: settings.phoneSpeech ?? false,
    } satisfies SavedSettings);
  }
  for (const [key, keys] of Object.entries(settings)) {
    if (key.startsWith('apiKeys') && keys) {
      writeSecret('apiKeys', key.slice(8), keys.split('\n').filter((k: string) => k !== ''));
    }
  }

  const emails = new Set(Object.keys(profile).map((key) => key.slice(key.indexOf(':') + 1)));
  for (const email of emails) {
    profileStore.save(email, { name: profile[`name:${email}`] ?? '', photo: profile[`photo:${email}`] ?? null });
  }
  if (updates.notified) notifiedVersion.set(updates.notified);

  DonePhone.clearOldApp();
}
