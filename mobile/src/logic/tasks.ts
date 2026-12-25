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

/**
 * The same fields as in the database. The id is the creation time, and completed_at is null while
 * the task is still open. A deleted task is kept without its text, so that other phones delete it too.
 */
export type Task = {
  id: number;
  title: string;
  description: string;
  category: Category;
  completed_at: number | null;
  updated_at: number;
  deleted: boolean;
};

/** A task to review. The category is null when it was not clearly stated. */
export type ParsedTask = { title: string; description: string; category: Category | null };

/** Both copies combined; of a task that is in both, the newest change is kept. */
export function merge(local: Task[], remote: Task[]): Task[] {
  const newest = new Map<number, Task>();
  for (const task of [...remote, ...local]) {
    const other = newest.get(task.id);
    if (!other || task.updated_at > other.updated_at) newest.set(task.id, task);
  }
  return [...newest.values()].sort((a, b) => a.id - b.id);
}

export const countOf = (tasks: number) => (tasks === 1 ? '1 task' : `${tasks} tasks`);
