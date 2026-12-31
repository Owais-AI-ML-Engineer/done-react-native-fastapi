import { useState, type ReactElement } from 'react';
import { FlatList, Pressable, ScrollView, View } from 'react-native';

import {
  dayOf, formatAdded, formatDay, formatDue, formatTime, localText, today, weekDates, weekdayName, weekdayOf, weekOf, weekStart,
} from '../logic/dates.ts';
import { nextReminder, remindText } from '../logic/reminders.ts';
import {
  byCategory, byGroup, CATEGORY_LABEL, countOf, groupsOf, isWaiting, linesOf, NO_GROUP, progressOf, repeatDay, repeatLabel,
  type Category, type Task,
} from '../logic/tasks.ts';
import {
  Card, CardMenu, CategoryLabel, DateRow, Divider, IconButton, PriorityMark, Row, Secondary, Segments, Small, Squares, Txt,
  type CardAction,
} from './components.tsx';
import { MonthHistory, Stepper } from './History.tsx';
import { Icon } from './icons.tsx';
import { SwipeToComplete } from './Swipe.tsx';
import { CARD_RADIUS, CATEGORY_COLOR, useColors } from './theme.ts';

export type TaskActions = {
  onToggle: (task: Task) => void;
  onSkip: (task: Task) => void;
  onEdit: (task: Task) => void;
  onDelete: (task: Task) => void;
  /** Crosses off the point on this line of the description, or brings it back. */
  onPoint: (task: Task, line: number) => void;
  /** Says why a task can't be completed now. */
  onBlocked: (reason: string) => void;
  /** The days on which a repeating task was done. */
  history: (task: Task) => number[];
  /** Tasks chosen to be deleted together; while there are any, a tap chooses more. */
  selected: Set<number>;
  onSelect: (task: Task) => void;
};

/** Tasks below a small title. Repeat and group are only shown if the title doesn't say them. */
type Section = { title?: string; tasks: Task[]; showRepeat?: boolean; hideGroup?: boolean };

type RoutineProps = { routine: boolean; onRoutine: (routine: boolean) => void };

/** One section for every group; no title if no task has a group. */
const groupSections = (tasks: Task[]): Section[] =>
  tasks.every((task) => !task.group)
    ? [{ tasks }]
    : byGroup(tasks).map(([title, inside]) => ({ title, tasks: inside, hideGroup: true }));

/** What repeats and what is done once, never mixed. Without repeating tasks there is only one list. */
export function OpenTasks({ open, routine, onRoutine, actions }: { open: Task[]; actions: TaskActions } & RoutineProps) {
  const now = today();
  // Starts again with today on the next day.
  const [chosen, setChosen] = useState({ on: now, day: now });
  const day = chosen.on === now ? chosen.day : now;
  const isToday = day === now;
  const sorted = [...open].sort(byCategory);
  const once = sorted.filter((task) => task.repeat === 'NEVER');
  const repeating = sorted.filter((task) => task.repeat !== 'NEVER');
  if (repeating.length === 0) {
    return once.length === 0
      ? <Hint text="No open tasks. Speak or type one below." />
      : <TaskList sections={groupSections(once)} actions={actions} />;
  }
  const due = repeating.filter((task) => !isWaiting(task, now));
  const top = <RoutineSwitch repeating={due.length} once={once.length} routine={routine} onRoutine={onRoutine} />;
  if (!routine) return <TaskList sections={groupSections(once)} actions={actions} empty="No one-off tasks." top={top} />;

  const plan = (date: number) =>
    repeating.filter((task) =>
      task.repeat === 'DAILY' || repeatDay(task.repeat) === weekdayOf(date) ||
      // Its next time is never more than a week away.
      (task.repeat === 'WEEKLY' && isWaiting(task, now) && weekdayOf(task.due_on) === weekdayOf(date)));
  // A skipped task waits as well, but it isn't done.
  const done = plan(now).filter((task) => isWaiting(task, now) && actions.history(task).includes(now)).length;
  const shown = isToday ? due : plan(day);
  const weekday = weekdayOf(day);
  const sections: Section[] = [
    { title: 'Every day', tasks: shown.filter((task) => task.repeat === 'DAILY') },
    { title: 'Every week', tasks: shown.filter((task) => task.repeat === 'WEEKLY') },
    { title: weekdayName(day), tasks: shown.filter((task) => repeatDay(task.repeat) === weekday) },
    {
      title: 'From earlier', showRepeat: true,
      tasks: shown.filter((task) => repeatDay(task.repeat) !== null && repeatDay(task.repeat) !== weekday),
    },
  ];
  let empty = 'Nothing to do today.';
  if (!isToday) empty = `Nothing planned for ${weekdayName(day)}.`;
  else if (done > 0) empty = 'Your routine is done for today.';
  return (
    <TaskList
      sections={sections} actions={actions} plan={isToday ? undefined : weekdayName(day)} empty={empty}
      top={
        <>
          {top}
          <View style={{ paddingTop: 12 }}>
            <DateRow
              days={weekOf(weekStart(now))} selected={day} onSelect={(date) => setChosen({ on: now, day: date })} dates={false}
              // Daily tasks are on every day anyway.
              marked={(date) => [...plan(date), ...(date === now ? due : [])].some((task) => task.repeat !== 'DAILY')}
            />
          </View>
          {isToday && done + due.length > 0 && (
            <>
              <Secondary style={{ paddingTop: 12 }}>Today  ·  {done} of {done + due.length} done</Secondary>
              <Steps done={done} total={done + due.length} />
            </>
          )}
        </>
      }
    />
  );
}

