import type { Task } from './tasks.ts';

export type Period = 'week' | 'month';

/** Midnight at the start of the day, [days] later. */
export const dayOf = (time: number | Date, days = 0) => {
  const date = new Date(time);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
};

/** The Monday of this week. */
export const weekStart = (today: Date) => dayOf(today, -((today.getDay() + 6) % 7));

export const periodStart = (period: Period, today: Date) =>
  period === 'week' ? weekStart(today) : new Date(today.getFullYear(), today.getMonth(), 1);

/** How many tasks were finished since [start], out of those plus the ones still open. */
export function completion(tasks: Task[], start: Date) {
  const done = tasks.filter((t) => t.completed_at !== null && t.completed_at >= start.getTime()).length;
  const total = done + tasks.filter((t) => t.completed_at === null).length;
  return { done, total, percent: total === 0 ? 0 : Math.floor((done * 100) / total) };
}

/** Tasks finished on each day of this week, Monday to Sunday. */
export function weeklyActivity(tasks: Task[], today: Date) {
  return [0, 1, 2, 3, 4, 5, 6].map((i) => {
    const day = dayOf(weekStart(today), i);
    const count = tasks.filter(
      (t) => t.completed_at !== null && dayOf(t.completed_at).getTime() === day.getTime(),
    ).length;
    return { day, count };
  });
}
