import { useNetworkState } from 'expo-network';
import * as Notifications from 'expo-notifications';
import { setStatusBarStyle } from 'expo-status-bar';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { AppState, Pressable, ScrollView, ToastAndroid, useColorScheme, View, type TextInput } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';

import DonePhone from '../modules/done-phone';
import { openFile, saveFile } from './copyFile.ts';
import { ApiError, Cloud, createTasks, messageOf } from './logic/api.ts';
import { copyOf, missingFrom } from './logic/copy.ts';
import { dayOf, formatDue, isoDay, localText, today } from './logic/dates.ts';
import { parseSpeech } from './logic/speechParser.ts';
import type { Period } from './logic/stats.ts';
import { allUnsent, nextBatch, NO_DATA, received } from './logic/sync.ts';
import {
  addPoints, CATEGORY_LABEL, countOf, edited, EMPTY, erased, groupsOf, historyOf, isWaiting, linesOf, NO_GROUP, sameTask,
  skipped, taskFrom, toggled, togglePoint, type Category, type ParsedTask, type Task,
} from './logic/tasks.ts';
import { planReminders, startReminders } from './reminders.ts';
import {
  accountStore, NO_PROFILE, profileStore, settingsStore, taskStore, usageStore, type Profile, type Settings,
} from './storage.ts';
import {
  Button, Card, CardTitle, Confirm, Divider, IconButton, PageBar, Row, Secondary, Txt, useBack, useKeyboardHeight,
} from './ui/components.tsx';
import { Composer, type Voice } from './ui/Composer.tsx';
import { Dashboard } from './ui/Dashboard.tsx';
import { Icon, type IconName } from './ui/icons.tsx';
import { AccountCard, AccountChooser, LoginScreen } from './ui/Login.tsx';
import { Avatar, ProfileScreen } from './ui/Profile.tsx';
import { SettingsScreen } from './ui/Settings.tsx';
import { AddToSheet, ManySheet, ReminderSheet, SameTaskSheet, TaskSheet } from './ui/Sheets.tsx';
import { CategoryTasks, CompletedTasks, Groups, GroupTasks, OpenTasks, type TaskActions } from './ui/TaskLists.tsx';
import { CARD_RADIUS, COLORS, ColorsContext, TextContext, useColors } from './ui/theme.ts';
import { UpdateCard, UpdateScreen, useUpdater } from './ui/Update.tsx';
import { WelcomeScreen } from './ui/Welcome.tsx';
import { HAS_UPDATES, isNew, latestRelease, removeUpdateNotice, startUpdateNotices, type Release } from './updates.ts';
import { listenWithPhone, useRecorder } from './voice.ts';
import { recordingsOf, waitingStore } from './waiting.ts';

const TABS = [
  { label: 'Tasks', icon: 'tasks' },
  { label: 'Groups', icon: 'groups' },
  { label: 'Dashboard', icon: 'dashboard' },
  { label: 'Completed', icon: 'completed' },
] satisfies { label: string; icon: IconName }[];

const [TASKS, GROUPS, DASHBOARD, COMPLETED] = [0, 1, 2, 3];

type OpenPage = 'settings' | 'profile' | 'update';
type Message = { text: string; action?: { label: string; run: () => void }; long?: boolean };
type Question = 'account' | 'tasks' | 'recordings';

const say = (text: string) => ToastAndroid.show(text, ToastAndroid.LONG);

