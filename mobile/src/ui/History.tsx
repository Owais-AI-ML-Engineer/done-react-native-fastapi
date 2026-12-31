import { useState } from 'react';
import { View } from 'react-native';

import { agoOf, longDate, monthName, monthsBefore, partsOf, today, weekdayOf, WEEKDAYS } from '../logic/dates.ts';
import { Divider, IconButton, Row, Small, Txt } from './components.tsx';
import { Icon } from './icons.tsx';
import { useColors } from './theme.ts';

/** Earlier and later, with a title between them. */
export const Stepper = ({ what, canGoBack, canGoOn, onBack, onForward, children }: {
  what: string;
  canGoBack: boolean;
  canGoOn: boolean;
  onBack: () => void;
  onForward: () => void;
  children: React.ReactNode;
}) => {
  const colors = useColors();
  return (
    <Row>
      <IconButton label={`Earlier ${what}`} onPress={onBack} disabled={!canGoBack}>
        <Icon name="chevron" turned color={canGoBack ? undefined : colors.onDisabled} />
      </IconButton>
      <View style={{ flex: 1, alignItems: 'center' }}>{children}</View>
      <IconButton icon="chevron" label={`Later ${what}`} onPress={onForward} disabled={!canGoOn} />
    </Row>
  );
};

/** One month at a time, with the days in [done] filled. */
export function MonthHistory({ done }: { done: number[] }) {
  const colors = useColors();
  const now = today();
  const [monthsAgo, setMonthsAgo] = useState(0);
  const first = monthsBefore(now, monthsAgo);
  const next = monthsBefore(now, monthsAgo - 1);
  const name = monthName(first, now);
  const days = new Set(done);
  const inMonth = [...days].filter((day) => day >= first && day < next).length;
  const cells: (number | null)[] = Array(weekdayOf(first)).fill(null);
  for (let day = first; day < next; day++) cells.push(day);
  while (cells.length % 7) cells.push(null);
  const weeks = Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
  return (
    <View style={{ paddingRight: 12 }}>
      <Stepper
        what="month" canGoBack={done.some((day) => day < first)} canGoOn={monthsAgo > 0}
        onBack={() => setMonthsAgo(monthsAgo + 1)} onForward={() => setMonthsAgo(monthsAgo - 1)}
      >
        <Txt bold="500">{name}</Txt>
      </Stepper>
      <Row style={{ paddingTop: 6, paddingBottom: 8 }}>
        {WEEKDAYS.map((day) => <Small key={day} style={{ flex: 1, textAlign: 'center' }}>{day[0]}</Small>)}
      </Row>
      {weeks.map((week, i) => (
        <Row key={i} style={{ gap: 4, paddingTop: 4 }}>
          {week.map((day, j) => {
            if (day === null) return <View key={j} style={{ flex: 1 }} />;
            const filled = days.has(day);
            return (
              <View
                key={j}
                accessible
                accessibilityLabel={filled ? `${longDate(day)}, done` : undefined}
                style={{
                  flex: 1, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center',
                  backgroundColor: filled ? colors.track : undefined, borderWidth: day === now ? 1 : 0, borderColor: colors.outline,
                }}
              >
                <Txt
                  kind="secondary" bold={filled ? '500' : undefined}
                  color={filled || day === now ? colors.onSurface : colors.secondary}
                >
                  {partsOf(day).date}
                </Txt>
              </View>
            );
          })}
        </Row>
      ))}
      <Divider style={{ marginVertical: 14 }} />
      <Row>
        <Fact value={done.length ? agoOf(Math.max(...done), now) : 'Not yet'} label="Last done" />
        <Fact value={inMonth === 1 ? '1 day' : `${inMonth} days`} label={`In ${name}`} />
      </Row>
    </View>
  );
}

const Fact = ({ value, label }: { value: string; label: string }) => (
  <View style={{ flex: 1, gap: 6 }}>
    <Txt bold="500">{value}</Txt>
    <Small>{label}</Small>
  </View>
);
