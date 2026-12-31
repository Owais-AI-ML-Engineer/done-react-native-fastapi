import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { today, weekdayOf } from '../logic/dates.ts';
import { remindFor, remindLabels, remindText } from '../logic/reminders.ts';
import {
  CATEGORIES, CATEGORY_LABEL, countOf, groupNamed, repeatDay, repeatLabel, repeatOn, type ParsedTask, type Task,
} from '../logic/tasks.ts';
import {
  Button, Card, Choice, Field, Heading, IconButton, PriorityMark, Row, Secondary, Sheet, Txt, WeekRow,
} from './components.tsx';
import { Icon } from './icons.tsx';
import { CARD_RADIUS, useColors, useText } from './theme.ts';

/** The user's own words, to check what Gemini understood. */
const Heard = ({ words }: { words: string }) => (words ? <Secondary style={{ paddingTop: 10 }}>“{words}”</Secondary> : null);

const Label = ({ text }: { text: string }) => <Secondary style={{ paddingTop: 16, paddingBottom: 8 }}>{text}</Secondary>;

const Main = (props: { label: string; onPress: () => void; disabled?: boolean }) => (
  <Button {...props} style={{ marginTop: 20, marginBottom: 0, minHeight: 50, borderRadius: 25 }} />
);

/** For reviewing, writing or changing a task. */
export function TaskSheet({ heading, action, initial, groups, onClose, onSave }: {
  heading: string;
  action: string;
  initial: ParsedTask;
  groups: string[];
  onClose: () => void;
  onSave: (task: ParsedTask) => void;
}) {
  const colors = useColors();
  const [task, setTask] = useState(initial);
  const [newGroup, setNewGroup] = useState(false);
  const change = (changed: Partial<ParsedTask>) => setTask((old) => ({ ...old, ...changed }));
  const { repeat, category, group } = task;
  const remind = remindFor(task.remind, repeat, Date.now());
  const weekday = repeatDay(repeat);
  const weekly = weekday !== null || repeat === 'WEEKLY';
  // A new group suggested by Gemini is a choice as well.
  const choices = [...new Set([...groups, initial.group])].filter(Boolean);
  return (
    <Sheet onClose={onClose}>
      <Heading>{heading}</Heading>
      <Heard words={initial.heard} />
      {/* Only there for a task with a reminder. */}
      {remind !== '' && (
        <Row style={{ paddingTop: 4, gap: 12 }}>
          <Icon name="bell" size={20} />
          <Txt style={{ flex: 1 }}>{remindLabels(remind, repeat, today()).join(', ')}</Txt>
          <IconButton label="Remove reminder" onPress={() => change({ remind: '' })}>
            <Icon name="close" size={20} color={colors.secondary} />
          </IconButton>
        </Row>
      )}
      <Field label="Title" value={task.title} onChangeText={(title) => change({ title })} maxLength={500} style={{ marginTop: 12 }} />
      <Field
        label="Description" value={task.description} onChangeText={(description) => change({ description })} maxLength={10_000}
        multiline style={{ marginTop: 8 }}
      />
      <Label text="Group" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 8 }}>
        {choices.map((name) => {
          const selected = !newGroup && group === name;
          return (
            <Choice
              key={name} label={name} selected={selected}
              onPress={() => {
                change({ group: selected ? '' : name });
                setNewGroup(false);
              }}
            />
          );
        })}
        <Choice
          label="+ New" selected={newGroup}
          onPress={() => {
            change({ group: '' });
            setNewGroup(!newGroup);
          }}
        />
      </ScrollView>
      {newGroup && <Field label="New group" value={group} onChangeText={(name) => change({ group: name })} maxLength={50} style={{ marginTop: 8 }} />}
      <Label text="Repeat" />
      <Row style={{ gap: 8 }}>
        <Choice label="Never" selected={repeat === 'NEVER'} onPress={() => change({ repeat: 'NEVER' })} />
        <Choice label="Every day" selected={repeat === 'DAILY'} onPress={() => change({ repeat: 'DAILY' })} />
        <Choice label="Every week" selected={weekly} onPress={() => !weekly && change({ repeat: repeatOn(weekdayOf(today())) })} />
      </Row>
      {weekly && (
        <View style={{ alignItems: 'flex-start' }}>
          <WeekRow selected={weekday} onSelect={(day) => change({ repeat: repeatOn(day) })} />
          <Choice label="Any day" selected={repeat === 'WEEKLY'} onPress={() => change({ repeat: 'WEEKLY' })} />
          {repeat === 'WEEKLY' && <Secondary style={{ paddingTop: 12 }}>Comes back 7 days after you last did it.</Secondary>}
        </View>
      )}
      <Label text="Category" />
      <View style={{ gap: 8 }}>
        {[CATEGORIES.slice(0, 2), CATEGORIES.slice(2)].map((row, i) => (
          <View key={i} style={{ flexDirection: 'row', gap: 8 }}>
            {row.map((option) => (
              <Choice
                key={option} label={CATEGORY_LABEL[option]} selected={category === option} style={{ flex: 1 }}
                onPress={() => change({ category: option })}
              >
                <PriorityMark category={option} rest={`${colors.outline}73`} />
                <Txt
                  kind="secondary" color={category === option ? colors.onSurface : colors.secondary}
                  style={{ flex: 1, paddingLeft: 12, marginVertical: 0 }}
                >
                  {CATEGORY_LABEL[option].replace('/ ', '/\n')}
                </Txt>
              </Choice>
            ))}
          </View>
        ))}
      </View>
      <Main
        label={action} disabled={!task.title.trim() || category === null}
        onPress={() => onSave({
          ...task, title: task.title.trim(), description: task.description.trim(), group: groupNamed(group, groups), remind,
        })}
      />
      <Button kind="text" label="Cancel" onPress={onClose} />
    </Sheet>
  );
}

