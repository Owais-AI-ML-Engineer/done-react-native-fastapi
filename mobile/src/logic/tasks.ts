import { dayOf, WEEKDAYS, weekdayOf } from './dates.ts';

export const CATEGORIES = [
  'IMPORTANT_URGENT',
  'NOT_IMPORTANT_URGENT',
  'IMPORTANT_NOT_URGENT',
  'NOT_IMPORTANT_NOT_URGENT',
] as const;

export type Category = (typeof CATEGORIES)[number];

export const CATEGORY_LABEL: Record<Category, string> = {
  IMPORTANT_URGENT: 'Important / Urgent',
  NOT_IMPORTANT_URGENT: 'Not important / Urgent',
  IMPORTANT_NOT_URGENT: 'Important / Not urgent',
  NOT_IMPORTANT_NOT_URGENT: 'Not important / Not urgent',
};

export function categoryOf(important: boolean, urgent: boolean): Category {
  if (important) return urgent ? 'IMPORTANT_URGENT' : 'IMPORTANT_NOT_URGENT';
  return urgent ? 'NOT_IMPORTANT_URGENT' : 'NOT_IMPORTANT_NOT_URGENT';
}

export const byCategory = (a: { category: Category }, b: { category: Category }) =>
  CATEGORIES.indexOf(a.category) - CATEGORIES.indexOf(b.category);

const DAY_REPEATS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'] as const;

/** WEEKLY isn't tied to a weekday; it counts from the last time. */
export const REPEATS = ['NEVER', 'DAILY', 'WEEKLY', ...DAY_REPEATS] as const;

export type Repeat = (typeof REPEATS)[number];

/** The weekday of a repeat, or null. */
export function repeatDay(repeat: Repeat): number | null {
  const day = (DAY_REPEATS as readonly string[]).indexOf(repeat);
  return day < 0 ? null : day;
}

export const repeatOn = (weekday: number): Repeat => DAY_REPEATS[weekday];

export function repeatLabel(repeat: Repeat): string {
  const day = repeatDay(repeat);
  if (day !== null) return `Every ${WEEKDAYS[day]}`;
  return repeat === 'NEVER' ? 'Never' : repeat === 'DAILY' ? 'Every day' : 'Every week';
}

/** The first due day from [day] on; 0 for a task that is done once. */
export function dueFrom(repeat: Repeat, day: number): number {
  if (repeat === 'NEVER') return 0;
  const weekday = repeatDay(repeat);
  return weekday === null ? day : day + ((weekday - weekdayOf(day) + 7) % 7);
}

/** The next due day after it was done on [day]. */
export const dueAfter = (repeat: Repeat, day: number) => dueFrom(repeat, day + (repeat === 'WEEKLY' ? 7 : 1));

/**
 * The same fields as in the database. The id is the creation time, and completed_at is null while
 * the task is still open. The group is a topic such as "Bike", or empty.
 * A repeating task stays open; it is hidden until the day due_on, and every completion adds a
 * finished copy. For remind see [remindFor].
 * A deleted task is kept without its text, so that other phones delete it too.
 */
export type Task = {
  id: number;
  title: string;
  description: string;
  category: Category;
  group: string;
  repeat: Repeat;
  due_on: number;
  remind: string;
  completed_at: number | null;
  updated_at: number;
  deleted: boolean;
};

/** A task to review. */
export type ParsedTask = {
  title: string;
  description: string;
  /** Null when it was not clearly stated. */
  category: Category | null;
  group: string;
  repeat: Repeat;
  remind: string;
  /** The open task that this could be added to, as these points. */
  add_to: number | null;
  points: string;
  /** The spoken words, or empty if the task was typed. */
  heard: string;
};

export const EMPTY: ParsedTask = {
  title: '', description: '', category: null, group: '', repeat: 'NEVER', remind: '', add_to: null, points: '', heard: '',
};

export const taskFrom = (id: number, parsed: ParsedTask, day: number): Task => ({
  id, title: parsed.title, description: parsed.description, category: parsed.category!, group: parsed.group,
  repeat: parsed.repeat, due_on: dueFrom(parsed.repeat, day), remind: parsed.remind,
  completed_at: null, updated_at: id, deleted: false,
});

/** Done for now, or not due for the first time yet. */
export const isWaiting = (task: Task, day: number) => task.completed_at === null && task.due_on > day;

/** Both copies combined; of a task that is in both, the newest change is kept. */
export function merge(local: Task[], remote: Task[]): Task[] {
  const newest = new Map<number, Task>();
  for (const task of [...remote, ...local]) {
    const other = newest.get(task.id);
    if (!other || task.updated_at > other.updated_at) newest.set(task.id, task);
  }
  return [...newest.values()].sort((a, b) => a.id - b.id);
}

/** What changes when [task] is completed, or brought back if it was completed. */
export function toggled(task: Task, tasks: Task[], now: number): Task[] {
  const today = dayOf(now);
  if (task.completed_at === null) {
    if (task.repeat === 'NEVER') return [{ ...task, completed_at: now }];
    const fresh = task.description.split('\n').map((line) => line.replace(/^✓ /, '- ')).join('\n');
    return [
      { ...task, description: fresh, due_on: dueAfter(task.repeat, today) },
      { ...task, id: now, completed_at: now, updated_at: now, due_on: 0, remind: '' },
    ];
  }
  const original = tasks.find(
    (t) => t.completed_at === null && !t.deleted && t.repeat !== 'NEVER' && t.repeat === task.repeat && t.title === task.title,
  );
  if (!original) return [{ ...task, completed_at: null }];
  return [{ ...original, due_on: Math.min(original.due_on, today) }, erased(task)];
}