export function App() {
  const [settings, setSettings] = useState(() => settingsStore.load(accountStore.email));
  const system = useColorScheme();
  const dark = settings.theme === 'SYSTEM' ? system !== 'light' : settings.theme === 'DARK';
  const colors = dark ? COLORS.dark : COLORS.light;
  useEffect(() => setStatusBarStyle(dark ? 'light' : 'dark'), [dark]);
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.background }}>
      <SafeAreaProvider>
        <ColorsContext value={colors}>
          <TextContext value={settings.textSize}>
            <Main
              settings={settings}
              onSettings={(changed) => {
                setSettings(changed);
                settingsStore.save(changed, accountStore.email);
              }}
              onAccountChange={() => setSettings(settingsStore.load(accountStore.email))}
            />
          </TextContext>
        </ColorsContext>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function Main({ settings, onSettings, onAccountChange }: {
  settings: Settings;
  onSettings: (settings: Settings) => void;
  onAccountChange: () => void;
}) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardHeight();
  const { keys } = settings.apiKeys;
  const latestSettings = useRef(settings);
  latestSettings.current = settings;

  // Includes deleted tasks, which other phones still have to hear about.
  const [data, setData] = useState(taskStore.load);
  useEffect(() => taskStore.onChange(setData), []);
  const tasks = useMemo(() => data.tasks.filter((task) => !task.deleted), [data.tasks]);
  const open = useMemo(() => tasks.filter((task) => task.completed_at === null), [tasks]);
  const groups = useMemo(() => groupsOf(tasks), [tasks]);
  useEffect(() => void planReminders(data.tasks), [data.tasks]);

  const [email, setEmail] = useState(accountStore.email);
  const [profile, setProfile] = useState(() => (email ? profileStore.load(email) : NO_PROFILE));
  // Counts logins, so that an answer for an account that is no longer open is dropped.
  const login = useRef(0);
  const [logins, setLogins] = useState(0);
  const session = useMemo(
    () => ({
      login: logins,
      cloud: new Cloud(email && accountStore.refreshToken(email), (token) => {
        if (email) accountStore.setRefreshToken(email, token);
      }),
    }),
    [email, logins],
  );
  const [syncStatus, setSyncStatus] = useState('');
  const [starts, setStarts] = useState(0); // How often the app was opened

  const [showWelcome, setShowWelcome] = useState(!accountStore.sawWelcome);
  // The account that has to log in again; null for any account.
  const [loginOwner, setLoginOwner] = useState(email);
  const [showLogin, setShowLogin] = useState(email === null && !accountStore.skippedLogin);
  const [showAccounts, setShowAccounts] = useState(false);
  const [question, setQuestion] = useState<Question | null>(null);
  // Why the account can't be left safely, and what to do if the user wants it anyway.
  const [leaveProblem, setLeaveProblem] = useState<{ text: string; leave: () => void } | null>(null);

  const [pages, setPages] = useState<OpenPage[]>([]);
  const page = pages.at(-1);
  const openPage = (next: OpenPage) => setPages((old) => (old.includes(next) ? old : [...old, next]));
  const closePage = () => setPages((old) => old.slice(0, -1));
  const covered = page !== undefined || showLogin || showWelcome;

  const [tab, setTab] = useState(TASKS);
  const pager = useRef<ComponentRef<typeof ScrollView>>(null);
  const [width, setWidth] = useState(0);
  const [period, setPeriod] = useState<Period>('week');
  const [category, setCategory] = useState<Category | null>(null); // The matrix card opened from the dashboard
  const [group, setGroup] = useState<string | null>(null); // The group opened; empty for tasks without a group
  const inside = category !== null || group !== null;
  // Which part of the Tasks page or a group is shown; starts with the routine while some of it is left.
  const [routine, setRoutine] = useState(() => open.some((task) => task.repeat !== 'NEVER' && !isWaiting(task, today())));
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [finishedId, setFinishedId] = useState<number | null>(null); // Its points have just all been crossed off

  const [voice, setVoice] = useState<Voice>('idle');
  const [typed, setTyped] = useState('');
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [draft, setDraft] = useState<ParsedTask | null>(null); // The task waiting for confirmation
  const [createAnyway, setCreateAnyway] = useState(false); // Although there is already such a task
  const [changing, setChanging] = useState(false); // The full window was opened from the short one of a reminder
  const [drafts, setDrafts] = useState<ParsedTask[]>([]); // Several tasks from one request
  const [editingId, setEditingId] = useState<number | null>(null);
  const [message, setMessage] = useState<Message | null>(null);

  // Only tasks on the open screen, in case another phone has just changed one.
  const selected = tasks.filter(
    (task) =>
      selectedIds.has(task.id) && (task.completed_at !== null) === (tab === COMPLETED) &&
      (category === null || task.category === category) && (group === null || task.group === group),
  );
  const stopSelecting = () => setSelectedIds(new Set());
  function goBack() {
    setCategory(null);
    setGroup(null);
  }

  // Tasks

  const save = (...changed: Task[]) => taskStore.change(changed);
  const remove = (unwanted: Task[]) => taskStore.change(unwanted.map(erased));

  function toggle(task: Task) {
    const changed = toggled(task, tasks, Date.now());
    save(...changed);
    if (task.completed_at !== null) return;
    const copies = changed.filter((t) => t.id !== task.id);
    setMessage({ text: 'Completed', action: { label: 'Undo', run: () => undo(task, copies) } });
  }

  /** Puts [task] back as it was. */
  function undo(task: Task, copies: Task[] = []) {
    const current = taskStore.load().tasks;
    const newest = (t: Task) => ({ ...t, updated_at: current.find((c) => c.id === t.id)?.updated_at ?? t.updated_at });
    save(newest(task), ...copies.map(erased).map(newest));
  }

  function skip(task: Task) {
    const next = skipped(task, today());
    save(next);
    const day = (next.due_on === today() + 7 ? 'next ' : '') + formatDue(next.due_on);
    setMessage({ text: `Skipped until ${day}`, action: { label: 'Undo', run: () => undo(task) } });
  }

  /** Opens the part that has the new or changed [task], or says when it will appear. */
  function showWhere(task: Task) {
    setRoutine(task.repeat !== 'NEVER');
    if (!isWaiting(task, today())) return;
    const due = formatDue(task.due_on);
    say(`Saved. You'll see it ${due === 'tomorrow' ? due : `on ${due}`}.`);
  }

  async function checkNotifications(created: ParsedTask[]) {
    if (!created.some((task) => task.remind)) return;
    if (!(await Notifications.requestPermissionsAsync()).granted) say("Allow notifications for Done, or it can't remind you.");
  }

  // Syncing

  const lastSync = useRef<Promise<unknown>>(Promise.resolve());

  /** Sends what changed and gets what is new. Syncs run one after another. */
  function sync(): Promise<void> {
    const { cloud } = session;
    // Tasks and keys must never end up in another account, so an answer that comes after a switch is dropped.
    const isOpen = () => session.login === login.current;
    async function run() {
      for (let i = 0; i < 500 && isOpen(); i++) {
        const before = taskStore.load();
        const batch = nextBatch(before);
        const reply = await cloud.sync(before.cursor, batch);
        if (!isOpen()) return;
        const changed = batch.length > 0 || reply.tasks.length > 0 || reply.reset || reply.cursor !== before.cursor;
        const after = changed ? received(taskStore.load(), batch, reply) : before;
        if (changed) taskStore.save(after);
        if (!reply.more && !reply.reset && after.unsent.length === 0) break;
      }
      if (!isOpen()) return;
      const local = latestSettings.current.apiKeys;
      const merged = await cloud.syncKeys(local);
      // Keys that were changed meanwhile are combined the next time.
      if (isOpen() && merged !== local && latestSettings.current.apiKeys === local) {
        onSettings({ ...latestSettings.current, apiKeys: merged });
      }
    }
    const result = lastSync.current.then(run, run);
    lastSync.current = result.catch(() => {});
    return result;
  }

  // Runs after every change and whenever the app is opened.
  const unsent = useMemo(() => {
    const ids = new Set(data.unsent);
    return data.tasks.filter((task) => ids.has(task.id)).map((task) => `${task.id}:${task.updated_at}`).join();
  }, [data]);
  const synced = useRef('');
  useEffect(() => {
    const reason = `${logins} ${starts} ${settings.apiKeys.changed_at}`;
    if (!email || (unsent === '' && synced.current === reason)) return;
    const timer = setTimeout(async () => {
      synced.current = reason;
      setSyncStatus('Syncing…');
      const status = await sync().then(() => 'Synced', messageOf);
      if (session.login === login.current) setSyncStatus(status);
    }, 1_000);
    return () => clearTimeout(timer);
  }, [session, unsent, settings.apiKeys.changed_at, starts]);

  // Accounts

  /** Opens [account]; tasks that are still on the phone become part of it. */
  function enter(account: string | null) {
    if (account !== email) taskStore.save(allUnsent(taskStore.load()));
    if (email === null && account !== null) waitingStore.giveTo(account);
    login.current++;
    accountStore.email = account;
    setEmail(account);
    setProfile(account ? profileStore.load(account) : NO_PROFILE);
    setLogins(login.current);
    setSyncStatus('');
    setWaiting(waitingStore.load(account));
    onAccountChange();
  }

  /** Clears the tasks from this phone, once they are all online, and then does [next]. */
  async function leaveAccount(next: () => void) {
    const leave = () => {
      taskStore.save(NO_DATA);
      next();
    };
    try {
      do await sync(); while (taskStore.load().unsent.length > 0); // Again if something changed meanwhile
      leave();
    } catch (e) {
      setLeaveProblem({ text: messageOf(e), leave });
    }
  }

  function switchTo(account: string) {
    if (email === null || email === account) enter(account);
    else leaveAccount(() => enter(account));
  }

  const logOut = () =>
    leaveAccount(() => {
      enter(null);
      session.cloud.logOut();
    });

  async function deleteAccount() {
    const account = email!;
    try {
      await session.cloud.deleteAccount();
      taskStore.save(NO_DATA);
      profileStore.delete(account);
      usageStore.delete(account);
      waitingStore.delete(account);
      enter(null);
      settingsStore.deleteKeysOf(account);
      say('Your account was deleted.');
    } catch (e) {
      say(messageOf(e));
    }
  }

  function logIn(owner: string | null) {
    setLoginOwner(owner);
    setShowLogin(true);
  }

  function changeProfile(change: Partial<Profile>) {
    const changed = { ...profileStore.load(email!), ...change };
    setProfile(changed);
    profileStore.save(email!, changed);
  }

  // Voice and AI

  const recorder = useRecorder();
  const network = useNetworkState();
  const online = Boolean(network.isConnected && network.isInternetReachable);
  // Recordings that couldn't reach Gemini yet.
  const [waiting, setWaiting] = useState(() => waitingStore.load(email));
  // After a failed try, they are left alone until the internet or the user comes back.
  const [paused, setPaused] = useState(false);
  useEffect(() => setPaused(false), [online, starts]);

  async function ask(request: { text: string } | { audio: string }, saidAt?: number): Promise<ParsedTask[]> {
    const account = accountStore.email;
    const reply = await createTasks(keys, request, settings.ai, groups, open, saidAt);
    usageStore.add(account, reply.requests, reply.tokens);
    return reply.tasks;
  }

  function review(found: ParsedTask[]) {
    setChanging(false);
    setCreateAnyway(false);
    if (found.length === 1) setDraft(found[0]);
    else setDrafts(found);
  }

  function closeDraft() {
    setDraft(null);
    setCreateAnyway(false);
    setChanging(false);
  }

  async function createFromAudio(audio: string, saidAt = Date.now()) {
    const account = accountStore.email;
    setVoice('working');
    try {
      review(await ask({ audio }, saidAt));
    } catch (e) {
      const offline = e instanceof ApiError && e.code === 'offline';
      if (offline && (await waitingStore.add(account, audio, saidAt))) {
        setPaused(true);
        setWaiting(waitingStore.load(accountStore.email));
        setMessage({ text: 'No internet. Your recording is saved.' });
      } else {
        setMessage({ text: messageOf(e), long: true, action: { label: 'Retry', run: () => createFromAudio(audio, saidAt) } });
      }
    }
    setVoice('idle');
  }

  /** Turns the oldest waiting recording into a task to review. */
  async function sendWaiting() {
    if (waiting.length === 0) return;
    if (keys.length === 0) return setMessage({ text: 'Add a Gemini API key in Settings first.' });
    const { file, saidAt } = waiting[0];
    setVoice('working');
    try {
      const found = await ask({ audio: await file.base64() }, saidAt);
      // "In one hour" may be over by now.
      const now = localText(Date.now());
      review(found.map((task) => (task.repeat === 'NEVER' && task.remind < now ? { ...task, remind: '' } : task)));
      file.delete();
    } catch (e) {
      const { code } = e as ApiError;
      const useless = code === 'nothing_heard' || !(e instanceof ApiError); // Nothing in it, or it can't be read
      if (useless && file.exists) file.delete();
      if (!useless) setPaused(true);
      setMessage({ text: useless ? 'There was no task in your recording.' : messageOf(e) });
    }
    setWaiting(waitingStore.load(accountStore.email));
    setVoice('idle');
  }

  const idle = voice === 'idle' && !draft && drafts.length === 0 && editingId === null && typed === '' && !covered;
  useEffect(() => {
    if (!online || paused || !idle || waiting.length === 0 || keys.length === 0) return;
    const timer = setTimeout(sendWaiting, 1_500); // Whoever opens Done to speak goes first.
    return () => clearTimeout(timer);
  }, [online, paused, idle, waiting, keys.length]);

  async function createFromText(text: string) {
    if (keys.length === 0) {
      review([parseSpeech(text)]);
      setTyped('');
      return;
    }
    setVoice('working');
    try {
      review(await ask({ text }));
    } catch (e) {
      // Typed text can still become a task without Gemini.
      say(messageOf(e));
      review([parseSpeech(text)]);
    }
    setTyped('');
    setVoice('idle');
  }

  async function finishRecording() {
    setVoice('working');
    const audio = await recorder.stop();
    if (audio) return createFromAudio(audio);
    setVoice('idle');
    setMessage({ text: "I didn't hear anything. Try again." });
  }

  async function speak() {
    if (keys.length > 0 && !settings.phoneSpeech) {
      if (!(await recorder.allowed())) return setMessage({ text: 'Allow the microphone to speak your tasks.' });
      try {
        await recorder.start();
        setVoice('recording');
      } catch {
        setMessage({ text: 'The microphone is not available.' });
      }
      return;
    }
    let text: string | null;
    try {
      text = await listenWithPhone(keys.length === 0 ? 'Category, title, then "description"…' : 'Say your task');
    } catch {
      return setMessage({ text: 'This phone has no voice typing. Use Gemini in Settings.' });
    }
    if (text) createFromText(text);
  }

  // The user's data

  async function saveCopy() {
    const saved = await saveFile(`done-tasks-${isoDay(today())}.json`, copyOf(tasks));
    if (saved !== null) say(saved ? `Saved ${countOf(tasks.length)}.` : "The copy couldn't be saved.");
  }

  async function bringBack() {
    const before = login.current;
    const text = await openFile();
    if (text === null || before !== login.current) return;
    const missing = missingFrom(taskStore.load().tasks, text, Date.now());
    if (!missing) return say("This file isn't a copy from Done.");
    if (missing.length === 0) return say('All these tasks are already here.');
    // A deleted task that is still known has to become newer than its deletion.
    const known = new Map(taskStore.load().tasks.map((task) => [task.id, task.updated_at]));
    save(...missing.map((task) => ({ ...task, updated_at: Math.max(task.updated_at, known.get(task.id) ?? 0) })));
    say(`${countOf(missing.length)} brought back.`);
  }

  // Updates

  const [release, setRelease] = useState<Release | null>(null);
  const checkedAt = useRef(0);
  const updater = useUpdater();
  const newVersion = isNew(release) ? release.version : null;

  async function checkForUpdate() {
    const latest = await latestRelease();
    if (latest) {
      checkedAt.current = Date.now();
      setRelease(latest);
    }
    return latest;
  }

  // Looks by itself at most every five minutes; without internet again the next time the app is opened.
  useEffect(() => {
    if (!HAS_UPDATES) return;
    removeUpdateNotice();
    if (Date.now() - checkedAt.current >= 300_000) checkForUpdate();
  }, [starts]);

  const notice = Notifications.useLastNotificationResponse();
  useEffect(() => {
    if (!notice) return;
    // A reminder only opens the app.
    if (HAS_UPDATES && notice.notification.request.identifier === 'update') openPage('update');
    Notifications.clearLastNotificationResponse();
  }, [notice]);

  // Opening and leaving the app

  useEffect(() => {
    // The app works without them.
    startReminders().catch(() => {});
    if (HAS_UPDATES) startUpdateNotices().catch(() => {});
  }, []);
  useEffect(() => {
    // Android shows this question by itself only until the user has answered it.
    if (!showWelcome) Notifications.requestPermissionsAsync().catch(() => {});
  }, [showWelcome]);

  const onAppState = useRef((_: string) => {});
  onAppState.current = (state) => {
    if (state === 'active') {
      setStarts((count) => count + 1);
      setData(taskStore.load()); // A reminder may have completed a task.
    }
    // Android mutes the microphone in the background, so use what was said until then.
    if (state === 'background' && voice === 'recording') finishRecording();
  };
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => onAppState.current(state));
    return () => subscription.remove();
  }, []);

  function goTo(next: number) {
    setTab(next);
    goBack();
    stopSelecting();
    pager.current?.scrollTo({ x: next * width, animated: false });
  }

  // What was chosen in the menu of the app's icon.
  const onOpened = useRef(() => {});
  onOpened.current = () => {
    const start = DonePhone.takeStart();
    if (!start || showWelcome || showLogin || voice !== 'idle') return;
    setPages([]);
    if (tab !== TASKS && tab !== GROUPS) goTo(TASKS);
    // The screen has to be there first.
    setTimeout(() => (start === 'speak' ? speak() : input.current?.focus()), 400);
  };
  useEffect(() => {
    onOpened.current();
    const subscription = DonePhone.addListener('onOpened', () => onOpened.current());
    return () => subscription.remove();
  }, []);

  useBack(goBack, inside && !covered);
  useBack(stopSelecting, selected.length > 0 && !covered);

  if (showWelcome) {
    return (
      <WelcomeScreen
        onStart={() => {
          accountStore.sawWelcome = true;
          setShowWelcome(false);
        }}
      />
    );
  }
  if (showLogin) {
    return (
      <LoginScreen
        owner={loginOwner}
        onLoggedIn={(account, refreshToken) => {
          accountStore.setRefreshToken(account, refreshToken);
          setShowLogin(false);
          switchTo(account);
        }}
        onSkip={() => {
          accountStore.skippedLogin = true;
          setShowLogin(false);
        }}
      />
    );
  }

  const now = today();
  const current = open.filter((task) => !isWaiting(task, now));
  const actions: TaskActions = {
    onToggle: toggle,
    onSkip: skip,
    onEdit: (task) => setEditingId(task.id),
    onDelete: (task) => remove([task]),
    onPoint: (task, line) => {
      const description = togglePoint(task.description, line);
      save({ ...task, description });
      if (!linesOf(description).some((l) => l.done === false)) setFinishedId(task.id);
    },
    onBlocked: (text) => setMessage({ text }),
    history: (task) => historyOf(task, tasks).map((t) => dayOf(t.completed_at!)),
    selected: new Set(selected.map((task) => task.id)),
    onSelect: (task) => {
      const ids = new Set(selected.map((other) => other.id));
      if (!ids.delete(task.id)) ids.add(task.id);
      setSelectedIds(ids);
    },
  };
  const parts = {
    routine,
    onRoutine: (value: boolean) => {
      setRoutine(value);
      stopSelecting();
    },
  };

  const show = (index: number) => {
    if (index === TASKS) return <OpenTasks open={open} actions={actions} {...parts} />;
    if (index === GROUPS) {
      return group === null
        ? <Groups open={open} onGroup={setGroup} />
        : <GroupTasks open={open} group={group} actions={actions} {...parts} />;
    }
    if (index === COMPLETED) return <CompletedTasks tasks={tasks.filter((task) => task.completed_at !== null)} actions={actions} />;
    return category === null
      ? <Dashboard tasks={tasks.filter((t) => !isWaiting(t, now))} period={period} onPeriod={setPeriod} onCategory={setCategory} />
      : <CategoryTasks open={current} category={category} actions={actions} />;
  };

  const editing = tasks.find((task) => task.id === editingId);
  const finished = tasks.find((task) => task.id === finishedId);
  const existing = open.find((task) => task.id === draft?.add_to);
  const same = draft && !createAnyway ? sameTask(draft, open) : undefined;

  function create(parsed: ParsedTask) {
    if (!createAnyway && sameTask(parsed, open)) return setDraft(parsed);
    const task = taskFrom(Date.now(), parsed, today());
    save(task);
    showWhere(task);
    checkNotifications([parsed]);
    closeDraft();
  }

  function createMany(chosen: ParsedTask[]) {
    const time = Date.now();
    const changed = new Map<number, Task>();
    chosen.forEach((parsed, i) => {
      const target = parsed.add_to === null ? undefined : (changed.get(parsed.add_to) ?? open.find((t) => t.id === parsed.add_to));
      const task = target
        ? { ...target, description: addPoints(target.description, parsed.points) }
        : taskFrom(time + i, parsed, today());
      changed.set(task.id, task);
    });
    const list = [...changed.values()];
    save(...list);
    checkNotifications(chosen);
    setRoutine(list.every((task) => task.repeat !== 'NEVER'));
    setDrafts([]);
  }

  function addToExisting(task: Task) {
    const description = addPoints(task.description, draft!.points);
    if (description === task.description) say("That's already in this task.");
    else save({ ...task, description });
    closeDraft();
  }

  return (
    <>
      {page === 'update' && <UpdateScreen release={release} updater={updater} onCheck={checkForUpdate} onBack={closePage} />}
      {page === 'settings' && (
        <SettingsScreen
          settings={settings} onChange={onSettings} usage={usageStore.load(email)} newVersion={newVersion}
          onUpdate={() => openPage('update')} onSaveCopy={saveCopy} onBringBack={bringBack} onBack={closePage}
        />
      )}
      {page === 'profile' && (
        <ProfileScreen profile={email === null ? null : profile} onChange={changeProfile} onBack={closePage}>
          <Secondary>Account</Secondary>
          <AccountCard
            email={email} status={syncStatus}
            expired={email !== null && !accountStore.savedAccounts.includes(email)}
            onLogIn={() => logIn(email)}
            onSwitch={() => (accountStore.savedAccounts.length === 0 ? logIn(email) : setShowAccounts(true))}
            onLogOut={logOut}
            onDelete={() => setQuestion('account')}
          />
        </ProfileScreen>
      )}
      <View
        style={{
          flex: 1, display: page ? 'none' : 'flex', paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right,
        }}
      >
        {selected.length > 0 ? (
          <PageBar title={`${selected.length} selected`} onBack={stopSelecting} backLabel="Stop selecting">
            <Button kind="text" label="Delete" color={colors.error} onPress={() => setQuestion('tasks')} />
          </PageBar>
        ) : (
          <PageBar
            title={category ? CATEGORY_LABEL[category] : group === null ? TABS[tab].label : group || NO_GROUP}
            onBack={inside ? goBack : undefined}
          >
            <IconButton label="Profile" onPress={() => openPage('profile')} disabled={voice !== 'idle'}>
              <Avatar photo={profile.photo} size={32} />
            </IconButton>
            <IconButton icon="settings" label="Settings" onPress={() => openPage('settings')} disabled={voice !== 'idle'} />
          </PageBar>
        )}
        <View style={{ flex: 1 }}>
          {newVersion && (
            <View style={{ paddingHorizontal: 16, paddingTop: 8 }}><UpdateCard version={newVersion} updater={updater} /></View>
          )}
          {waiting.length > 0 && (tab === TASKS || tab === GROUPS) && (
            <WaitingCard
              count={waiting.length} onTry={() => voice === 'idle' && sendWaiting()}
              onDelete={() => voice === 'idle' && setQuestion('recordings')}
            />
          )}
          {/* A swipe changes the page, except inside a group or while tasks are being selected. */}
          <ScrollView
            ref={pager} horizontal pagingEnabled showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled"
            overScrollMode="never" scrollEnabled={!inside && selected.length === 0} style={{ flex: 1 }}
            onLayout={(e) => {
              const wide = e.nativeEvent.layout.width;
              if (wide === 0 || wide === width) return;
              setWidth(wide);
              requestAnimationFrame(() => pager.current?.scrollTo({ x: tab * wide, animated: false }));
            }}
            onMomentumScrollEnd={(e) => width > 0 && setTab(Math.round(e.nativeEvent.contentOffset.x / width))}
          >
            {TABS.map(({ label }, index) => (
              <View key={label} style={{ width }} importantForAccessibility={index === tab ? 'auto' : 'no-hide-descendants'}>
                {width > 0 && Math.abs(index - tab) <= 1 && show(index)}
              </View>
            ))}
          </ScrollView>
          {message && <Snackbar message={message} onClose={() => setMessage(null)} />}
        </View>
        <View style={{ paddingBottom: keyboard || insets.bottom }}>
          {/* Tasks are added on Tasks and Groups; a running recording can always be stopped. */}
          {(tab === TASKS || tab === GROUPS || voice !== 'idle') && (
            <Composer
              voice={voice} text={typed} onText={setTyped} input={input} level={recorder.level} onSpeak={speak} onDone={finishRecording}
              onAdd={() => review([{ ...EMPTY, group: group ?? '' }])}
              onSend={() => createFromText(typed.trim())}
              onCancel={() => {
                recorder.stop();
                setVoice('idle');
              }}
            />
          )}
          {keyboard === 0 && <BottomTabs current={tab} onChange={goTo} />}
        </View>
      </View>

      {showAccounts && (
        <AccountChooser
          accounts={accountStore.savedAccounts} current={email} onClose={() => setShowAccounts(false)}
          onChoose={(account) => {
            setShowAccounts(false);
            switchTo(account);
          }}
          onAdd={() => {
            setShowAccounts(false);
            logIn(null);
          }}
        />
      )}
      {finished && (
        <Confirm
          title="Everything is done" text={`Complete "${finished.title}"?`} action="Complete" cancel="Not yet"
          onClose={() => setFinishedId(null)} onConfirm={() => toggle(finished)}
        />
      )}
      {question === 'recordings' && (
        <Confirm
          title={`Delete ${recordingsOf(waiting.length)}?`} text="This can't be undone." action="Delete" danger
          onClose={() => setQuestion(null)}
          onConfirm={() => {
            waiting.forEach(({ file }) => file.exists && file.delete());
            setWaiting([]);
          }}
        />
      )}
      {question === 'tasks' && (
        <Confirm
          title={`Delete ${countOf(selected.length)}?`} text="This can't be undone." action="Delete" danger
          onClose={() => setQuestion(null)}
          onConfirm={() => {
            remove(selected);
            stopSelecting();
          }}
        />
      )}
      {question === 'account' && (
        <Confirm
          title="Delete your account?" action="Delete" danger
          text={`${email} and all its tasks will be deleted for good. This can't be undone.`}
          onClose={() => setQuestion(null)} onConfirm={deleteAccount}
        />
      )}
      {leaveProblem && (
        <Confirm
          title="Leave this account anyway?" action="Leave"
          text={`${leaveProblem.text}\n\nChanges that aren't saved online yet will be lost.`}
          onClose={() => setLeaveProblem(null)} onConfirm={leaveProblem.leave}
        />
      )}

      {drafts.length > 0 && (
        <ManySheet
          found={drafts} titleOf={(id) => open.find((task) => task.id === id)?.title}
          isHere={(task) => task.add_to === null && sameTask(task, open) !== undefined}
          onClose={() => setDrafts([])} onSave={createMany}
        />
      )}
      {draft && existing && (
        <AddToSheet
          task={existing} draft={draft} onClose={closeDraft} onAdd={() => addToExisting(existing)}
          onNew={() => {
            setCreateAnyway(true);
            setDraft({ ...draft, add_to: null });
          }}
        />
      )}
      {draft && !existing && same && (
        <SameTaskSheet task={same} heard={draft.heard} onKeep={closeDraft} onNew={() => setCreateAnyway(true)} />
      )}
      {draft && !existing && !same && (draft.remind && !changing ? (
        <ReminderSheet task={draft} onClose={closeDraft} onChange={() => setChanging(true)} onCreate={() => create(draft)} />
      ) : (
        <TaskSheet
          heading={draft.title === '' ? 'New task' : 'Create this task?'} action="Create task" initial={draft} groups={groups}
          onClose={closeDraft} onSave={create}
        />
      ))}
      {editing && (
        <TaskSheet
          heading="Edit task" action="Save changes" groups={groups} onClose={() => setEditingId(null)}
          initial={{ ...EMPTY, ...pickText(editing) }}
          onSave={(edit) => {
            const changed = edited(editing, edit, tasks, today());
            save(...changed);
            if (edit.repeat !== editing.repeat) showWhere(changed[0]);
            setEditingId(null);
          }}
        />
      )}
    </>
  );
}

