import { useEffect, useRef, useState } from 'react';
import { Animated, Modal, PanResponder, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CATEGORIES, type Category, type ParsedTask } from '../logic/tasks.ts';
import { Button, CategoryLabel, Field, Heading, Secondary, useKeyboardHeight } from './components.tsx';
import { CARD_RADIUS, useColors } from './theme.ts';

/** For reviewing, writing or changing a task. */
export function TaskSheet({ heading, action, initial, onClose, onSave }: {
  heading: string;
  action: string;
  initial: ParsedTask;
  onClose: () => void;
  onSave: (title: string, description: string, category: Category) => void;
}) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardHeight();
  const [title, setTitle] = useState(initial.title);
  const [description, setDescription] = useState(initial.description);
  const [category, setCategory] = useState(initial.category);

  const drag = useRef(new Animated.Value(700)).current;
  const settle = () => Animated.timing(drag, { toValue: 0, duration: 250, useNativeDriver: true }).start();
  useEffect(settle, []);
  const close = useRef(onClose);
  close.current = onClose;
  const handle = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderMove: (_, { dy }) => drag.setValue(Math.max(0, dy)),
      onPanResponderRelease: (_, { dy, vy }) => {
        if (dy > 120 || vy > 1) close.current();
        else settle();
      },
    }),
  ).current;

  return (
    <Modal visible transparent statusBarTranslucent navigationBarTranslucent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: 'flex-end', paddingTop: insets.top }}>
        <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: '#00000052' }]} onPress={onClose} accessibilityLabel="Close" />
        <Animated.View
          style={{
            maxHeight: '100%', backgroundColor: colors.card, borderTopLeftRadius: 28, borderTopRightRadius: 28,
            paddingBottom: keyboard || insets.bottom, transform: [{ translateY: drag }], elevation: 8,
          }}
        >
          <View {...handle.panHandlers} style={{ paddingVertical: 22, alignItems: 'center' }}>
            <View style={{ width: 32, height: 4, borderRadius: 2, backgroundColor: colors.secondary }} />
          </View>
          <ScrollView
            style={{ flexGrow: 0 }}
            contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 20 }}
            keyboardShouldPersistTaps="handled"
          >
            <Heading>{heading}</Heading>
            <Field label="Title" value={title} onChangeText={setTitle} style={{ marginTop: 12 }} />
            <Field label="Description" value={description} onChangeText={setDescription} multiline style={{ marginTop: 8 }} />
            <Secondary style={{ paddingTop: 16 }}>Category</Secondary>
            {CATEGORIES.map((option) => (
              <Pressable
                key={option}
                onPress={() => setCategory(option)}
                accessibilityRole="radio"
                accessibilityState={{ checked: category === option }}
                android_ripple={{ color: colors.ripple }}
                style={{ flexDirection: 'row', alignItems: 'center', borderRadius: CARD_RADIUS, overflow: 'hidden' }}
              >
                <Radio selected={category === option} />
                <CategoryLabel category={option} />
              </Pressable>
            ))}
            <Button
              label={action}
              onPress={() => onSave(title.trim(), description.trim(), category!)}
              disabled={title.trim() === '' || category === null}
              style={{ marginTop: 12, marginBottom: 0, minHeight: 50, borderRadius: 25 }}
            />
            <Button kind="text" label="Cancel" onPress={onClose} />
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}

function Radio({ selected }: { selected: boolean }) {
  const colors = useColors();
  const color = selected ? colors.primary : colors.secondary;
  return (
    <View style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
      <View
        style={{
          width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: color, alignItems: 'center', justifyContent: 'center',
        }}
      >
        {selected && <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: color }} />}
      </View>
    </View>
  );
}
