import { applied, merge, type Task } from './tasks.ts';

/**
 * Everything about the tasks on this phone, including deleted ones, which other phones still have to
 * hear about. [cursor] says how far the changes of the server are known, and [unsent] lists the tasks
 * the server doesn't have yet.
 */
export type Data = { tasks: Task[]; cursor: number; unsent: number[] };

export type SyncReply = { cursor: number; tasks: Task[]; more: boolean; reset: boolean };

export const NO_DATA: Data = { tasks: [], cursor: 0, unsent: [] };

const MOST_AT_ONCE = 1_000;

/** [data] after the user changed something. */
export const withChanges = (data: Data, changed: Task[], now: number): Data => ({
  ...data,
  tasks: applied(data.tasks, changed, now),
  unsent: [...new Set([...data.unsent, ...changed.map((task) => task.id)])],
});

/** The same tasks for another account or server that has none of them. */
export const allUnsent = (data: Data): Data => ({ tasks: data.tasks, cursor: 0, unsent: data.tasks.map((task) => task.id) });

export function nextBatch(data: Data): Task[] {
  const ids = new Set(data.unsent.slice(0, MOST_AT_ONCE));
  return data.tasks.filter((task) => ids.has(task.id));
}

/** [data] after the server has got [sent] and gave [reply]. Tasks changed meanwhile are sent again. */
export function received(data: Data, sent: Task[], reply: SyncReply): Data {
  if (reply.reset) return allUnsent(data);
  const versions = new Map(sent.map((task) => [task.id, task.updated_at]));
  const now = new Map(data.tasks.map((task) => [task.id, task.updated_at]));
  const merged = merge(data.tasks, reply.tasks);
  return {
    tasks: JSON.stringify(merged) === JSON.stringify(data.tasks) ? data.tasks : merged,
    cursor: reply.cursor,
    unsent: data.unsent.filter((id) => now.has(id) && versions.get(id) !== now.get(id)),
  };
}

/** Gemini API keys and when they were last changed; 0 for keys that were never online. */
export type ApiKeys = { keys: string[]; changed_at: number };

/** The newest change wins, but keys that were never online are added instead of lost. */
export function mergeKeys(local: ApiKeys, remote: ApiKeys | null, now: number): ApiKeys {
  if (local.changed_at > 0) return remote && remote.changed_at > local.changed_at ? remote : local;
  if (!remote) return local.keys.length === 0 ? local : { ...local, changed_at: now };
  if (local.keys.every((key) => remote.keys.includes(key))) return remote;
  return { keys: [...new Set([...remote.keys, ...local.keys])], changed_at: Math.max(now, remote.changed_at + 1) };
}
