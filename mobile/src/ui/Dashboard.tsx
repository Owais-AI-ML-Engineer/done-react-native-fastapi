import { Pressable, ScrollView, View } from 'react-native';
import Svg, { Circle, Line } from 'react-native-svg';

import { completion, dayOf, periodStart, weeklyActivity, type Period } from '../logic/stats.ts';
import { CATEGORIES, CATEGORY_LABEL, countOf, type Category, type Task } from '../logic/tasks.ts';
import { Card, Dot, Heading, Menu, Row, Secondary, Txt } from './components.tsx';
import { Icon } from './icons.tsx';
import { CARD_RADIUS, CATEGORY_COLOR, useColors } from './theme.ts';

const PERIOD_LABEL: Record<Period, string> = { week: 'This week', month: 'This month' };

export function PeriodPicker({ period, onChange }: { period: Period; onChange: (period: Period) => void }) {
  const colors = useColors();
  return (
    <Menu actions={(['week', 'month'] as const).map((p) => [PERIOD_LABEL[p], () => onChange(p)])}>
      {(open) => (
        <Pressable
          onPress={open}
          accessibilityRole="button"
          android_ripple={{ color: colors.ripple }}
          style={{
            flexDirection: 'row', alignItems: 'center', overflow: 'hidden', borderRadius: CARD_RADIUS, borderWidth: 1,
            borderColor: colors.line, paddingLeft: 12, paddingRight: 6, paddingVertical: 8,
          }}
        >
          <Txt kind="small">{PERIOD_LABEL[period]}</Txt>
          <Icon name="expand" size={20} />
        </Pressable>
      )}
    </Menu>
  );
}

const SectionTitle = ({ text }: { text: string }) => <Txt bold="700" style={{ paddingTop: 12 }}>{text}</Txt>;

export function Dashboard({ tasks, period, onCategory }: {
  tasks: Task[];
  period: Period;
  onCategory: (category: Category) => void;
}) {
  const today = new Date();
  return (
    <ScrollView keyboardShouldPersistTaps="handled" style={{ flex: 1 }} contentContainerStyle={{ padding: 16, gap: 12 }}>
      <CompletionCard {...completion(tasks, periodStart(period, today))} />
      <SectionTitle text="Priority matrix" />
      {[CATEGORIES.slice(0, 2), CATEGORIES.slice(2)].map((row) => (
        <View key={row[0]} style={{ flexDirection: 'row', gap: 12 }}>
          {row.map((category) => (
            <Card key={category} style={{ flex: 1 }} onPress={() => onCategory(category)}>
              <Row>
                <Heading style={{ flex: 1 }}>
                  {tasks.filter((t) => t.completed_at === null && t.category === category).length}
                </Heading>
                <Dot color={CATEGORY_COLOR[category]} size={10} />
              </Row>
              {/* Two lines on every card, so all match */}
              <Txt bold="500" style={{ paddingTop: 12 }}>{CATEGORY_LABEL[category].replace(' / ', ' /\n')}</Txt>
            </Card>
          ))}
        </View>
      ))}
      <SectionTitle text="Weekly activity" />
      <ActivityCard tasks={tasks} today={today} />
    </ScrollView>
  );
}

const RING = 92;
const RADIUS = (RING - 8) / 2;
const LENGTH = 2 * Math.PI * RADIUS;

function CompletionCard({ done, total, percent }: { done: number; total: number; percent: number }) {
  const colors = useColors();
  const circle = { cx: RING / 2, cy: RING / 2, r: RADIUS, strokeWidth: 8, fill: 'none' };
  return (
    <Card>
      <Row>
        <View style={{ flex: 1, gap: 8 }}>
          <Secondary>Task completion</Secondary>
          <Heading>{percent}%</Heading>
          <Txt kind="small">{done} of {countOf(total)} completed</Txt>
          <Txt kind="small" color={colors.secondary}>{countOf(total - done)} remaining</Txt>
        </View>
        <View style={{ width: RING, height: RING, alignItems: 'center', justifyContent: 'center' }}>
          <Svg width={RING} height={RING} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
            <Circle {...circle} stroke={colors.track} />
            {percent > 0 && (
              <Circle
                {...circle}
                stroke={colors.good}
                strokeLinecap="round"
                strokeDasharray={[(LENGTH * percent) / 100, LENGTH]}
              />
            )}
          </Svg>
          <Txt kind="secondary" bold="700">{percent}%</Txt>
        </View>
      </Row>
    </Card>
  );
}

const BAR_AREA = 140;

function ActivityCard({ tasks, today }: { tasks: Task[]; today: Date }) {
  const colors = useColors();
  const activity = weeklyActivity(tasks, today);
  const most = Math.max(1, ...activity.map((d) => d.count));
  const isToday = (day: Date) => day.getTime() === dayOf(today).getTime();
  return (
    <Card>
      <View style={{ height: BAR_AREA, flexDirection: 'row', alignItems: 'flex-end' }}>
        <Svg width="100%" height={BAR_AREA + 1} style={{ position: 'absolute', top: 0 }}>
          {[0, 1, 2, 3].map((line) => {
            const y = (BAR_AREA * line) / 3 + 0.5;
            return <Line key={line} x1="0" y1={y} x2="100%" y2={y} stroke={colors.line} strokeWidth={1} strokeDasharray={[6, 6]} />;
          })}
        </Svg>
        {activity.map(({ day, count }) => (
          <View key={day.getTime()} style={{ flex: 1, alignItems: 'center' }}>
            <View
              accessible
              accessibilityLabel={`${day.toLocaleDateString()}: ${countOf(count)}`}
              style={{
                width: 24, height: count === 0 ? 2 : (BAR_AREA * 0.9 * count) / most, borderRadius: count === 0 ? 1 : 4,
                backgroundColor: isToday(day) ? colors.primary : colors.outline,
              }}
            />
          </View>
        ))}
      </View>
      <View style={{ flexDirection: 'row', paddingVertical: 8 }}>
        {activity.map(({ day }) => (
          <Txt
            key={day.getTime()}
            kind="small"
            numberOfLines={1}
            color={isToday(day) ? colors.onSurface : colors.secondary}
            style={{ flex: 1, textAlign: 'center' }}
          >
            {day.toLocaleDateString(undefined, { weekday: 'short' })}
          </Txt>
        ))}
      </View>
      <Txt kind="small" color={colors.secondary}>Tasks completed per day</Txt>
    </Card>
  );
}
