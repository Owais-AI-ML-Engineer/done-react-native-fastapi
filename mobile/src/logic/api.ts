import type { ParsedTask, Task } from './tasks.ts';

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

type Session = { access_token: string; refresh_token: string; expires_in: number };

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

  /** False if the user must first enter the code sent to the email address. */
  signUp = (email: string, password: string) =>
    this.next(async () => {
      const { session } = await call('POST', '/auth/signup', { email, password });
      if (session) this.start(session);
      return session !== null;
    });

  logIn = (email: string, password: string) =>
    this.next(async () => this.start(await call('POST', '/auth/login', { email, password })));

  /** The nonce proves that Google made the token for this login. */
  logInWithGoogle = (id_token: string, nonce: string) =>
    this.next(async () => this.start(await call('POST', '/auth/google', { id_token, nonce })));

  confirmEmail = (email: string, code: string) => this.next(() => this.verify('signup', email, code));

  resendConfirmation = (email: string) => this.next(() => call('POST', '/auth/resend', { email }));

  /** The backend sends a code, but never tells whether the account exists. */
  sendResetCode = (email: string) =>
    this.next(async () => {
      this.accessToken = '';
      await call('POST', '/auth/recover', { email });
    });

  resetPassword = (email: string, code: string, password: string) =>
    this.next(async () => {
      // The code works once, so it isn't sent again if only the new password was refused.
      if (!this.accessToken) await this.verify('recovery', email, code);
      await call('PUT', '/auth/password', { password }, this.accessToken);
    });

  /** Ends the session on this phone, even when the server can't be reached. */
  logOut = () =>
    this.next(async () => {
      try {
        if (this.refreshToken) await call('POST', '/auth/logout', undefined, await this.token());
      } catch {}
      this.end();
    });

  /** Deletes the account and all its tasks for good. */
  deleteAccount = () =>
    this.next(async () => {
      await this.withToken((token) => call('DELETE', '/account', undefined, token));
      this.end();
    });

  /** Saves what the server lacks and returns everything it has. */
  sync = (tasks: Task[]): Promise<Task[]> =>
    this.next(() =>
      this.withToken(async (token) => (await call('POST', '/tasks/sync', { tasks }, token)).tasks),
    );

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

  private async verify(type: string, email: string, token: string) {
    this.start(await call('POST', '/auth/verify', { type, email, token }));
  }

  private start(session: Session) {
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

/** Input is typed text, or a recording as base64. */
export const createTask = (
  keys: string[], input: { text: string } | { audio: string }, options: AiOptions,
): Promise<ParsedTask> =>
  call('POST', '/ai/task', { keys, ...input, ...options }, undefined, 60_000);

/** True or false if Gemini accepts or rejects the key, null if that can't be told right now. */
export const isKeyValid = (key: string): Promise<boolean | null> =>
  call('POST', '/ai/key', { key }).then((reply) => reply.valid, () => null);

/** What to show for an error. Expo puts technical text in front of the messages of the phone's own code. */
export const messageOf = (error: unknown): string => (error as Error).message.split('Caused by: ').at(-1)!;
