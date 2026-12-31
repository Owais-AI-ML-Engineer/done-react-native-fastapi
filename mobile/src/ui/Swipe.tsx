import { useRef, useState, type ReactNode } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';

import { Txt } from './components.tsx';
import { Icon } from './icons.tsx';
import { CARD_RADIUS, useColors } from './theme.ts';

const LITTLE = 32;

/**
 * Completes a task when its card is let go more than halfway to the right; otherwise it goes back.
 * A [blocked] card only moves a little.
 */
export function SwipeToComplete({ enabled, blocked, onBlocked, onComplete, children }: {
  enabled: boolean;
  blocked: boolean;
  onBlocked: () => void;
  onComplete: () => void;
  children: ReactNode;
}) {
  const colors = useColors();
  const [offset] = useState(() => new Animated.Value(0));
  const [moved, setMoved] = useState(false);
  const width = useRef(1);
  const at = useRef(0);
  const leaving = useRef(false);

  const slideTo = (toValue: number, then: () => void) =>
    Animated.timing(offset, { toValue, duration: 200, useNativeDriver: true }).start(({ finished }) => finished && then());

  function letGo() {
    if (leaving.current) return;
    if (blocked && at.current >= LITTLE) onBlocked();
    leaving.current = !blocked && at.current > width.current / 2;
    if (!leaving.current) return slideTo(0, () => setMoved(false));
    slideTo(width.current, () => {
      onComplete();
      // The card is gone by now, unless a repeating task stays in its group.
      setTimeout(() => {
        offset.setValue(0);
        leaving.current = false;
        setMoved(false);
      }, 100);
    });
  }

  // Only a pull to the right belongs to the card; a swipe to the left changes the page.
  const pull = Gesture.Pan()
    .runOnJS(true)
    .enabled(enabled)
    .activeOffsetX(8)
    .failOffsetX(-6)
    .failOffsetY([-12, 12])
    .onStart(() => {
      if (!leaving.current) setMoved(true);
    })
    .onUpdate(({ translationX }) => {
      if (leaving.current) return;
      at.current = Math.min(Math.max(translationX - 8, 0), blocked ? LITTLE : width.current);
      offset.setValue(at.current);
    })
    .onFinalize((_, success) => {
      if (!success) at.current = 0;
      letGo();
      at.current = 0;
    });

  return (
    <GestureDetector gesture={pull}>
      <View
        collapsable={false}
        onLayout={(e) => (width.current = e.nativeEvent.layout.width)}
        style={{ borderRadius: CARD_RADIUS, overflow: 'hidden' }}
      >
        {moved && !blocked && (
          <View
            style={[
              StyleSheet.absoluteFill,
              { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 20, backgroundColor: colors.track },
            ]}
          >
            <Icon name="check" />
            <Txt bold="500">Done</Txt>
          </View>
        )}
        <Animated.View style={{ transform: [{ translateX: offset }] }}>{children}</Animated.View>
      </View>
    </GestureDetector>
  );
}
