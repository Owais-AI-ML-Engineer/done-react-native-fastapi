import assert from 'node:assert/strict';
import { test } from 'node:test';

import { dayFromIso, dayOf, formatDay, monthName, monthsBefore, shortDate, weekDates, weekdayName, weekStart } from '../src/logic/dates.ts';
import { addUsage, completion, monthUsage, periodStart, weeklyActivity } from '../src/logic/stats.ts';
import { parseSpeech } from '../src/logic/speechParser.ts';
import { EMPTY, merge, type Category, type Task } from '../src/logic/tasks.ts';
import { isNewer } from '../src/logic/version.ts';

const task = (id: number, title: string, updated_at: number, more: Partial<Task> = {}): Task => ({
  id, title, description: '', category: 'IMPORTANT_URGENT', group: '', repeat: 'NEVER', due_on: 0, remind: '', completed_at: null, updated_at, deleted: false, ...more,
});

test('merge keeps tasks of both phones', () =>
  assert.deepEqual(merge([task(2, 'b', 2)], [task(1, 'a', 1)]).map((t) => t.title), ['a', 'b']));

test('merge: the newest change wins', () => {
  const [old, now] = [[task(1, 'old', 5)], [task(1, 'new', 6)]];
  assert.deepEqual(merge(old, now), now);
  assert.deepEqual(merge(now, old), now);
});

test('merge: a deleted task does not come back', () => {
  const deleted = [task(1, '', 9, { deleted: true })];
  assert.deepEqual(merge([task(1, 'a', 1)], deleted), deleted);
});

const check = (speech: string, title: string, description: string, category: Category | null) =>
  assert.deepEqual(parseSpeech(speech), { ...EMPTY, title, description, category });

test('speech: category, title and description', () =>
  check('important and urgent call the bank description ask about the loan', 'Call the bank', 'Ask about the loan', 'IMPORTANT_URGENT'));
test('speech: punctuation and filler words', () =>
  check('This is an important, not urgent task. Title: Book dentist. Description is: any morning.', 'Book dentist', 'Any morning', 'IMPORTANT_NOT_URGENT'));
test('speech: category at the end', () =>
  check('buy milk description two litres not important but urgent', 'Buy milk', 'Two litres', 'NOT_IMPORTANT_URGENT'));
test('speech: category phrasings', () => {
  const phrases: [string, Category][] = [
    ['important urgent', 'IMPORTANT_URGENT'],
    ['urgent and important', 'IMPORTANT_URGENT'],
    ['important/non-urgent', 'IMPORTANT_NOT_URGENT'],
    ['important but not urgent', 'IMPORTANT_NOT_URGENT'],
    ['not urgent but important', 'IMPORTANT_NOT_URGENT'],
    ['not important urgent', 'NOT_IMPORTANT_URGENT'],
    ['unimportant but urgent', 'NOT_IMPORTANT_URGENT'],
    ['urgent not important', 'NOT_IMPORTANT_URGENT'],
    ['non important non urgent', 'NOT_IMPORTANT_NOT_URGENT'],
    ['not important and not urgent', 'NOT_IMPORTANT_NOT_URGENT'],
    ['neither important nor urgent', 'NOT_IMPORTANT_NOT_URGENT'],
  ];
  for (const [phrase, category] of phrases) check(`${phrase} buy milk`, 'Buy milk', '', category);
});
test('speech: an unclear category is not guessed', () => check('urgent buy milk', 'Urgent buy milk', '', null));
test('speech: long speech keeps everything', () =>
  check('call the bank and ask them about the home loan and the new interest rate',
    'Call the bank and ask them about the home loan and the',
    'Call the bank and ask them about the home loan and the new interest rate', null));
test('speech: empty', () => check('', '', '', null));
test('speech: a normal sentence has no description', () =>
  check('I want to get a haircut tomorrow', 'I want to get a haircut tomorrow', '', null));

const today = dayFromIso('2026-03-04')!; // Wednesday
const open = task(2, 't', 2);
const done = (daysAgo: number) => task(1, 't', 1, { completed_at: new Date(2026, 2, 4 - daysAgo, 23, 59).getTime() });

test('stats: completion counts from the first day', () => {
  assert.equal(completion([], today).percent, 0);
  const tasks = [open, open, done(0), done(2), done(3), done(4)];
  assert.deepEqual(completion(tasks, periodStart('week', today)), { done: 2, total: 4, percent: 50 });
  assert.deepEqual(completion(tasks, periodStart('month', today)), { done: 3, total: 5, percent: 60 });
});
test('stats: activity covers Monday to Sunday', () => {
  const week = weeklyActivity([open, done(0), done(0), done(2), done(3)], today);
  assert.deepEqual(week.map((d) => d.count), [1, 0, 2, 0, 0, 0, 0]);
  assert.equal(week[0].day, weekStart(today));
});
test('stats: usage of a month is added up and old days are forgotten', () => {
  const usage = addUsage({ [today]: [1, 100], [today - 1]: [1, 50], [today - 90]: [9, 900] }, today, 2, 300);
  assert.deepEqual(monthUsage(usage, today), { requests: 4, tokens: 450 });
  assert.equal(Object.keys(usage).length, 2);
});

test('dates', () => {
  assert.equal(weekdayName(today), 'Wednesday');
  assert.equal(dayOf(new Date(2026, 2, 4, 0, 1).getTime()), today);
  assert.equal(shortDate(today), '4 March');
  assert.equal(weekDates(dayFromIso('2026-12-28')!), '28 December – 3 January');
  assert.equal(weekDates(dayFromIso('2026-12-21')!), '21 – 27 December');
  assert.equal(monthName(monthsBefore(today, 3), today), 'December 2025');
  assert.equal(formatDay(today - 1, today), 'Yesterday · 3 March');
  assert.equal(dayFromIso('2026-02-31'), null);
});

test('versions are compared as numbers', () => {
  for (const [a, b] of [['1.0.2', '1.0.1'], ['1.10', '1.9.5'], ['2.0', '1.9']]) assert(isNewer(a, b));
  for (const [a, b] of [['1.0.1', '1.0.1'], ['1.0', '1.0.0'], ['1.0.9', '1.1.0']]) assert(!isNewer(a, b));
});
