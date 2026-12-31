import assert from 'node:assert/strict';
import { test } from 'node:test';

import { copyOf, missingFrom } from '../src/logic/copy.ts';
import { changedCrop, sideOf, turnedCrop, wholeOf } from '../src/logic/crop.ts';
import { dayFromIso, timeOf } from '../src/logic/dates.ts';
import { nextReminder, remindFor, remindLabels, upcoming } from '../src/logic/reminders.ts';
import { allUnsent, mergeKeys, nextBatch, NO_DATA, received, withChanges } from '../src/logic/sync.ts';
import {
  addPoints, byGroup, dueFrom, edited, EMPTY, erased, groupNamed, historyOf, isWaiting, linesOf, matching, progressOf, sameTask,
  skipped, toggled, togglePoint, type Repeat, type Task,
} from '../src/logic/tasks.ts';

const sunday = dayFromIso('2026-12-27')!;
const now = timeOf('2026-12-27T19:30');
const noon = (day: number) => timeOf('2026-12-27T12:00') + (day - sunday) * 86_400_000;

const task = (repeat: Repeat = 'NEVER', more: Partial<Task> = {}): Task => ({
  id: 1, title: 'Clean Bike', description: '- Wash\n✓ Dry', category: 'IMPORTANT_URGENT', group: '', repeat,
  due_on: dueFrom(repeat, sunday), remind: '', completed_at: null, updated_at: 1, deleted: false, ...more,
});

test('a search finds words in the title, the description and the group', () => {
  const tasks = [
    task('NEVER', { id: 1, title: 'Buy Helmet', description: '- Size 58', group: 'Bike', category: 'NOT_IMPORTANT_NOT_URGENT' }),
    task('NEVER', { id: 2 }),
    task('NEVER', { id: 3, title: 'Water Plants', description: '', group: 'Home' }),
  ];
  const found = (search: string) => matching(tasks, search).map((t) => t.id);
  assert.deepEqual([found('bike'), found(' size  BIKE '), found('plan'), found('bike plants')], [[2, 1], [1], [3], []]);
});

test('a one-off task is just completed', () =>
  assert.deepEqual(toggled(task(), [], 5), [task('NEVER', { completed_at: 5 })]));

test('a daily task comes back tomorrow with fresh points, and can be restored', () => {
  const [next, done] = toggled(task('DAILY'), [], noon(sunday));
  assert(isWaiting(next, sunday) && !isWaiting(next, sunday + 1));
  assert.equal(next.description, '- Wash\n- Dry');
  assert.equal(done.description, '- Wash\n✓ Dry');
  const [again, copy] = toggled(done, [next, done], noon(sunday));
  assert.equal(again.id, 1);
  assert(!isWaiting(again, sunday) && copy.deleted);
});

test('a weekly task stays when missed; any day counts from the last time', () => {
  assert(isWaiting(task('SUNDAY'), sunday - 1) && !isWaiting(task('SUNDAY'), sunday + 2));
  assert.equal(toggled(task('SUNDAY'), [], noon(sunday + 2))[0].due_on, sunday + 7);
  const [next, done] = toggled(task('WEEKLY'), [], noon(sunday + 3));
  assert.equal(next.due_on, sunday + 10);
  assert.deepEqual(historyOf(next, [next, done]), [done]);
});

test('skipping', () => {
  const next = (repeat: Repeat) => skipped(task(repeat), sunday).due_on - sunday;
  assert.deepEqual([next('DAILY'), next('SUNDAY'), next('WEEKLY')], [1, 7, 1]);
});

test('editing renames the history and starts a new rhythm after the last time', () => {
  const [next, done] = toggled(task('DAILY'), [], noon(sunday));
  const [changed, old] = edited(next, { ...EMPTY, title: 'Wash Bike', category: 'IMPORTANT_URGENT', repeat: 'WEEKLY' }, [next, done], sunday);
  assert.equal(changed.due_on, sunday + 7);
  assert.equal(old.title, 'Wash Bike');
});

test('points', () => {
  assert.deepEqual(linesOf('- One'), [{ text: '- One', done: null }]);
  assert.equal(togglePoint('- A\n✓ B', 0), '✓ A\n✓ B');
  assert.equal(togglePoint('- A\n✓ B', 1), '- A\n- B');
  assert.equal(progressOf('Note\n- A\n✓ B'), '1 of 2 done');
  assert.equal(addPoints('✓ Milk', '- milk\n- Eggs'), '✓ Milk\n- Eggs');
});

test('groups', () => {
  const [a, b, c] = ['', 'Bike', 'Home'].map((group, id) => task('NEVER', { group, id }));
  assert.deepEqual(byGroup([a, b, c]).map(([name]) => name), ['Bike', 'Home', 'No group']);
  assert.equal(groupNamed(' bike', ['Bike']), 'Bike');
});

test('the same task is found', () => {
  const open = [task('NEVER', { title: 'Pay Phone Bill' }), task('DAILY', { id: 2, title: 'Water Plants' })];
  const same = (title: string, more = {}) => sameTask({ ...EMPTY, title, ...more }, open)?.id;
  assert.equal(same('pay my phone bill'), 1);
  assert.equal(same('Water the Plants', { repeat: 'DAILY' }), 2);
  assert.equal(same('Pay Phone Bill by Friday'), undefined);
  assert.equal(same('Pay Phone Bill', { repeat: 'WEEKLY' }), undefined);
  assert.equal(same('Pay Phone Bill', { remind: '2027-01-01T10:00' }), undefined);
});