/** [tasks] with the [changed] ones, always newer than before, even if the clock was set back. */
export const applied = (tasks: Task[], changed: Task[], now: number) =>
  merge(tasks, changed.map((task) => ({ ...task, updated_at: Math.max(now, task.updated_at + 1) })));

/** A repeating [task] that is left out today, without being done. */
export const skipped = (task: Task, today: number): Task => ({ ...task, due_on: dueFrom(task.repeat, today + 1) });

/** [task] deleted, without its text. */
export const erased = (task: Task): Task => ({
  ...task, title: '', description: '', group: '', repeat: 'NEVER', due_on: 0, remind: '', deleted: true,
});

/** The finished copies of a repeating [task]. */
export const historyOf = (task: Task, tasks: Task[]) =>
  tasks.filter((t) => t.completed_at !== null && !t.deleted && t.repeat !== 'NEVER' && t.title === task.title);

/** What changes when [task] gets the new values of [edit]. */
export function edited(task: Task, edit: ParsedTask, tasks: Task[], today: number): Task[] {
  const history = historyOf(task, tasks);
  let due = task.due_on;
  if (edit.repeat !== task.repeat) {
    // The new rhythm counts from the last time it was done.
    const last = history.length ? Math.max(...history.map((t) => dayOf(t.completed_at!))) : null;
    due = Math.max(dueFrom(edit.repeat, today), last === null ? 0 : dueAfter(edit.repeat, last));
    if (edit.repeat === 'NEVER') due = 0;
  }
  const { title, description, group, repeat, remind } = edit;
  const changed = { ...task, title, description, category: edit.category!, group, repeat, remind, due_on: due };
  // The history keeps the same title, so that it still belongs to this task.
  const renamed = task.repeat === 'NEVER' || title === task.title ? [] : history.map((t) => ({ ...t, title }));
  return [changed, ...renamed];
}

/** One line of a description. done is null for a line that can't be crossed off. */
export type Line = { text: string; done: boolean | null };

/** Lines written as points can be crossed off, but a single one is only a note. */
export function linesOf(description: string): Line[] {
  const plain = description.split('\n');
  const lines = plain.map((text): Line => {
    if (text.startsWith('- ')) return { text: text.slice(2), done: false };
    return text.startsWith('✓ ') ? { text: text.slice(2), done: true } : { text, done: null };
  });
  return lines.filter((line) => line.done !== null).length > 1 ? lines : plain.map((text) => ({ text, done: null }));
}

/** Crosses off the point on line [index], or brings it back. */
export const togglePoint = (description: string, index: number) =>
  description.split('\n').map((line, i) => {
    if (i !== index) return line;
    return line.startsWith('- ') ? `✓ ${line.slice(2)}` : `- ${line.replace(/^✓ /, '')}`;
  }).join('\n');

/** Adds [points] below the description, without those that are already there. */
export function addPoints(description: string, points: string): string {
  const textOf = (line: string) => line.replace(/^- /, '').replace(/^✓ /, '').trim();
  const existing = description.split('\n').map((line) => textOf(line).toLowerCase());
  const added = points.split('\n').map(textOf).filter((text) => text && !existing.includes(text.toLowerCase()));
  return [...(description ? [description] : []), ...added.map((text) => `- ${text}`)].join('\n');
}

/** "1 of 3 done", or null for a task without points. */
export function progressOf(description: string): string | null {
  const points = linesOf(description).filter((line) => line.done !== null);
  return points.length === 0 ? null : `${points.filter((line) => line.done).length} of ${points.length} done`;
}

const SMALL_WORDS = ['', 'a', 'an', 'the', 'my', 'to'];

const wordsOf = (title: string) =>
  [...new Set(title.toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u))].filter((word) => !SMALL_WORDS.includes(word)).sort().join(' ');

/** The [open] task that says the same as [parsed], unless that adds a reminder or another rhythm. */
export function sameTask(parsed: ParsedTask, open: Task[]): Task | undefined {
  const words = wordsOf(parsed.title);
  if (!words || parsed.remind) return undefined;
  return open.find((t) => wordsOf(t.title) === words && (parsed.repeat === 'NEVER' || parsed.repeat === t.repeat));
}

/** The tasks with all the words of [search] in their title, description or group. */
export function matching(tasks: Task[], search: string): Task[] {
  const words = search.trim().toLowerCase().split(/\s+/);
  return tasks
    .filter((t) => words.every((word) => [t.title, t.description, t.group].some((text) => text.toLowerCase().includes(word))))
    .sort(byCategory);
}

export const NO_GROUP = 'No group';

/** The groups in use, so that every topic keeps one name. */
export const groupsOf = (tasks: Task[]) =>
  [...new Set(tasks.map((task) => task.group).filter(Boolean))].sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));

/** [tasks] under the name of their group, in the order of their first task; those without one come last. */
export function byGroup(tasks: Task[]): [string, Task[]][] {
  const groups = new Map<string, Task[]>();
  for (const task of tasks) groups.set(task.group, [...(groups.get(task.group) ?? []), task]);
  const none = groups.get('');
  groups.delete('');
  return [...groups, ...(none ? [[NO_GROUP, none] as [string, Task[]]] : [])];
}

/** "bike" becomes "Bike" if that group already exists. */
export function groupNamed(name: string, groups: string[]): string {
  const text = name.trim();
  const tidy = text.charAt(0).toUpperCase() + text.slice(1);
  return groups.find((group) => group.toLowerCase() === tidy.toLowerCase()) ?? tidy;
}

export const countOf = (tasks: number) => (tasks === 1 ? '1 task' : `${tasks} tasks`);
