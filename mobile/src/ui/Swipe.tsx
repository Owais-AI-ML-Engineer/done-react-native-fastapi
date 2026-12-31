import { useRef, useState, type ReactNode } from 'react';
import { Animated, PanResponder, StyleSheet, View } from 'react-native';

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

  const latest = useRef({ enabled, blocked, letGo });
  latest.current = { enabled, blocked, letGo };
  // Only a pull to the right belongs to the card; a swipe to the left changes the page.
  const [pull] = useState(() =>
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, { dx, dy }) =>
        latest.current.enabled && !leaving.current && dx > 8 && dx > 2 * Math.abs(dy),
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => setMoved(true),
      onPanResponderMove: (_, { dx }) => {
        at.current = Math.min(Math.max(dx, 0), latest.current.blocked ? LITTLE : width.current);
        offset.setValue(at.current);
      },
      onPanResponderRelease: () => latest.current.letGo(),
      onPanResponderTerminate: () => {
        at.current = 0;
        latest.current.letGo();
      },
    }),
  );

  return (
    <View
      {...pull.panHandlers}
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
  );
}
