import * as SecureStore from 'expo-secure-store';
import Storage from 'expo-sqlite/kv-store';

import { MODELS, type AiOptions } from './logic/api.ts';
import { today } from './logic/dates.ts';
import { addUsage, type Usage } from './logic/stats.ts';
import { NO_DATA, withChanges, type ApiKeys, type Data } from './logic/sync.ts';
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

/** Told when the tasks change, also from a reminder while the app is closed or in the background. */
const listeners = new Set<(data: Data) => void>();

export const taskStore = {
  load: () => read<Data>('tasks', NO_DATA),
  save(data: Data) {
    write('tasks', data);
    listeners.forEach((tell) => tell(data));
  },
  /** Saves [changed] with the time of the change. */
  change(changed: Task[]) {
    taskStore.save(withChanges(taskStore.load(), changed, Date.now()));
  },
  onChange(tell: (data: Data) => void) {
    listeners.add(tell);
    return () => void listeners.delete(tell);
  },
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
  get sawWelcome() {
    return read('sawWelcome', false);
  },
  set sawWelcome(saw: boolean) {
    write('sawWelcome', saw);
  },
  get skippedLogin() {
    return read('skippedLogin', false);
  },
  set skippedLogin(skipped: boolean) {
    write('skippedLogin', skipped);
  },
};

export const NORMAL_TEXT = 13;
export const TEXT_SIZES = [10, 18];

export type Settings = { theme: Theme; textSize: number; apiKeys: ApiKeys; ai: AiOptions; phoneSpeech: boolean };

type SavedSettings = Omit<Settings, 'apiKeys'>;

/** Every account has its own API keys, and so has the app while nobody is logged in. */
const ownerOf = (email: string | null) => email ?? '';

export const settingsStore = {
  load(email: string | null): Settings {
    const saved = read<SavedSettings>('settings', {
      theme: 'DARK', textSize: NORMAL_TEXT, ai: { model: null, accurate: false }, phoneSpeech: false,
    });
    // A model that a later version no longer offers falls back to automatic.
    const model = MODELS.includes(saved.ai.model ?? '') ? saved.ai.model : null;
    const apiKeys = readSecret<ApiKeys>('apiKeys')[ownerOf(email)] ?? { keys: [], changed_at: 0 };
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

/** What Gemini was used for on this phone, separately for every account. */
export const usageStore = {
  load: (email: string | null) => read<Usage>(`usage:${ownerOf(email)}`, {}),
  add: (email: string | null, requests: number, tokens: number) =>
    write(`usage:${ownerOf(email)}`, addUsage(usageStore.load(email), today(), requests, tokens)),
  delete: (email: string) => Storage.removeItemSync(`usage:${ownerOf(email)}`),
};