/** The short check of a task with a reminder: the time is what matters. */
export function ReminderSheet({ task, onClose, onChange, onCreate }: {
  task: ParsedTask;
  onClose: () => void;
  onChange: () => void;
  onCreate: () => void;
}) {
  const [day, time] = remindLabels(task.remind, task.repeat, today());
  const { fontSize } = useText('title');
  const button = { flex: 1, minHeight: 50, borderRadius: 25 };
  return (
    <Sheet onClose={onClose}>
      <View style={{ alignItems: 'center' }}>
        <Secondary>{day}</Secondary>
        <Txt kind="title" style={{ fontSize: fontSize * 2, lineHeight: fontSize * 2.3, marginVertical: 6 }}>{time}</Txt>
        <Heading style={{ textAlign: 'center' }}>{task.title}</Heading>
        <Row style={{ gap: 10, paddingTop: 24 }}>
          <Button kind="outlined" label="Change" onPress={onChange} style={button} />
          <Button label="Create" onPress={onCreate} style={button} />
        </Row>
      </View>
    </Sheet>
  );
}

/** Offers to add the request to a task that already covers it. */
export const AddToSheet = ({ task, draft, onClose, onAdd, onNew }: {
  task: Task;
  draft: ParsedTask;
  onClose: () => void;
  onAdd: () => void;
  onNew: () => void;
}) => (
  <Sheet onClose={onClose}>
    <Heading>Add to this task?</Heading>
    <Heard words={draft.heard} />
    <Inner>
      <Txt bold="500">{task.title}</Txt>
      {draft.points.split('\n').filter((line) => line.trim()).map((line, i) => (
        <Txt key={i} style={{ paddingTop: 8 }}>•  {line.replace(/^- /, '')}</Txt>
      ))}
    </Inner>
    <Main label="Add" onPress={onAdd} />
    <Button kind="text" label="Create a new task instead" onPress={onNew} />
    <Button kind="text" label="Cancel" onPress={onClose} />
  </Sheet>
);

/** Asks before the same task is created twice. */
export const SameTaskSheet = ({ task, heard, onKeep, onNew }: {
  task: Task;
  heard: string;
  onKeep: () => void;
  onNew: () => void;
}) => {
  const about = [task.group, task.repeat !== 'NEVER' && repeatLabel(task.repeat)].filter(Boolean).join('  ·  ');
  return (
    <Sheet onClose={onKeep}>
      <Heading>You already have this task</Heading>
      <Heard words={heard} />
      <Inner>
        <Row style={{ gap: 16 }}>
          <PriorityMark category={task.category} />
          <View style={{ flex: 1, gap: 4 }}>
            <Txt bold="500">{task.title}</Txt>
            {about !== '' && <Secondary>{about}</Secondary>}
          </View>
        </Row>
      </Inner>
      <Main label="Keep one" onPress={onKeep} />
      <Button kind="text" label="Create anyway" onPress={onNew} />
    </Sheet>
  );
};

/** A card inside a window, a little brighter than the window. */
const Inner = ({ children }: { children: ReactNode }) => (
  <View style={{ marginTop: 14 }}><Card style={{ backgroundColor: useColors().raised }}>{children}</Card></View>
);

/** Shows every task found in one request. A tap leaves one out. */
export function ManySheet({ found, titleOf, isHere, onClose, onSave }: {
  found: ParsedTask[];
  titleOf: (id: number) => string | undefined;
  /** Whether there is already such a task; it is left out unless the user taps it. */
  isHere: (task: ParsedTask) => boolean;
  onClose: () => void;
  onSave: (chosen: ParsedTask[]) => void;
}) {
  const colors = useColors();
  const [left, setLeft] = useState(() => found.filter(isHere));
  const chosen = found.filter((task) => !left.includes(task));
  function aboutOf(task: ParsedTask, existing?: string) {
    if (left.includes(task)) return isHere(task) ? 'You already have this' : 'Left out';
    if (existing) return `Added to “${existing}”`;
    return [
      task.remind && remindText(task.remind, task.repeat, today()), task.group,
      task.repeat !== 'NEVER' && `↻ ${repeatLabel(task.repeat)}`,
    ].filter(Boolean).join('  ·  ');
  }
  return (
    <Sheet onClose={onClose}>
      <Heading>{found.length} new tasks</Heading>
      <Heard words={found[0].heard} />
      <Secondary style={{ paddingTop: 18, paddingBottom: 14 }}>Tap one to leave it out.</Secondary>
      {found.map((task, i) => {
        const on = !left.includes(task);
        const existing = task.add_to === null ? undefined : titleOf(task.add_to);
        const about = aboutOf(task, existing);
        return (
          <Pressable
            key={i}
            onPress={() => setLeft(on ? [...left, task] : left.filter((other) => other !== task))}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: on }}
            style={{ marginBottom: 10, padding: 16, borderRadius: CARD_RADIUS, backgroundColor: colors.raised }}
          >
            <Row style={{ gap: 16, opacity: on ? 1 : 0.4 }}>
              <PriorityMark category={task.category!} />
              <View style={{ flex: 1, gap: 8 }}>
                <Txt bold="500">{task.title}</Txt>
                {!existing && task.description !== '' && <Secondary>{task.description}</Secondary>}
                {about !== '' && <Secondary>{about}</Secondary>}
              </View>
            </Row>
          </Pressable>
        );
      })}
      <Main
        label={chosen.length === 0 ? 'Nothing to create' : `Create ${countOf(chosen.length)}`} disabled={chosen.length === 0}
        onPress={() => onSave(chosen)}
      />
      <Button kind="text" label="Cancel" onPress={onClose} />
    </Sheet>
  );
}
