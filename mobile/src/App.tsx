import * as Notifications from 'expo-notifications';
import { setStatusBarStyle } from 'expo-status-bar';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Pressable, ToastAndroid, useColorScheme, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';

import { Cloud, createTask, messageOf } from './logic/api.ts';
import { parseSpeech } from './logic/speechParser.ts';
import type { Period } from './logic/stats.ts';
import { CATEGORY_LABEL, countOf, merge, type Category, type ParsedTask, type Task } from './logic/tasks.ts';
import {
  accountStore, moveFromOldApp, NO_PROFILE, profileStore, settingsStore, taskStore, type Profile, type Settings,
} from './storage.ts';
import { Button, Confirm, Divider, Heading, IconButton, Row, Secondary, Txt, useBack, useKeyboardHeight } from './ui/components.tsx';
import { Composer, type Voice } from './ui/Composer.tsx';
import { Dashboard, PeriodPicker } from './ui/Dashboard.tsx';
import { Icon, type IconName } from './ui/icons.tsx';
import { AccountCard, AccountChooser, LoginScreen } from './ui/Login.tsx';
import { Avatar, ProfileScreen } from './ui/Profile.tsx';
import { SettingsScreen } from './ui/Settings.tsx';
import { CategoryTasks, CompletedTasks, OpenTasks } from './ui/TaskLists.tsx';
import { TaskSheet } from './ui/TaskSheet.tsx';
import { COLORS, ColorsContext, useColors } from './ui/theme.ts';
import { UpdateCard, UpdateScreen, useUpdater } from './ui/Update.tsx';
import { isNew, latestRelease, removeUpdateNotice, startUpdateNotices, type Release } from './updates.ts';
import { listenWithPhone, useRecorder } from './voice.ts';

moveFromOldApp();

const TABS = {
  tasks: { label: 'Tasks', icon: 'tasks' },
  dashboard: { label: 'Dashboard', icon: 'dashboard' },
  completed: { label: 'Completed', icon: 'completed' },
} satisfies Record<string, { label: string; icon: IconName }>;

type Tab = keyof typeof TABS;
type Page = 'settings' | 'update' | 'profile';
type Message = { text: string; retry?: () => void };