test('only usable reminder times are kept', () => {
  const of = (text: string, repeat: Repeat = 'NEVER') => remindFor(text, repeat, now);
  assert.equal(of('2027-01-03 15:00'), '2027-01-03T15:00');
  assert.equal(of('2026-12-27 21:00', 'DAILY'), '21:00');
  assert.equal(of('09:00'), '2026-12-28T09:00');
  for (const bad of ['', 'none', '2026-12-27 15:00', '2027-02-31 15:00', '25:00']) assert.equal(of(bad), '');
});

test('the next reminder follows the repeat', () => {
  const next = (repeat: Repeat, remind: string, more = {}) => nextReminder(task(repeat, { remind, ...more }), '2026-12-27T19:30');
  assert.equal(next('NEVER', '2027-01-03T15:00'), '2027-01-03T15:00');
  assert.equal(next('NEVER', '2026-12-27T15:00'), null);
  assert.equal(next('DAILY', '21:00'), '2026-12-27T21:00');
  assert.equal(next('DAILY', '09:00', { due_on: sunday - 5 }), '2026-12-28T09:00');
  assert.equal(next('SUNDAY', '09:00'), '2027-01-03T09:00');
  assert.equal(next('NEVER', '21:00'), null);
  const [open, done] = toggled(task('DAILY', { remind: '21:00' }), [], now);
  assert.equal(nextReminder(open, '2026-12-27T19:30'), '2026-12-28T21:00');
  assert.equal(done.remind, '');
});

test('reminders are planned ahead, the soonest first', () => {
  const plan = upcoming([task('DAILY', { remind: '21:00' }), task('NEVER', { id: 2, remind: '2026-12-28T09:00' })], now, 3);
  assert.deepEqual(plan.map((r) => r.at), ['2026-12-27T21:00', '2026-12-28T09:00', '2026-12-28T21:00'].map(timeOf));
});

test('the day of a reminder is shown shortly', () => {
  const day = (remind: string) => remindLabels(remind, 'NEVER', sunday)[0];
  assert.deepEqual(
    ['2026-12-28T15:00', '2027-01-02T15:00', '2027-01-03T15:00'].map(day), ['Tomorrow', 'Saturday', 'Sunday, 3 January']);
  assert.equal(remindLabels('21:00', 'DAILY', sunday)[0], 'Every day');
});

test('a copy brings back only what is missing', () => {
  const tasks = [task(), task('DAILY', { id: 2, remind: '09:00', group: 'Home' }), task('NEVER', { id: 3, completed_at: 9 })];
  assert.deepEqual(missingFrom([], copyOf(tasks), now), tasks);
  assert.deepEqual(missingFrom(tasks, copyOf(tasks), now), []);
  assert.deepEqual(missingFrom([tasks[0], tasks[1], erased(tasks[2])], copyOf(tasks), now), [tasks[2]]);
});

test('a bad file does no harm', () => {
  for (const bad of ['hello', '[]', 'null', '{"app":"Done","tasks":[{"id":1}]}']) assert.equal(missingFrom([], bad, now), null);
  const odd = copyOf([task('NEVER', { remind: 'soon', due_on: 9e15 }), task('NEVER', { id: 9e15 })]);
  assert.deepEqual(missingFrom([], odd, now), [task()]);
});

test('only changes are sent, and a change made meanwhile is sent again', () => {
  let data = withChanges(NO_DATA, [task(), task('NEVER', { id: 2 })], 10);
  const sent = nextBatch(data);
  data = withChanges(data, [{ ...data.tasks[0], title: 'New' }], 11);
  data = received(data, sent, { cursor: 2, tasks: sent, more: false, reset: false });
  assert.deepEqual([data.unsent, data.cursor, data.tasks[0].title], [[1], 2, 'New']);
  data = received(data, [], { cursor: 0, tasks: [], more: false, reset: true });
  assert.deepEqual(data, allUnsent(data));
  assert.deepEqual(data.unsent, [1, 2]);
});

test('the newest API keys win', () => {
  const keys = (changed_at: number, ...keys: string[]) => ({ keys, changed_at });
  assert.deepEqual(mergeKeys(keys(5, 'a'), keys(6), 9), keys(6));
  assert.deepEqual(mergeKeys(keys(7), keys(6, 'a'), 9), keys(7));
  assert.deepEqual(mergeKeys(keys(0, 'a'), null, 9), keys(9, 'a'));
  assert.deepEqual(mergeKeys(keys(0), keys(6, 'a'), 9), keys(6, 'a'));
});

test('a photo is never moved past its edge', () => {
  const crop = wholeOf(400, 200);
  assert.equal(changedCrop(crop, -9, -9).x, 300);
  assert.equal(changedCrop(crop, 0, 0, 99).zoom, 5);
  assert.equal(sideOf(changedCrop(crop, 0, 0, 2)), 100);
  const moved = changedCrop(crop, 0.5, 0);
  assert.deepEqual(turnedCrop(turnedCrop(turnedCrop(turnedCrop(moved)))), moved);
});
