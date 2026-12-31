import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';

import { today } from './logic/dates.ts';
import { upcoming } from './logic/reminders.ts';
import { isWaiting, toggled, type Task } from './logic/tasks.ts';
import { taskStore } from './storage.ts';

const CHANNEL = 'reminders';
const BUTTONS = 'reminder';
const JOB = 'reminder-button';
const PLANNED = 'reminder:';
const LATER = 'later:';
const HOUR = 3_600_000;

const isOpen = (task: Task) => !task.deleted && task.completed_at === null && !isWaiting(task, today());

const contentOf = (task: Task): Notifications.NotificationContentInput => ({
  title: task.title, categoryIdentifier: BUTTONS, data: { task: task.id }, priority: 'max',
});

const triggerAt = (time: number): Notifications.NotificationTriggerInput => ({
  type: Notifications.SchedulableTriggerInputTypes.DATE, date: time, channelId: CHANNEL,
});

async function plan(tasks: Task[]) {
  const wanted = new Map(upcoming(tasks, Date.now()).map((r) => [`${PLANNED}${r.task.id}:${r.at}`, r]));
  const open = new Map(tasks.filter(isOpen).map((task) => [task.id, task]));
  for (const { identifier, content } of await Notifications.getAllScheduledNotificationsAsync()) {
    const planned = wanted.get(identifier);
    if (planned && planned.task.title === content.title) wanted.delete(identifier);
    else if (identifier.startsWith(PLANNED) || (identifier.startsWith(LATER) && !open.has(Number(content.data?.task)))) {
      await Notifications.cancelScheduledNotificationAsync(identifier);
    }
  }
  for (const [identifier, { task, at }] of wanted) {
    await Notifications.scheduleNotificationAsync({ identifier, content: contentOf(task), trigger: triggerAt(at) });
  }
  // Shown reminders of tasks that are done go away.
  for (const { request } of await Notifications.getPresentedNotificationsAsync()) {
    const id = request.content.data?.task;
    if (typeof id === 'number' && !open.has(id)) await Notifications.dismissNotificationAsync(request.identifier);
  }
}

let last: Promise<unknown> = Promise.resolve();

/** Gives Android the next reminders. Runs one after another, so that none is planned twice. */
export function planReminders(tasks: Task[]): Promise<unknown> {
  last = last.then(() => plan(tasks)).catch(() => {});
  return last;
}

/** The task of a reminder. Its name always has it; while the app is closed, the content comes without it. */
const taskOf = (identifier: string) => Number(identifier.split(':')[1]);

/** Does what a button of a reminder says. Doing it twice changes nothing more. */
async function answer({ actionIdentifier, notification }: Notifications.NotificationResponse) {
  const { identifier } = notification.request;
  const { tasks } = taskStore.load();
  const task = tasks.find((t) => t.id === taskOf(identifier) && isOpen(t));
  if (actionIdentifier === 'complete' && task) {
    taskStore.change(toggled(task, tasks, Date.now()));
    await planReminders(taskStore.load().tasks);
  }
  if (actionIdentifier === 'later' && task) {
    await Notifications.scheduleNotificationAsync({
      identifier: `${LATER}${task.id}`, content: contentOf(task), trigger: triggerAt(Date.now() + HOUR),
    });
  }
  if (actionIdentifier === 'complete' || actionIdentifier === 'later') await Notifications.dismissNotificationAsync(identifier);
}

// Runs for the buttons while the app isn't on the screen.
TaskManager.defineTask<Notifications.NotificationTaskPayload>(JOB, async ({ data }) => {
  if ('actionIdentifier' in data) await answer(data);
});

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false,
  }),
});

export async function startReminders() {
  await Notifications.setNotificationChannelAsync(CHANNEL, {
    name: 'Reminders', importance: Notifications.AndroidImportance.HIGH,
  });
  await Notifications.setNotificationCategoryAsync(BUTTONS, [
    { identifier: 'complete', buttonTitle: 'Complete', options: { opensAppToForeground: false } },
    { identifier: 'later', buttonTitle: 'In 1 hour', options: { opensAppToForeground: false } },
  ]);
  Notifications.addNotificationResponseReceivedListener((response) => void answer(response).catch(() => {}));
  await Notifications.registerTaskAsync(JOB);
}
