import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';

import { ApiError, Cloud, createTasks, isKeyValid, messageOf } from '../src/logic/api.ts';

type Call = { path: string; token?: string; body: any };
let calls: Call[];
let answers: Record<string, [number, unknown]>;
let refreshes: number;

const session = (n: number, expires_in = 3600) => ({ email: 'a@test.com', access_token: `access${n}`, refresh_token: `refresh${n}`, expires_in });

beforeEach(() => {
  calls = [];
  answers = {};
  refreshes = 0;
  globalThis.fetch = (async (path: string, init: any) => {
    calls.push({ path, token: init.headers.Authorization, body: init.body && JSON.parse(init.body) });
    const [status, data] =
      answers[path] ?? (path === '/auth/refresh' ? [200, session(++refreshes)] : [200, { cursor: 0, tasks: [], more: false, reset: false }]);
    return new Response(status === 204 ? null : JSON.stringify(data), { status });
  }) as typeof fetch;
});

test('two syncs at once use a refresh token only once', async () => {
  const saved: (string | null)[] = [];
  const cloud = new Cloud('old', (token) => saved.push(token));
  await Promise.all([cloud.sync(0, []), cloud.sync(0, [])]);
  assert.deepEqual(calls.map((c) => c.path), ['/auth/refresh', '/tasks/sync', '/tasks/sync']);
  assert.deepEqual(saved, ['refresh1']);
  assert.equal(calls[1].token, 'Bearer access1');
});

test('an ended session asks for a login and is forgotten', async () => {
  answers['/auth/refresh'] = [401, { code: 'session_expired', message: 'Log in again.' }];
  const saved: (string | null)[] = [];
  const cloud = new Cloud('old', (token) => saved.push(token));
  await assert.rejects(cloud.sync(0, []), { message: 'Log in again.' });
  assert.deepEqual(saved, [null]);
});

test('being offline keeps the session', async () => {
  globalThis.fetch = async () => { throw new TypeError('Network request failed'); };
  const saved: (string | null)[] = [];
  await assert.rejects(new Cloud('old', (t) => saved.push(t)).sync(0, []), (e: ApiError) => e.code === 'offline');
  assert.deepEqual(saved, []);
});

test('a refused access token is replaced next time', async () => {
  const cloud = new Cloud('old', () => {});
  answers['/tasks/sync'] = [401, { code: 'token_expired', message: 'x' }];
  await assert.rejects(cloud.sync(0, []));
  delete answers['/tasks/sync'];
  await cloud.sync(0, []);
  assert.equal(calls.at(-1)!.token, 'Bearer access2');
});

test('sign up without a session needs the code', async () => {
  answers['/auth/signup'] = [200, { session: null }];
  assert.equal(await new Cloud(null, () => {}).signUp('a@test.com', 'secret123'), false);
});

test('API keys that were never online are added to those of the account', async () => {
  answers['/users/me/api-keys'] = [200, { saved: { keys: ['a'], changed_at: 5 } }];
  const keys = await new Cloud('old', () => {}).syncKeys({ keys: ['b'], changed_at: 0 }, 9);
  assert.deepEqual(keys, { keys: ['a', 'b'], changed_at: 9 });
  assert.deepEqual(calls.at(-1)!.body, keys);
});

test('logging out works offline', async () => {
  globalThis.fetch = async () => { throw new TypeError('no'); };
  const saved: (string | null)[] = [];
  await new Cloud('old', (t) => saved.push(t)).logOut();
  assert.deepEqual(saved, [null]);
});

test('AI errors can be read, and an unreachable key check is unknown', async () => {
  answers['/ai/tasks'] = [502, { code: 'gemini', message: "I didn't hear a task. Try again." }];
  await assert.rejects(createTasks(['k'], { text: 'x' }, { model: null, accurate: false }, [], []), /didn't hear/);
  answers['/ai/key'] = [500, {}];
  assert.equal(await isKeyValid('k'), null);
});

test('technical text is left out of error messages', () => {
  const error = new Error("Call to function 'DonePhone.x' has been rejected.\n→ Caused by: Google login was cancelled.");
  assert.equal(messageOf(error), 'Google login was cancelled.');
  assert.equal(messageOf(new Error('Wrong email or password.')), 'Wrong email or password.');
});
