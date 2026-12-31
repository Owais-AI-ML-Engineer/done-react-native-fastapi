import { dayOf } from './dates.ts';
import { isReadable } from './reminders.ts';
import { CATEGORIES, REPEATS, type Category, type Repeat, type Task } from './tasks.ts';

const DAY = 86_400_000;

/** A file with all [tasks], but never with API keys or the account. The Kotlin app can read it too. */
export const copyOf = (tasks: Task[]) =>
  JSON.stringify({
    app: 'Done',
    tasks: tasks.filter((t) => !t.deleted).map((t) => ({
      id: t.id, title: t.title, description: t.description, category: t.category,
      ...(t.completed_at !== null && { completedAt: t.completed_at }),
      updatedAt: t.updated_at, deleted: false, group: t.group, repeat: t.repeat, dueOn: t.due_on, remind: t.remind,
    })),
  }, null, 1);

const text = (value: unknown, most: number) => (typeof value === 'string' ? value.slice(0, most) : '');

/**
 * The tasks in the file that are no longer in [tasks], or null if it isn't a copy from Done.
 * Anything could be in a file, so values that Done can't show are left out.
 */
export function missingFrom(tasks: Task[], file: string, now: number): Task[] | null {
  let saved: any;
  try {
    saved = JSON.parse(file);
  } catch {
    return null;
  }
  if (saved?.app !== 'Done' || !Array.isArray(saved.tasks)) return null;
  const isMoment = (value: unknown): value is number =>
    Number.isInteger(value) && (value as number) >= 1 && (value as number) <= now + DAY;
  const seen = new Set(tasks.filter((t) => !t.deleted).map((t) => t.id));
  const missing: Task[] = [];
  for (const t of saved.tasks) {
    if (typeof t?.title !== 'string' || typeof t.description !== 'string' || !CATEGORIES.includes(t.category)) return null;
    const done = t.completedAt ?? null;
    if (t.deleted === true || !t.title.trim() || !isMoment(t.id) || seen.has(t.id) || (done !== null && !isMoment(done))) continue;
    seen.add(t.id);
    const repeat: Repeat = REPEATS.includes(t.repeat) ? t.repeat : 'NEVER';
    const due = Number.isInteger(t.dueOn) ? Math.min(Math.max(t.dueOn, 0), dayOf(now) + 7) : 0;
    const remind = text(t.remind, 20);
    missing.push({
      id: t.id, title: text(t.title, 1_000), description: text(t.description, 20_000), category: t.category as Category,
      group: text(t.group, 200), repeat, due_on: repeat === 'NEVER' ? 0 : due,
      remind: remind && isReadable(remind, repeat) ? remind : '',
      completed_at: done, updated_at: isMoment(t.updatedAt) ? t.updatedAt : (done ?? t.id), deleted: false,
    });
  }
  return missing;
}