export function App() {
  const [settings, setSettings] = useState(() => settingsStore.load(accountStore.email));
  const system = useColorScheme();
  const dark = settings.theme === 'SYSTEM' ? system !== 'light' : settings.theme === 'DARK';
  const colors = dark ? COLORS.dark : COLORS.light;
  useEffect(() => setStatusBarStyle(dark ? 'light' : 'dark'), [dark]);
  return (
    <SafeAreaProvider>
      <ColorsContext value={colors}>
        <View style={{ flex: 1, backgroundColor: colors.background }}>
          <Main
            settings={settings}
            onSettings={(changed) => {
              setSettings(changed);
              settingsStore.save(changed, accountStore.email);
            }}
            onAccountChange={() => setSettings(settingsStore.load(accountStore.email))}
          />
        </View>
      </ColorsContext>
    </SafeAreaProvider>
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
  const { apiKeys: keys } = settings;

  // Includes deleted tasks, which other phones still have to hear about. The ref is always up to date.
  const [allTasks, setAllTasks] = useState(taskStore.load);
  const latestTasks = useRef(allTasks);
  const tasks = useMemo(() => allTasks.filter((task) => !task.deleted), [allTasks]);

  const [email, setEmail] = useState(accountStore.email);
  const [profile, setProfile] = useState(() => (email ? profileStore.load(email) : NO_PROFILE));
  // Counts logins, so that logging in to the same account again uses the new session.
  const [logins, setLogins] = useState(0);
  const cloud = useMemo(
    () =>
      new Cloud(email && accountStore.refreshToken(email), (token) => {
        if (email) accountStore.setRefreshToken(email, token);
      }),
    [email, logins],
  );
  const [syncStatus, setSyncStatus] = useState('');
  const [starts, setStarts] = useState(0); // How often the app was opened

  // The account that has to log in again; null for any account.
  const [loginOwner, setLoginOwner] = useState(email);
  const [showLogin, setShowLogin] = useState(email === null && !accountStore.skippedLogin);
  const [showAccounts, setShowAccounts] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<'account' | 'tasks' | null>(null);
  // Why the account can't be left safely, and what to do if the user wants it anyway.
  const [leaveProblem, setLeaveProblem] = useState<{ text: string; leave: () => void } | null>(null);

  const [pages, setPages] = useState<Page[]>([]);
  const page = pages.at(-1);
  const openPage = (next: Page) => setPages((open) => (open.includes(next) ? open : [...open, next]));
  const closePage = () => setPages((open) => open.slice(0, -1));

  const [tab, setTab] = useState<Tab>('tasks');
  const [period, setPeriod] = useState<Period>('week');
  const [category, setCategory] = useState<Category | null>(null); // The matrix card opened from the dashboard
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [voice, setVoice] = useState<Voice>('idle');
  const [typed, setTyped] = useState('');
  const [draft, setDraft] = useState<ParsedTask | null>(null); // The task waiting for confirmation
  const [editingId, setEditingId] = useState<number | null>(null);
  const [message, setMessage] = useState<Message | null>(null);

  // Only tasks on the open screen, in case another phone has just changed one.
  const selected = tasks.filter(
    (task) =>
      selectedIds.has(task.id) &&
      (task.completed_at !== null) === (tab === 'completed') &&
      (category === null || task.category === category),
  );
  const stopSelecting = () => setSelectedIds(new Set());

  // Tasks

  function saveAll(changed: Task[]) {
    latestTasks.current = changed;
    setAllTasks(changed);
    taskStore.save(changed);
  }

  function save(...changed: Task[]) {
    // Always later than the last change, even if the phone's clock was set back.
    const now = Date.now();
    const dated = changed.map((task) => ({ ...task, updated_at: Math.max(now, task.updated_at + 1) }));
    saveAll(merge(latestTasks.current, dated));
  }

  const remove = (unwanted: Task[]) =>
    save(...unwanted.map((task) => ({ ...task, title: '', description: '', deleted: true })));

  // Syncing

  /** Returns false if the tasks changed meanwhile, so that they are not all online yet. */
  async function sync(isCurrent = () => true): Promise<boolean> {
    const sent = latestTasks.current;
    const online = await cloud.sync(sent);
    if (!isCurrent()) return false;
    const complete = latestTasks.current === sent;
    const merged = merge(latestTasks.current, online);
    if (JSON.stringify(merged) !== JSON.stringify(latestTasks.current)) saveAll(merged);
    return complete;
  }

  // Runs after every change and whenever the app is opened.
  useEffect(() => {
    if (!email) return;
    let current = true;
    const timer = setTimeout(async () => {
      setSyncStatus('Syncing…');
      let status = 'Synced';
      try {
        await sync(() => current);
      } catch (e) {
        status = messageOf(e);
      }
      if (current) setSyncStatus(status);
    }, 1_000);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [cloud, allTasks, starts]);

  // Accounts

  /** Opens [account]; tasks that are still on the phone become part of it. */
  function enter(account: string | null) {
    accountStore.email = account;
    setEmail(account);
    setProfile(account ? profileStore.load(account) : NO_PROFILE);
    setLogins((count) => count + 1);
    setSyncStatus('');
    onAccountChange();
  }

  /** Clears the tasks from this phone, once they are all online, and then does [next]. */
  async function leaveAccount(next: () => void) {
    const leave = () => {
      saveAll([]);
      next();
    };
    try {
      while (!(await sync())); // Again if something changed meanwhile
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
      cloud.logOut();
    });

  async function deleteAccount() {
    const account = email!;
    try {
      await cloud.deleteAccount();
      saveAll([]);
      profileStore.delete(account);
      settingsStore.deleteKeysOf(account);
      enter(null);
      ToastAndroid.show('Your account was deleted.', ToastAndroid.LONG);
    } catch (e) {
      ToastAndroid.show(messageOf(e), ToastAndroid.LONG);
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

  async function createFromAudio(audio: string) {
    setVoice('working');
    try {
      setDraft(await createTask(keys, { audio }, settings.ai));
    } catch (e) {
      setMessage({ text: messageOf(e), retry: () => createFromAudio(audio) });
    }
    setVoice('idle');
  }

  async function createFromText(text: string) {
    if (keys.length === 0) {
      setDraft(parseSpeech(text));
      setTyped('');
      return;
    }
    setVoice('working');
    try {
      setDraft(await createTask(keys, { text }, settings.ai));
    } catch (e) {
      // Typed text can still become a task without Gemini.
      ToastAndroid.show(messageOf(e), ToastAndroid.LONG);
      setDraft(parseSpeech(text));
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
    removeUpdateNotice();
    if (Date.now() - checkedAt.current >= 300_000) checkForUpdate();
  }, [starts]);

  useEffect(() => {
    startUpdateNotices().catch(() => {}); // The app works without them.
  }, []);

  const notice = Notifications.useLastNotificationResponse();
  useEffect(() => {
    if (!notice) return;
    openPage('update');
    Notifications.clearLastNotificationResponse();
  }, [notice]);

  // Opening and leaving the app

  const onAppState = useRef((_: string) => {});
  onAppState.current = (state) => {
    if (state === 'active') setStarts((count) => count + 1);
    // Android mutes the microphone in the background, so use what was said until then.
    if (state === 'background' && voice === 'recording') finishRecording();
  };
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => onAppState.current(state));
    return () => subscription.remove();
  }, []);

  useBack(() => setCategory(null), category !== null && !page && !showLogin);
  useBack(stopSelecting, selected.length > 0 && !page && !showLogin);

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

  const open = tasks.filter((task) => task.completed_at === null);
  const editing = tasks.find((task) => task.id === editingId);
  const actions = {
    onToggle: (task: Task) => save({ ...task, completed_at: task.completed_at === null ? Date.now() : null }),
    onEdit: (task: Task) => setEditingId(task.id),
    onDelete: (task: Task) => remove([task]),
    selected: new Set(selected.map((task) => task.id)),
    onSelect: (task: Task) => {
      const ids = new Set(selected.map((other) => other.id));
      if (!ids.delete(task.id)) ids.add(task.id);
      setSelectedIds(ids);
    },
  };

  return (
    <>
      {page === 'update' && (
        <UpdateScreen release={release} updater={updater} onCheck={checkForUpdate} onBack={closePage} />
      )}
      {page === 'settings' && (
        <SettingsScreen
          settings={settings} onChange={onSettings} newVersion={newVersion} onUpdate={() => openPage('update')}
          onBack={closePage}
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
            onDelete={() => setConfirmDelete('account')}
          />
        </ProfileScreen>
      )}
      {!page && (
        <View style={{ flex: 1, paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right }}>
          {selected.length > 0 ? (
            <Row style={{ paddingHorizontal: 4 }}>
              <IconButton icon="back" label="Stop selecting" onPress={stopSelecting} />
              <Heading style={{ flex: 1 }}>{selected.length} selected</Heading>
              <Button kind="text" label="Delete" color={colors.error} onPress={() => setConfirmDelete('tasks')} />
            </Row>
          ) : (
            <Row style={{ paddingLeft: category ? 4 : 16, paddingRight: 4 }}>
              {category && <IconButton icon="back" label="Back to dashboard" onPress={() => setCategory(null)} />}
              <Heading style={{ flex: 1 }}>{category ? CATEGORY_LABEL[category] : TABS[tab].label}</Heading>
              {tab === 'dashboard' && !category && <PeriodPicker period={period} onChange={setPeriod} />}
              <IconButton label="Profile" onPress={() => openPage('profile')} disabled={voice !== 'idle'}>
                <Avatar photo={profile.photo} size={32} />
              </IconButton>
              <IconButton icon="settings" label="Settings" onPress={() => openPage('settings')} disabled={voice !== 'idle'} />
            </Row>
          )}
          <View style={{ flex: 1 }}>
            {newVersion && (
              <View style={{ paddingHorizontal: 16, paddingTop: 8 }}>
                <UpdateCard version={newVersion} updater={updater} />
              </View>
            )}
            {tab === 'tasks' && <OpenTasks open={open} actions={actions} />}
            {tab === 'dashboard' && category && <CategoryTasks open={open} category={category} actions={actions} />}
            {tab === 'dashboard' && !category && <Dashboard tasks={tasks} period={period} onCategory={setCategory} />}
            {tab === 'completed' && (
              <CompletedTasks tasks={tasks.filter((task) => task.completed_at !== null)} actions={actions} />
            )}
            {message && <Snackbar message={message} onClose={() => setMessage(null)} />}
          </View>
          <View style={{ paddingBottom: keyboard || insets.bottom }}>
            <Composer
              voice={voice} text={typed} onText={setTyped} onSpeak={speak} onDone={finishRecording}
              onAdd={() => setDraft({ title: '', description: '', category: null })}
              onSend={() => createFromText(typed.trim())}
              onCancel={() => {
                recorder.stop();
                setVoice('idle');
              }}
            />
            {keyboard === 0 && (
              <BottomTabs
                current={tab}
                onChange={(next) => {
                  setTab(next);
                  setCategory(null);
                  stopSelecting();
                }}
              />
            )}
          </View>
        </View>
      )}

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
      {confirmDelete === 'tasks' && (
        <Confirm
          title={`Delete ${countOf(selected.length)}?`} text="This can't be undone." action="Delete" danger
          onClose={() => setConfirmDelete(null)}
          onConfirm={() => {
            remove(selected);
            stopSelecting();
          }}
        />
      )}
      {confirmDelete === 'account' && (
        <Confirm
          title="Delete your account?" action="Delete" danger
          text={`${email} and all its tasks will be deleted for good. This can't be undone.`}
          onClose={() => setConfirmDelete(null)} onConfirm={deleteAccount}
        />
      )}
      {leaveProblem && (
        <Confirm
          title="Leave this account anyway?" action="Leave"
          text={`${leaveProblem.text}\n\nChanges that aren't saved online yet will be lost.`}
          onClose={() => setLeaveProblem(null)} onConfirm={leaveProblem.leave}
        />
      )}
      {draft && (
        <TaskSheet
          heading={draft.title === '' ? 'New task' : 'Create this task?'} action="Create task" initial={draft}
          onClose={() => setDraft(null)}
          onSave={(title, description, chosen) => {
            const id = Date.now();
            save({ id, title, description, category: chosen, completed_at: null, updated_at: id, deleted: false });
            setDraft(null);
          }}
        />
      )}
      {editing && (
        <TaskSheet
          heading="Edit task" action="Save changes" initial={editing} onClose={() => setEditingId(null)}
          onSave={(title, description, chosen) => {
            save({ ...editing, title, description, category: chosen });
            setEditingId(null);
          }}
        />
      )}
    </>
  );
}

function BottomTabs({ current, onChange }: { current: Tab; onChange: (tab: Tab) => void }) {
  const colors = useColors();
  return (
    <>
      <Divider style={{ marginHorizontal: 16 }} />
      <Row>
        {(Object.keys(TABS) as Tab[]).map((tab) => {
          const color = tab === current ? colors.onSurface : colors.secondary;
          return (
            <Pressable
              key={tab}
              onPress={() => onChange(tab)}
              accessibilityRole="tab"
              accessibilityState={{ selected: tab === current }}
              android_ripple={{ color: colors.ripple }}
              style={{ flex: 1, alignItems: 'center', paddingVertical: 10 }}
            >
              <Icon name={TABS[tab].icon} color={color} />
              <Txt kind="small" color={color}>{TABS[tab].label}</Txt>
            </Pressable>
          );
        })}
      </Row>
    </>
  );
}

/** A short message above the input bar, which goes away by itself. */
function Snackbar({ message, onClose }: { message: Message; onClose: () => void }) {
  const colors = useColors();
  useEffect(() => {
    const timer = setTimeout(onClose, message.retry ? 10_000 : 4_000);
    return () => clearTimeout(timer);
  }, [message]);
  return (
    <Row
      style={{
        position: 'absolute', left: 12, right: 12, bottom: 12, minHeight: 48, paddingLeft: 16, paddingRight: 8,
        borderRadius: 4, backgroundColor: colors.inverse, elevation: 6,
      }}
    >
      <Txt accessibilityLiveRegion="polite" color={colors.onInverse} style={{ flex: 1, paddingVertical: 14 }}>
        {message.text}
      </Txt>
      {message.retry && (
        <Button
          kind="text"
          label="Retry"
          color={colors.onInverse}
          onPress={() => {
            onClose();
            message.retry!();
          }}
        />
      )}
    </Row>
  );
}
