import { dayFromIso, dayOf, formatTime, isoDay, localText, longDate, timeOf, weekdayName } from './dates.ts';
import { repeatLabel, type Repeat, type Task } from './tasks.ts';

const isTime = (text: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(text);

/**
 * What a task keeps: "21:00" if it repeats, "2027-01-03T15:00" if it is done once, and nothing if
 * [text] has no usable time or it is already over.
 */
export function remindFor(text: string, repeat: Repeat, now: number): string {
  const match = /(?:(\d{4}-\d{2}-\d{2})[T ])?(\d{2}:\d{2})/.exec(text);
  if (!match || !isTime(match[2])) return '';
  const [, date, time] = match;
  if (repeat !== 'NEVER') return time;
  const today = dayOf(now);
  let day: number | null;
  if (date) day = dayFromIso(date);
  else day = `${isoDay(today)}T${time}` > localText(now) ? today : today + 1;
  if (day === null) return '';
  const at = `${isoDay(day)}T${time}`;
  return at > localText(now) ? at : '';
}

/** Whether a saved reminder can be used. */
export function isReadable(remind: string, repeat: Repeat): boolean {
  if (repeat !== 'NEVER') return isTime(remind.slice(-5)) && (remind.length === 5 || remind[remind.length - 6] === 'T');
  const [date, time = ''] = remind.split('T');
  return dayFromIso(date) !== null && isTime(time);
}

/** The first reminder of [task] later than [after], both as local text; null if there is none. */
export function nextReminder(task: Task, after: string): string | null {
  if (!task.remind || task.deleted || task.completed_at !== null || !isReadable(task.remind, task.repeat)) return null;
  if (task.repeat === 'NEVER') return task.remind > after ? task.remind : null;
  const time = task.remind.slice(-5);
  const step = task.repeat === 'DAILY' ? 1 : 7;
  const from = dayFromIso(after.slice(0, 10))!;
  let day = task.due_on + Math.max(0, Math.floor((from - task.due_on) / step)) * step;
  while (`${isoDay(day)}T${time}` <= after) day += step;
  return `${isoDay(day)}T${time}`;
}

export type Reminder = { task: Task; at: number };

/**
 * The next reminders of all tasks. Repeating ones are planned for some time ahead, because Android
 * shows them without starting the app.
 */
export function upcoming(tasks: Task[], now: number, most = 60, each = 14): Reminder[] {
  const found: Reminder[] = [];
  for (const task of tasks) {
    let at = nextReminder(task, localText(now));
    for (let i = 0; at && i < each; i++) {
      found.push({ task, at: timeOf(at) });
      at = nextReminder(task, at);
    }
  }
  return found.sort((a, b) => a.at - b.at).slice(0, most);
}

/** The day and the time of a reminder, such as "Sunday" and "3:00 PM". */
export function remindLabels(remind: string, repeat: Repeat, today: number): [string, string] {
  const time = formatTime(timeOf(`2026-01-01T${remind.slice(-5)}`));
  if (repeat !== 'NEVER') return [repeatLabel(repeat), time];
  const day = dayFromIso(remind.slice(0, 10))!;
  const away = day - today;
  if (away === 0) return ['Today', time];
  if (away === 1) return ['Tomorrow', time];
  return [away > 1 && away < 7 ? weekdayName(day) : longDate(day), time];
}

/** Both in one text, without the day if the task repeats. */
export function remindText(remind: string, repeat: Repeat, today: number): string {
  const [day, time] = remindLabels(remind, repeat, today);
  return repeat === 'NEVER' ? `${day} ${time}` : time;
}