function RoutineSwitch({ repeating, once, routine, onRoutine }: { repeating: number; once: number } & RoutineProps) {
  return (
    <View style={{ alignSelf: 'flex-start', padding: 4, borderRadius: CARD_RADIUS, backgroundColor: useColors().card }}>
      <Segments options={[[`Routine  ${repeating}`, true], [`One-off  ${once}`, false]]} current={routine} onChange={onRoutine} />
    </View>
  );
}

/** One piece for every task, filled when it is done. */
function Steps({ done, total }: { done: number; total: number }) {
  const colors = useColors();
  return (
    <Row style={{ gap: 4, paddingTop: 12 }}>
      {Array.from({ length: total }, (_, i) => (
        <View key={i} style={{ flex: 1, height: 5, borderRadius: 3, backgroundColor: i < done ? colors.good : colors.line }} />
      ))}
    </Row>
  );
}

/** Shown in the middle of a page that has nothing on it yet. */
const Hint = ({ text }: { text: string }) => (
  <View style={{ flex: 1, padding: 32, alignItems: 'center', justifyContent: 'center' }}><Secondary>{text}</Secondary></View>
);

export function CategoryTasks({ open, category, actions }: { open: Task[]; category: Category; actions: TaskActions }) {
  const tasks = open.filter((task) => task.category === category);
  return (
    <TaskList
      sections={[{ tasks, showRepeat: true }]} actions={actions} empty="Nothing here."
      top={<CategoryLabel category={category} text={countOf(tasks.length)} />}
    />
  );
}

export const FoundTasks = ({ found, actions }: { found: Task[]; actions: TaskActions }) => (
  <TaskList sections={[{ tasks: found, showRepeat: true }]} actions={actions} empty="No tasks found." />
);

/** One tile for every group with open tasks; tasks without a group come last. */
export function Groups({ open, onGroup }: { open: Task[]; onGroup: (group: string) => void }) {
  if (open.length === 0) return <Hint text="Your groups appear here when you add tasks." />;
  const now = today();
  const groups = [...groupsOf(open), ...(open.some((task) => !task.group) ? [''] : [])];
  const rows = groups.flatMap((_, i) => (i % 2 ? [] : [groups.slice(i, i + 2)]));
  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
      {rows.map((row) => (
        <View key={row[0]} style={{ flexDirection: 'row', gap: 12 }}>
          {row.map((group) => {
            const inside = open.filter((task) => task.group === group).sort(byCategory);
            const routine = inside.filter((task) => task.repeat !== 'NEVER').length;
            return (
              <Card key={group} onPress={() => onGroup(group)} style={{ flex: 1, minHeight: 136, justifyContent: 'space-between' }}>
                <Squares tasks={inside.map((task) => ({ category: task.category, due: !isWaiting(task, now) }))} />
                <View style={{ paddingTop: 20, gap: 6 }}>
                  <Txt bold="500">{group || NO_GROUP}</Txt>
                  <Small>{countOf(inside.length)}{routine > 0 && `  ·  ${routine} routine`}</Small>
                </View>
              </Card>
            );
          })}
          {row.length === 1 && <View style={{ flex: 1, padding: 16 }} />}
        </View>
      ))}
    </ScrollView>
  );
}

