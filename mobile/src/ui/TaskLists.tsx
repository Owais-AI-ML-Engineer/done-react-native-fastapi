import { useState, type ReactElement } from 'react';
import { FlatList, View } from 'react-native';

import { dayOf } from '../logic/stats.ts';
import { CATEGORY_LABEL, countOf, type Category, type Task } from '../logic/tasks.ts';
import { Card, CategoryLabel, Divider, Dot, Heading, MoreMenu, Row, Secondary, Txt } from './components.tsx';
import { Icon } from './icons.tsx';
import { CATEGORY_COLOR, useColors } from './theme.ts';

export type TaskActions = {
  onToggle: (task: Task) => void;
  onEdit: (task: Task) => void;
  onDelete: (task: Task) => void;
  /** Tasks chosen to be deleted together; while there are any, a tap chooses more. */
  selected: Set<number>;
  onSelect: (task: Task) => void;
};

export const OpenTasks = ({ open, actions }: { open: Task[]; actions: TaskActions }) => {
  const order = Object.keys(CATEGORY_LABEL);
  const sorted = [...open].sort((a, b) => order.indexOf(a.category) - order.indexOf(b.category));
  return <TaskList rows={sorted} actions={actions} />;
};

export const CategoryTasks = ({ open, category, actions }: { open: Task[]; category: Category; actions: TaskActions }) => {
  const matching = open.filter((task) => task.category === category);
  return (
    <TaskList
      rows={matching}
      actions={actions}
      top={<CategoryLabel category={category} text={countOf(matching.length)} />}
    />
  );
};

/** History of finished tasks by day, most recent first. */
export const CompletedTasks = ({ tasks, actions }: { tasks: Task[]; actions: TaskActions }) => {
  const rows: (Task | string)[] = [];
  let day = '';
  for (const task of [...tasks].sort((a, b) => b.completed_at! - a.completed_at!)) {
    const name = formatDay(new Date(task.completed_at!));
    if (name !== day) rows.push(name);
    day = name;
    rows.push(task);
  }
  return (
    <TaskList
      rows={rows}
      actions={actions}
      top={
        <Card>
          <Secondary>Total completed</Secondary>
          <Heading style={{ paddingTop: 8 }}>{countOf(tasks.length)}</Heading>
        </Card>
      }
    />
  );
};

/** Cards with optional headers between them. Tapping a card shows its details, one at a time. */
function TaskList({ rows, actions, top }: { rows: (Task | string)[]; actions: TaskActions; top?: ReactElement }) {
  const [openId, setOpenId] = useState<number | null>(null);
  return (
    <FlatList
      style={{ flex: 1 }}
      data={rows}
      extraData={[openId, actions]}
      keyExtractor={(row) => (typeof row === 'string' ? row : `${row.id}`)}
      contentContainerStyle={{ padding: 16, gap: 12 }}
      keyboardShouldPersistTaps="handled"
      ListHeaderComponent={top}
      renderItem={({ item }) =>
        typeof item === 'string' ? (
          <Secondary style={{ paddingTop: 8 }}>{item}</Secondary>
        ) : (
          <TaskCard
            task={item}
            open={item.id === openId}
            actions={actions}
            onPress={() => {
              if (actions.selected.size > 0) actions.onSelect(item);
              else setOpenId(item.id === openId ? null : item.id);
            }}
          />
        )
      }
    />
  );
}

function TaskCard({ task, open, actions, onPress }: {
  task: Task;
  open: boolean;
  actions: TaskActions;
  onPress: () => void;
}) {
  const colors = useColors();
  const done = task.completed_at !== null;
  const menu: [string, () => void][] = [
    [done ? 'Restore' : 'Complete', () => actions.onToggle(task)],
    ...(done ? [] : [['Edit', () => actions.onEdit(task)] as [string, () => void]]),
    ['Select', () => actions.onSelect(task)],
    ['Delete', () => actions.onDelete(task)],
  ];
  return (
    <Card
      onPress={onPress}
      onLongPress={() => actions.onSelect(task)}
      selected={actions.selected.has(task.id)}
      // The menu button brings its own space at the top and right.
      style={{ paddingTop: 4, paddingRight: 4 }}
    >
      <Row>
        <Txt bold="500" style={{ flex: 1 }}>{task.title}</Txt>
        {actions.selected.size > 0 ? <View style={{ width: 48, height: 48 }} /> : <MoreMenu actions={menu} />}
      </Row>
      <Row style={{ paddingRight: 12 }}>
        <Dot color={CATEGORY_COLOR[task.category]} />
        <Txt kind="small" color={colors.secondary} style={{ flex: 1, paddingHorizontal: 8 }}>
          {CATEGORY_LABEL[task.category]}
        </Txt>
        <Icon name="clock" size={16} color={colors.secondary} />
        <Txt kind="small" color={colors.secondary} style={{ paddingLeft: 4 }}>
          {done ? formatTime(task.completed_at!) : `Added ${formatAdded(task.id)}`}
        </Txt>
      </Row>
      {open && (
        <View style={{ paddingRight: 12 }}>
          <Divider style={{ marginVertical: 12 }} />
          <Txt color={colors.secondary}>{task.description || 'No description'}</Txt>
          {done && (
            <Txt kind="small" color={colors.secondary} style={{ paddingTop: 8 }}>Added {formatAdded(task.id)}</Txt>
          )}
        </View>
      )}
    </Card>
  );
}

const isSameDay = (a: Date, b: Date) => dayOf(a).getTime() === dayOf(b).getTime();

const formatTime = (time: number) =>
  new Date(time).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

/** The time for today's tasks, otherwise the date. */
function formatAdded(time: number) {
  const date = new Date(time);
  if (isSameDay(date, new Date())) return formatTime(time);
  return `${date.getDate()} ${date.toLocaleDateString(undefined, { month: 'short' })}`;
}

function formatDay(day: Date) {
  const today = new Date();
  let name = day.toLocaleDateString(undefined, { weekday: 'long' });
  if (isSameDay(day, today)) name = 'Today';
  if (isSameDay(day, dayOf(today, -1))) name = 'Yesterday';
  const year = day.getFullYear() === today.getFullYear() ? '' : ` ${day.getFullYear()}`;
  return `${name} · ${day.getDate()} ${day.toLocaleDateString(undefined, { month: 'long' })}${year}`;
}
