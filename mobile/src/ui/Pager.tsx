import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, PanResponder, View } from 'react-native';

/** Pages next to each other. A swipe changes the page, unless a card has already taken it. */
export function Pager({ page, count, enabled, onPage, show }: {
  page: number;
  count: number;
  enabled: boolean;
  onPage: (page: number) => void;
  show: (page: number) => ReactNode;
}) {
  const [width, setWidth] = useState(0);
  const [offset] = useState(() => new Animated.Value(0));
  const latest = useRef({ page, enabled, width, onPage });
  latest.current = { page, enabled, width, onPage };
  useEffect(() => offset.setValue(-page * width), [page, width]);

  const [swipe] = useState(() => {
    function letGo(dx: number, vx: number) {
      const { page: from, width: wide, onPage: change } = latest.current;
      const far = Math.abs(dx) > wide / 3 || (Math.abs(vx) > 0.4 && Math.abs(dx) > 24);
      const to = far ? Math.min(Math.max(from - Math.sign(dx), 0), count - 1) : from;
      Animated.timing(offset, { toValue: -to * wide, duration: 180, useNativeDriver: true })
        .start(({ finished }) => finished && to !== from && change(to));
    }
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_, { dx, dy }) =>
        latest.current.enabled && Math.abs(dx) > 10 && Math.abs(dx) > 2 * Math.abs(dy),
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, { dx }) => {
        const { page: from, width: wide } = latest.current;
        offset.setValue(Math.min(0, Math.max(-(count - 1) * wide, -from * wide + dx)));
      },
      onPanResponderRelease: (_, { dx, vx }) => letGo(dx, vx),
      onPanResponderTerminate: () => letGo(0, 0),
    });
  });

  return (
    <View {...swipe.panHandlers} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ flex: 1, overflow: 'hidden' }}>
      <Animated.View style={{ flex: 1, flexDirection: 'row', width: width * count, transform: [{ translateX: offset }] }}>
        {Array.from({ length: count }, (_, i) => (
          <View key={i} style={{ width }} importantForAccessibility={i === page ? 'auto' : 'no-hide-descendants'}>
            {width > 0 && Math.abs(i - page) <= 1 && show(i)}
          </View>
        ))}
      </Animated.View>
    </View>
  );
}