/** Every task of a [group], also those waiting for their next day. */
export function GroupTasks({ open, group, routine, onRoutine, actions }: {
  open: Task[];
  group: string;
  actions: TaskActions;
} & RoutineProps) {
  const now = today();
  const inside = open.filter((task) => task.group === group)
    .sort((a, b) => Number(isWaiting(a, now)) - Number(isWaiting(b, now)) || byCategory(a, b));
  if (inside.length === 0) return <Hint text="Everything here is done." />;
  const once = inside.filter((task) => task.repeat === 'NEVER');
  const repeating = inside.filter((task) => task.repeat !== 'NEVER');
  const both = once.length > 0 && repeating.length > 0;
  const tasks = both ? (routine ? repeating : once) : inside;
  return (
    <TaskList
      sections={[{ tasks, showRepeat: true, hideGroup: true }]} actions={actions} inGroup
      top={both ? <RoutineSwitch repeating={repeating.length} once={once.length} routine={routine} onRoutine={onRoutine} /> : undefined}
    />
  );
}

/**
 * Open tasks below [top]. Tapping a card shows its details, one at a time.
 * Tasks of a [plan] are for another weekday, so they can't be completed.
 */
function TaskList({ sections, actions, plan, empty = '', top, inGroup = false }: {
  sections: Section[];
  actions: TaskActions;
  plan?: string;
  empty?: string;
  top?: ReactElement;
  inGroup?: boolean;
}) {
  const now = today();
  const [openId, setOpenId] = useState<number | null>(null);
  const [historyId, setHistoryId] = useState<number | null>(null);
  const rows = sections.filter((section) => section.tasks.length > 0).flatMap((section) => [
    ...(section.title ? [section.title] : []),
    ...section.tasks.map((task) => ({ task, section })),
  ]);
  return (
    <FlatList
      data={rows}
      keyExtractor={(row) => (typeof row === 'string' ? row : String(row.task.id))}
      contentContainerStyle={{ padding: 16, gap: 12 }}
      keyboardShouldPersistTaps="handled"
      ListHeaderComponent={top && <View>{top}</View>}
      ListEmptyComponent={empty ? <Secondary style={{ paddingVertical: 64, textAlign: 'center' }}>{empty}</Secondary> : undefined}
      renderItem={({ item }) => {
        if (typeof item === 'string') return <Txt bold="500" style={{ paddingLeft: 4, paddingTop: 16 }}>{item}</Txt>;
        const { task, section } = item;
        const waiting = plan !== undefined || isWaiting(task, now);
        return (
          <SwipeToComplete
            enabled={actions.selected.size === 0}
            blocked={waiting}
            onBlocked={() => actions.onBlocked(plan ? `Planned for ${plan}` : `Next time: ${formatDue(task.due_on)}`)}
            onComplete={() => actions.onToggle(task)}
          >
            <TaskCard
              task={task} actions={actions} waiting={waiting} plan={plan !== undefined} showPoints={inGroup}
              showGroup={!section.hideGroup} showRepeat={section.showRepeat ?? false}
              open={openId === task.id && task.description !== ''}
              history={historyId === task.id && task.repeat !== 'NEVER'}
              onHistory={() => setHistoryId(historyId === task.id ? null : task.id)}
              onPress={() => {
                if (actions.selected.size > 0) actions.onSelect(task);
                else setOpenId(openId === task.id ? null : task.id);
              }}
            />
          </SwipeToComplete>
        );
      }}
    />
  );
}

