import { ScrollView, View } from 'react-native';

import { today, weekDates, weekStart } from '../logic/dates.ts';
import { completion, PERIOD_LABEL, periodStart, weeklyActivity, type Period } from '../logic/stats.ts';
import { CATEGORIES, CATEGORY_LABEL, countOf, type Category, type Task } from '../logic/tasks.ts';
import { Card, Choice, DayBars, Heading, PriorityMark, Row, Secondary, Small } from './components.tsx';
import { useColors } from './theme.ts';

export function Dashboard({ tasks, period, onPeriod, onCategory }: {
  tasks: Task[];
  period: Period;
  onPeriod: (period: Period) => void;
  onCategory: (category: Category) => void;
}) {
  const colors = useColors();
  const now = today();
  const { done, total, percent } = completion(tasks, periodStart(period, now));
  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
      {[CATEGORIES.slice(0, 2), CATEGORIES.slice(2)].map((row, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: 12 }}>
          {row.map((category) => (
            <Card key={category} onPress={() => onCategory(category)} style={{ flex: 1, justifyContent: 'space-between', gap: 24 }}>
              <View style={{ flexDirection: 'row' }}>
                <Heading style={{ flex: 1 }}>{tasks.filter((t) => t.completed_at === null && t.category === category).length}</Heading>
                <PriorityMark category={category} />
              </View>
              {/* Two lines on every card, so all match. */}
              <Small>{CATEGORY_LABEL[category].replace(' / ', ' /\n')}</Small>
            </Card>
          ))}
        </View>
      ))}
      <Secondary style={{ paddingTop: 8 }}>Task completion</Secondary>
      <Card>
        <Row>
          <Heading style={{ flex: 1 }}>{percent}%</Heading>
          <Secondary>{done} of {countOf(total)}</Secondary>
        </Row>
        <View style={{ height: 6, marginVertical: 16, borderRadius: 3, backgroundColor: colors.line }}>
          <View style={{ height: 6, width: `${percent}%`, borderRadius: 3, backgroundColor: colors.good }} />
        </View>
        <Row style={{ gap: 8 }}>
          {(['week', 'month'] as const).map((p) => (
            <Choice key={p} label={PERIOD_LABEL[p]} selected={p === period} onPress={() => onPeriod(p)} />
          ))}
        </Row>
      </Card>
      <Secondary style={{ paddingTop: 8 }}>Completed this week  ·  {weekDates(weekStart(now))}</Secondary>
      <Card><DayBars days={weeklyActivity(tasks, now)} numbers say={countOf} /></Card>
    </ScrollView>
  );
}
