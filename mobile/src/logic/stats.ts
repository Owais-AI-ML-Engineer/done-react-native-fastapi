import { dayOf, monthStart, weekOf, weekStart } from './dates.ts';
import type { Task } from './tasks.ts';

export type Period = 'week' | 'month';

export const PERIOD_LABEL: Record<Period, string> = { week: 'This week', month: 'This month' };

export const periodStart = (period: Period, today: number) => (period === 'week' ? weekStart(today) : monthStart(today));

/** How many tasks were finished since the day [start], out of those plus the ones still open. */
export function completion(tasks: Task[], start: number) {
  const done = tasks.filter((t) => t.completed_at !== null && dayOf(t.completed_at) >= start).length;
  const total = done + tasks.filter((t) => t.completed_at === null).length;
  return { done, total, percent: total === 0 ? 0 : Math.floor((done * 100) / total) };
}

export type DayCount = { day: number; count: number };

/** Tasks finished on each day of this week, Monday to Sunday. */
export const weeklyActivity = (tasks: Task[], today: number): DayCount[] =>
  weekOf(weekStart(today)).map((day) => ({
    day, count: tasks.filter((t) => t.completed_at !== null && dayOf(t.completed_at) === day).length,
  }));

/** Requests and tokens of Gemini for each day, as Gemini itself counted them. */
export type Usage = Record<number, [requests: number, tokens: number]>;

/** Adds what was used; days that are no longer shown are forgotten. */
export function addUsage(usage: Usage, today: number, requests: number, tokens: number): Usage {
  const oldest = Math.min(monthStart(today), today - 6);
  const kept = Object.entries(usage).filter(([day]) => Number(day) >= oldest);
  const [r, t] = usage[today] ?? [0, 0];
  return { ...Object.fromEntries(kept), [today]: [r + requests, t + tokens] };
}

export function monthUsage(usage: Usage, today: number) {
  const days = Object.entries(usage).filter(([day]) => Number(day) >= monthStart(today)).map(([, counts]) => counts);
  return { requests: days.reduce((sum, [r]) => sum + r, 0), tokens: days.reduce((sum, [, t]) => sum + t, 0) };
}
