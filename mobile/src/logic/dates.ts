/** Days are whole numbers counted from 1970-01-01, and weekdays go from 0 (Monday) to 6. */
export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December',
];
const DAY = 86_400_000;

const dayFrom = (year: number, month: number, day: number) => Math.floor(Date.UTC(year, month, day) / DAY);

/** The day on this phone at that time. */
export function dayOf(time: number): number {
  const date = new Date(time);
  return dayFrom(date.getFullYear(), date.getMonth(), date.getDate());
}

export const today = () => dayOf(Date.now());

export function partsOf(day: number) {
  const date = new Date(day * DAY);
  return { year: date.getUTCFullYear(), month: date.getUTCMonth(), date: date.getUTCDate() };
}

export const weekdayOf = (day: number) => (((day + 3) % 7) + 7) % 7;
export const weekdayName = (day: number) => WEEKDAYS[weekdayOf(day)];
export const weekStart = (day: number) => day - weekdayOf(day);
export const weekOf = (monday: number) => [0, 1, 2, 3, 4, 5, 6].map((i) => monday + i);

export const monthStart = (day: number) => day - partsOf(day).date + 1;

/** The first day of the month that many months ago. */
export function monthsBefore(day: number, months: number): number {
  const { year, month } = partsOf(day);
  return dayFrom(year, month - months, 1);
}

export function monthName(day: number, now: number): string {
  const { year, month } = partsOf(day);
  return year === partsOf(now).year ? MONTHS[month] : `${MONTHS[month]} ${year}`;
}

/** "21 December" */
export function shortDate(day: number): string {
  const { month, date } = partsOf(day);
  return `${date} ${MONTHS[month]}`;
}

/** "Monday, 21 December" */
export const longDate = (day: number) => `${weekdayName(day)}, ${shortDate(day)}`;

/** "21 – 27 December" for the week that starts on that Monday. */
export function weekDates(monday: number): string {
  const [start, end] = [partsOf(monday), partsOf(monday + 6)];
  return `${start.month === end.month ? start.date : shortDate(monday)} – ${shortDate(monday + 6)}`;
}

export function agoOf(day: number, now: number): string {
  if (day === now) return 'Today';
  return day === now - 1 ? 'Yesterday' : `${now - day} days ago`;
}

/** "tomorrow", or the weekday. */
export const formatDue = (day: number, now = today()) => (day === now + 1 ? 'tomorrow' : weekdayName(day));

/** "Today · 21 December" */
export function formatDay(day: number, now = today()): string {
  const name = day >= now - 1 && day <= now ? agoOf(day, now) : weekdayName(day);
  const { year } = partsOf(day);
  return `${name} · ${shortDate(day)}${year === partsOf(now).year ? '' : ` ${year}`}`;
}

export const formatTime = (time: number) =>
  new Date(time).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

/** The time for today's tasks, otherwise the date. */
export function formatAdded(time: number): string {
  const day = dayOf(time);
  if (day === today()) return formatTime(time);
  const { month, date } = partsOf(day);
  return `${date} ${MONTHS[month].slice(0, 3)}`;
}

const two = (number: number) => String(number).padStart(2, '0');

/** "2026-12-27" */
export function isoDay(day: number): string {
  const { year, month, date } = partsOf(day);
  return `${year}-${two(month + 1)}-${two(date)}`;
}

/** The time on this phone as "2026-12-27T19:30", which can be compared as text. */
export function localText(time: number): string {
  const date = new Date(time);
  return `${isoDay(dayOf(time))}T${two(date.getHours())}:${two(date.getMinutes())}`;
}

/** The day of "2026-12-27", or null if there is no such day. */
export function dayFromIso(text: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!match) return null;
  const day = dayFrom(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return isoDay(day) === text ? day : null;
}

/** The moment of "2026-12-27T19:30" on this phone. */
export function timeOf(text: string): number {
  const [year, month, date, hour, minute] = text.split(/[-T:]/).map(Number);
  return new Date(year, month - 1, date, hour, minute).getTime();
}
