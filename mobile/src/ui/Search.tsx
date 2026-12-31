import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Animated, Keyboard, View, type TextInput } from 'react-native';

import { PullView } from '../../modules/done-phone';
import { Field, IconButton } from './components.tsx';
import { Icon } from './icons.tsx';
import { useColors } from './theme.ts';

/** A list with a hidden search, which slides in when the list is pulled down. [search] is null while it is hidden. */
export function Searchable({ search, onSearch, children }: {
  search: string | null;
  onSearch: (search: string | null) => void;
  children: ReactNode;
}) {
  const colors = useColors();
  const open = search !== null;
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [height, setHeight] = useState(70);
  const [there, setThere] = useState(open); // Also while it slides
  const [shown] = useState(() => new Animated.Value(open ? 1 : 0)); // From 0 to 1
  const pulled = useRef(0);

  const slideTo = (toValue: number) =>
    Animated.timing(shown, { toValue, duration: 220, useNativeDriver: true })
      .start(({ finished }) => finished && toValue === 0 && setThere(false));
  useEffect(() => {
    if (!there) return;
    if (open) input.current?.focus();
    else Keyboard.dismiss();
    slideTo(open ? 1 : 0);
  }, [open]);

  const translateY = shown.interpolate({ inputRange: [0, 1], outputRange: [0, height] });
  return (
    <View style={{ flex: 1, overflow: 'hidden' }}>
      {there && (
        <Animated.View
          onLayout={(e) => setHeight(e.nativeEvent.layout.height)}
          style={{
            position: 'absolute', top: -height, left: 0, right: 0, paddingTop: 16, paddingHorizontal: 16, opacity: shown,
            transform: [{ translateY }],
          }}
        >
          <Field
            ref={input} label="Search tasks" value={search ?? ''} onChangeText={onSearch} background={colors.card}
            returnKeyType="search" style={{ paddingHorizontal: 52, borderColor: 'transparent' }}
          />
          <View pointerEvents="none" style={{ position: 'absolute', left: 32, top: 16, bottom: 0, justifyContent: 'center' }}>
            <Icon name="search" color={colors.secondary} />
          </View>
          <View style={{ position: 'absolute', right: 20, top: 16, bottom: 0, justifyContent: 'center' }}>
            <IconButton icon="close" label="Close search" onPress={() => onSearch(null)} />
          </View>
        </Animated.View>
      )}
      <Animated.View style={{ flex: 1, marginBottom: open ? height : 0, transform: [{ translateY }] }}>
        <PullView
          active={!open} style={{ flex: 1 }}
          onPull={({ nativeEvent: { y } }) => {
            setThere(true);
            // A little slower than the finger.
            pulled.current = Math.min(Math.max((y * 0.7) / height, 0), 1);
            shown.setValue(pulled.current);
          }}
          onLetGo={() => (pulled.current >= 0.5 ? onSearch('') : slideTo(0))}
        >
          {children}
        </PullView>
      </Animated.View>
    </View>
  );
}

/** Slides [children] in and out from below. */
export function Sliding({ visible, children }: { visible: boolean; children: ReactNode }) {
  const [there, setThere] = useState(visible);
  const [moving, setMoving] = useState(false);
  const [height, setHeight] = useState(0);
  const [shown] = useState(() => new Animated.Value(visible ? 1 : 0));
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (visible) setThere(true);
    setMoving(true);
    Animated.timing(shown, { toValue: visible ? 1 : 0, duration: 220, useNativeDriver: false }).start(({ finished }) => {
      if (!finished) return;
      setMoving(false);
      setThere(visible);
    });
  }, [visible]);

  if (!there && !visible) return null;
  return (
    <Animated.View
      style={{
        overflow: 'hidden', opacity: shown,
        height: moving || !visible || !there ? shown.interpolate({ inputRange: [0, 1], outputRange: [0, height] }) : undefined,
      }}
    >
      <View onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>{children}</View>
    </Animated.View>
  );
}
