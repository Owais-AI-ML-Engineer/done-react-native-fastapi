import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Txt } from './components.tsx';
import { useColors } from './theme.ts';

const STEPS = [
  ['Say it', 'Tap the microphone and say what you have to do.'],
  ['Check it', 'Done writes the task. You only confirm it.'],
  ['Slide it', "Slide a task to the right when it's done."],
];

/** Shown once, before anything else. */
export function WelcomeScreen({ onStart }: { onStart: () => void }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, padding: 24, paddingTop: 24 + insets.top, paddingBottom: 24 + insets.bottom }}>
      <ScrollView contentContainerStyle={{ paddingTop: 48, gap: 28 }}>
        <Txt kind="title" style={{ marginBottom: 12 }}>Welcome to Done</Txt>
        {STEPS.map(([title, text], i) => (
          <View key={title} style={{ flexDirection: 'row', gap: 16 }}>
            <View
              style={{
                width: 36, height: 36, borderRadius: 12, backgroundColor: colors.track, alignItems: 'center', justifyContent: 'center',
              }}
            >
              <Txt bold="500">{i + 1}</Txt>
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <Txt bold="500">{title}</Txt>
              <Txt color={colors.secondary}>{text}</Txt>
            </View>
          </View>
        ))}
      </ScrollView>
      <Button label="Start" onPress={onStart} style={{ marginTop: 16, minHeight: 50, borderRadius: 25 }} />
    </View>
  );
}