const pickText = ({ title, description, category, group, repeat, remind }: Task) =>
  ({ title, description, category, group, repeat, remind });

function BottomTabs({ current, onChange }: { current: number; onChange: (tab: number) => void }) {
  const colors = useColors();
  return (
    <>
      <Divider style={{ marginHorizontal: 16 }} />
      <Row>
        {TABS.map(({ label, icon }, index) => (
          <Pressable
            key={label}
            onPress={() => onChange(index)}
            accessibilityRole="tab"
            accessibilityLabel={label}
            accessibilityState={{ selected: index === current }}
            android_ripple={{ color: colors.ripple, borderless: true, radius: 32 }}
            style={{ flex: 1, alignItems: 'center', paddingVertical: 14 }}
          >
            <Icon name={icon} color={index === current ? colors.onSurface : colors.outline} />
          </Pressable>
        ))}
      </Row>
    </>
  );
}

/** Recordings made without internet. A tap tries them now. */
const WaitingCard = ({ count, onTry, onDelete }: { count: number; onTry: () => void; onDelete: () => void }) => (
  <View style={{ paddingHorizontal: 16, paddingTop: 8 }}>
    <Card onPress={onTry}>
      <Row>
        <View style={{ flex: 1, gap: 4 }}>
          <CardTitle icon="mic" title={`${recordingsOf(count)} waiting`} />
          <Secondary style={{ paddingLeft: 34 }}>
            {count === 1 ? "Becomes a task when you're online" : "Become tasks when you're online"}
          </Secondary>
        </View>
        <IconButton icon="close" label={`Delete ${recordingsOf(count)}`} onPress={onDelete} />
      </Row>
    </Card>
  </View>
);

/** A short message above the input bar, which goes away by itself. */
function Snackbar({ message, onClose }: { message: Message; onClose: () => void }) {
  const colors = useColors();
  useEffect(() => {
    const timer = setTimeout(onClose, message.long ? 10_000 : 4_000);
    return () => clearTimeout(timer);
  }, [message]);
  const { action } = message;
  return (
    <Row
      style={{
        position: 'absolute', left: 12, right: 12, bottom: 12, minHeight: 48, paddingLeft: 16, paddingRight: 8,
        borderRadius: CARD_RADIUS, backgroundColor: colors.track, elevation: 6,
      }}
    >
      <Txt accessibilityLiveRegion="polite" style={{ flex: 1, paddingVertical: 14 }}>{message.text}</Txt>
      {action && (
        <Button
          kind="text"
          label={action.label}
          color={colors.onSurface}
          onPress={() => {
            onClose();
            action.run();
          }}
        />
      )}
    </Row>
  );
}
