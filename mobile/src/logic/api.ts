import { localText } from './dates.ts';
import { mergeKeys, type ApiKeys, type SyncReply } from './sync.ts';
import { EMPTY, type ParsedTask, type Task } from './tasks.ts';

const URL = process.env.EXPO_PUBLIC_API_URL ?? '';

/** An error with a message for the user and a code from the backend. */
export class ApiError extends Error {
  code: string;

  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

const sessionExpired = () => new ApiError('session_expired', 'Log in again to keep your tasks synced.');

async function call(method: string, path: string, body?: object, token?: string, timeout = 30_000) {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), timeout);
  try {
    const reply = await fetch(URL + path, {
      method,
      signal: abort.signal,
      headers: {
        ...(body && { 'Content-Type': 'application/json' }),
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: body && JSON.stringify(body),
    });
    if (reply.status === 204) return null;
    const data = await reply.json().catch(() => null);
    if (reply.ok && data) return data;
    throw new ApiError(
      data?.code ?? 'failed',
      data?.message ?? "The server isn't available right now. Try again later.",
    );
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError('offline', "You're offline. Check your internet connection.");
  } finally {
    clearTimeout(timer);
  }
}

type Session = { email: string; access_token: string; refresh_token: string; expires_in: number };

/** One account's session. Its calls run one after another, because each refresh token works once. */
export class Cloud {
  private refreshToken: string | null;
  private onRefreshToken: (token: string | null) => void;
  private accessToken = '';
  private expiresAt = 0;
  private last: Promise<unknown> = Promise.resolve();

  constructor(refreshToken: string | null, onRefreshToken: (token: string | null) => void) {
    this.refreshToken = refreshToken;
    this.onRefreshToken = onRefreshToken;
  }

  /** The address of the account, as the server writes it. */
  email = '';

  /** False if the user must first enter the code sent to the email address. */
  signUp = (email: string, password: string) =>
    this.next(async () => {
      const { session } = await call('POST', '/auth/signup', { email, password });
      if (session) this.start(session);
      return session !== null;
    });

  logIn = (email: string, password: string) => this.open('/auth/login', { email, password });

  /** The nonce proves that Google made the token for this login. */
  logInWithGoogle = (id_token: string, nonce: string) => this.open('/auth/google', { id_token, nonce });

  /** The password shows that the code is entered by the person who signed up. */
  confirmEmail = (email: string, password: string, code: string) =>
    this.open('/auth/confirm', { email, password, code });

  resetPassword = (email: string, code: string, password: string) =>
    this.open('/auth/reset', { email, code, password });

  /** The server sends a code, but never tells whether the account exists. */
  sendCode = (email: string, purpose: 'signup' | 'recovery') =>
    this.next(() => call('POST', '/auth/code', { email, purpose }));

  /** Ends the session on this phone, even when the server can't be reached. */
  logOut = () =>
    this.next(async () => {
      const refresh_token = this.refreshToken;
      this.end();
      if (refresh_token) await call('POST', '/auth/logout', { refresh_token }).catch(() => {});
    });

  /** Deletes the account and all its tasks for good. */
  deleteAccount = () =>
    this.next(async () => {
      await this.withToken((token) => call('DELETE', '/users/me', undefined, token));
      this.end();
    });

  /** Sends changed tasks and returns what else changed since the last cursor. */
  sync = (cursor: number, tasks: Task[]): Promise<SyncReply> =>
    this.next(() => this.withToken((token) => call('POST', '/tasks/sync', { cursor, tasks }, token)));

  /** Combines the API keys of this phone with those online, which are stored encrypted. */
  syncKeys = (local: ApiKeys, now = Date.now()): Promise<ApiKeys> =>
    this.next(() =>
      this.withToken(async (token) => {
        const { saved } = await call('GET', '/users/me/api-keys', undefined, token);
        const merged = mergeKeys(local, saved, now);
        if (merged.changed_at > (saved?.changed_at ?? 0)) await call('PUT', '/users/me/api-keys', merged, token);
        return merged;
      }),
    );

  private open = (path: string, body: object) => this.next(async () => this.start(await call('POST', path, body)));

  private next<T>(work: () => Promise<T>): Promise<T> {
    const result = this.last.then(work, work);
    this.last = result.catch(() => {});
    return result;
  }

  private async withToken<T>(work: (token: string) => Promise<T>): Promise<T> {
    try {
      return await work(await this.token());
    } catch (e) {
      if (e instanceof ApiError && e.code === 'token_expired') this.expiresAt = 0;
      throw e;
    }
  }

  private async token(): Promise<string> {
    if (Date.now() < this.expiresAt) return this.accessToken;
    if (!this.refreshToken) throw sessionExpired();
    try {
      this.start(await call('POST', '/auth/refresh', { refresh_token: this.refreshToken }));
    } catch (e) {
      if (e instanceof ApiError && e.code === 'session_expired') this.setRefreshToken(null);
      throw e;
    }
    return this.accessToken;
  }

  private start(session: Session) {
    this.email = session.email;
    this.accessToken = session.access_token;
    // Renewed a minute early, so it can't run out during a request.
    this.expiresAt = Date.now() + (session.expires_in - 60) * 1000;
    this.setRefreshToken(session.refresh_token);
  }

  private end() {
    this.accessToken = '';
    this.expiresAt = 0;
    this.setRefreshToken(null);
  }

  private setRefreshToken(token: string | null) {
    this.refreshToken = token;
    this.onRefreshToken(token);
  }
}

export const MODELS = ['gemini-3.5-flash-lite', 'gemini-3.6-flash', 'gemini-3.1-flash-lite'];

export type AiOptions = { model: string | null; accurate: boolean };

type AiReply = { tasks: Omit<ParsedTask, 'heard'>[]; heard: string; requests: number; tokens: number };

/**
 * Input is typed text, or a recording as base64. "Tomorrow" counts from [saidAt], existing [groups]
 * are used again if they fit, and a task may belong to one of the [open] ones.
 */
export async function createTasks(
  keys: string[], input: { text: string } | { audio: string }, options: AiOptions, groups: string[], open: Task[],
  saidAt = Date.now(),
): Promise<{ tasks: ParsedTask[]; requests: number; tokens: number }> {
  const reply: AiReply = await call('POST', '/ai/tasks', {
    keys, ...input, ...options, now: localText(saidAt), groups: groups.slice(0, 500),
    open: open.slice(-5_000).map(({ id, title }) => ({ id, title })),
  }, undefined, 90_000);
  const tasks = reply.tasks.map((task) => ({ ...EMPTY, ...task, heard: reply.heard }));
  return { tasks, requests: reply.requests, tokens: reply.tokens };
}

/** True or false if Gemini accepts or rejects the key, null if that can't be told right now. */
export const isKeyValid = (key: string): Promise<boolean | null> =>
  call('POST', '/ai/key', { key }).then((reply) => reply.valid, () => null);

/** What to show for an error. Expo puts technical text in front of the messages of the phone's own code. */
export const messageOf = (error: unknown): string => (error as Error).message.split('Caused by: ').at(-1)!;