function TaskCard({ task, actions, open, history, waiting, plan, showPoints, showGroup, showRepeat, onHistory, onPress }: {
  task: Task;
  actions: TaskActions;
  open: boolean;
  history: boolean;
  waiting: boolean;
  plan: boolean;
  showPoints: boolean;
  showGroup: boolean;
  showRepeat: boolean;
  onHistory: () => void;
  onPress: () => void;
}) {
  const colors = useColors();
  const selecting = actions.selected.size > 0;
  const now = Date.now();
  const repeats = task.repeat !== 'NEVER';
  const progress = progressOf(task.description);
  const about = [
    nextReminder(task, localText(now)) && remindText(task.remind, task.repeat, dayOf(now)),
    showGroup && task.group,
    showRepeat && repeats && `↻ ${repeatLabel(task.repeat)}`,
    progress,
    waiting && !plan && `Next: ${formatDue(task.due_on)}`,
  ].filter(Boolean).join('  ·  ');
  const menu: CardAction[] = [
    ...(waiting || !repeats ? [] : [{ label: 'Skip today', icon: 'skip', run: () => actions.onSkip(task) } as const]),
    { label: 'Edit', icon: 'edit', run: () => actions.onEdit(task) },
    { label: 'Delete', icon: 'delete', run: () => actions.onDelete(task) },
  ];
  return (
    <Card
      onPress={onPress} onLongPress={() => actions.onSelect(task)} selected={actions.selected.has(task.id)}
      // For people who can't slide the card.
      onComplete={waiting ? undefined : () => actions.onToggle(task)}
      style={{ paddingVertical: 14, paddingRight: 4 }}
    >
      <Row>
        <PriorityMark category={task.category} />
        <View style={{ flex: 1, paddingLeft: 16, gap: 6 }}>
          <Txt bold="500" color={waiting && !plan ? colors.secondary : undefined}>{task.title}</Txt>
          {about !== '' && <Small>{about}</Small>}
        </View>
        {repeats && !selecting && (
          <IconButton label="History" onPress={onHistory}>
            <Icon name="calendar" size={18} color={history ? colors.onSurface : colors.secondary} />
          </IconButton>
        )}
        {selecting ? <View style={{ width: 48, height: 48 }} /> : <CardMenu actions={menu} />}
      </Row>
      {/* Inside a group, points are always visible. */}
      {(open || (showPoints && progress !== null)) && (
        <>
          <Divider style={{ marginTop: 14, marginRight: 12, marginBottom: 12 }} />
          <Description task={task} enabled={!selecting && !waiting} onPoint={(line) => actions.onPoint(task, line)} />
        </>
      )}
      {open && (
        <Row style={{ paddingTop: 16, paddingRight: 12 }}>
          <View style={{ flex: 1 }}><CategoryLabel category={task.category} /></View>
          <Small>Added {formatAdded(task.id)}</Small>
        </Row>
      )}
      {history && (
        <>
          <Divider style={{ marginTop: 14, marginRight: 12, marginBottom: 8 }} />
          <MonthHistory done={actions.history(task)} />
        </>
      )}
    </Card>
  );
}

function Description({ task, enabled, onPoint }: { task: Task; enabled: boolean; onPoint?: (line: number) => void }) {
  const colors = useColors();
  return linesOf(task.description).map(({ text, done }, index) => {
    if (done === null) return <Txt key={index} color={colors.secondary} style={{ paddingRight: 12 }}>{text}</Txt>;
    return (
      <Pressable
        key={index}
        disabled={!enabled}
        onPress={() => onPoint?.(index)}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: done, disabled: !enabled }}
        android_ripple={{ color: colors.ripple }}
        style={{ minHeight: 44, paddingRight: 12, gap: 8, flexDirection: 'row', alignItems: 'center', borderRadius: CARD_RADIUS, overflow: 'hidden' }}
      >
        <View style={{ width: 20, height: 20, alignItems: 'center', justifyContent: 'center' }}>
          {done
            ? <Icon name="check" size={16} color={colors.good} />
            : <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: colors.secondary }} />}
        </View>
        <Txt color={done ? colors.secondary : colors.onSurface} style={{ flex: 1, textDecorationLine: done ? 'line-through' : 'none' }}>
          {text}
        </Txt>
      </Pressable>
    );
  });
}

type FinishedRow = { day: number; empty?: boolean } | { task: Task; last: boolean };

/** History of finished tasks week by week, as a line through every day. One day can be chosen. */
export function CompletedTasks({ tasks, actions }: { tasks: Task[]; actions: TaskActions }) {
  const [weeksAgo, setWeeksAgo] = useState(0);
  const [chosen, setChosen] = useState<number | null>(null);
  const [openId, setOpenId] = useState<number | null>(null);
  if (tasks.length === 0) return <Hint text="Tasks you complete appear here." />;
  const byDay = new Map<number, Task[]>();
  for (const task of [...tasks].sort((a, b) => a.completed_at! - b.completed_at!)) {
    const day = dayOf(task.completed_at!);
    byDay.set(day, [...(byDay.get(day) ?? []), task]);
  }
  const monday = weekStart(today()) - 7 * weeksAgo;
  const week = weekOf(monday);
  const days = chosen === null ? week.filter((day) => byDay.has(day)).reverse() : [monday + chosen];
  const rows = days.flatMap((day): FinishedRow[] => {
    const finished = byDay.get(day) ?? [];
    return [{ day, empty: finished.length === 0 }, ...finished.map((task, i) => ({ task, last: i === finished.length - 1 }))];
  });
  const show = (weeks: number) => {
    setWeeksAgo(weeks);
    setChosen(null);
  };
  return (
    <FlatList
      data={rows}
      keyExtractor={(row) => ('task' in row ? String(row.task.id) : `day${row.day}`)}
      contentContainerStyle={{ padding: 16 }}
      ListHeaderComponent={
        <View>
          <Stepper
            what="week" canGoBack={[...byDay.keys()].some((day) => day < monday)} canGoOn={weeksAgo > 0}
            onBack={() => show(weeksAgo + 1)} onForward={() => show(weeksAgo - 1)}
          >
            <Txt bold="500">{['This week', 'Last week'][weeksAgo] ?? `${weeksAgo} weeks ago`}</Txt>
            <Small style={{ marginTop: 4 }}>
              {weekDates(monday)}  ·  {countOf(week.reduce((sum, day) => sum + (byDay.get(day)?.length ?? 0), 0))}
            </Small>
          </Stepper>
          <View style={{ paddingTop: 20 }}>
            <DateRow
              days={week} selected={chosen === null ? null : monday + chosen} marked={(day) => byDay.has(day)}
              onSelect={(day) => setChosen(day - monday === chosen ? null : day - monday)}
            />
          </View>
          {days.length === 0 && <Secondary style={{ paddingTop: 32 }}>Nothing completed in this week.</Secondary>}
        </View>
      }
      renderItem={({ item }) => {
        if (!('task' in item)) {
          return (
            <View style={{ paddingTop: 32, paddingBottom: 12, gap: 16 }}>
              <Secondary>{formatDay(item.day)}</Secondary>
              {item.empty && <Secondary>Nothing completed on this day.</Secondary>}
            </View>
          );
        }
        const { task, last } = item;
        return (
          <FinishedTask
            task={task} last={last} open={openId === task.id && task.description !== ''} actions={actions}
            onPress={() => {
              if (actions.selected.size > 0) actions.onSelect(task);
              else setOpenId(openId === task.id ? null : task.id);
            }}
          />
        );
      }}
    />
  );
}

function FinishedTask({ task, last, open, actions, onPress }: {
  task: Task;
  last: boolean;
  open: boolean;
  actions: TaskActions;
  onPress: () => void;
}) {
  const colors = useColors();
  const selected = actions.selected.has(task.id);
  return (
    <Pressable
      onPress={onPress}
      onLongPress={() => actions.onSelect(task)}
      accessibilityState={{ selected }}
      style={{ flexDirection: 'row', paddingLeft: 8, borderRadius: CARD_RADIUS, backgroundColor: selected ? colors.raised : undefined }}
    >
      {!last && <View style={{ position: 'absolute', left: 13.5, top: 38, bottom: -18, width: 1, backgroundColor: colors.line }} />}
      <View style={{ width: 12, height: 12, marginTop: 22, borderRadius: 4, backgroundColor: CATEGORY_COLOR[task.category] }} />
      <View style={{ flex: 1, paddingLeft: 16, paddingVertical: 18, gap: 6 }}>
        <Txt bold="500">{task.title}</Txt>
        <Small>{[formatTime(task.completed_at!), task.group].filter(Boolean).join('  ·  ')}</Small>
        {open && (
          <View style={{ paddingTop: 6, gap: 6 }}>
            <Description task={task} enabled={false} />
            <CategoryLabel category={task.category} text={CATEGORY_LABEL[task.category]} />
          </View>
        )}
      </View>
      {actions.selected.size > 0 ? <View style={{ width: 48 }} /> : (
        <CardMenu
          actions={[
            { label: 'Restore', icon: 'restore', run: () => actions.onToggle(task) },
            { label: 'Delete', icon: 'delete', run: () => actions.onDelete(task) },
          ]}
        />
      )}
    </Pressable>
  );
}
