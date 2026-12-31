import { useEffect, useRef, useState, type ComponentRef, type RefObject } from 'react';
import { ActivityIndicator, Keyboard, Pressable, TextInput, View } from 'react-native';

import { Button, IconButton, Row, Txt } from './components.tsx';
import { Icon, type IconName } from './icons.tsx';
import { useColors, useText } from './theme.ts';

export type Voice = 'idle' | 'recording' | 'working';

/** The bar for adding tasks by typing or speaking. */
export function Composer({ voice, text, onText, onAdd, onSend, onSpeak, onDone, onCancel, level, input }: {
  voice: Voice;
  text: string;
  onText: (text: string) => void;
  onAdd: () => void;
  onSend: () => void;
  onSpeak: () => void;
  onDone: () => void;
  onCancel: () => void;
  /** How loud it is right now, from 0 to 1. */
  level: () => number;
  input: RefObject<ComponentRef<typeof TextInput> | null>;
}) {
  const colors = useColors();
  const { fontSize, lineHeight } = useText('body');
  // Without this, the keyboard comes back by itself when a menu or window closes.
  useEffect(() => {
    const hidden = Keyboard.addListener('keyboardDidHide', () => input.current?.blur());
    return () => hidden.remove();
  }, []);
  return (
    <Row style={{ margin: 12, padding: 6, minHeight: 60, borderRadius: 30, backgroundColor: colors.raised }}>
      {voice === 'idle' && (
        <>
          <IconButton icon="add" label="Add task manually" onPress={onAdd} />
          <TextInput
            ref={input}
            value={text}
            onChangeText={onText}
            multiline
            placeholder="Speak or type a task"
            placeholderTextColor={colors.secondary}
            cursorColor={colors.onSurface}
            selectionColor={colors.outline}
            style={{
              fontSize, lineHeight, flex: 1, color: colors.onSurface, includeFontPadding: false, paddingVertical: 12,
              paddingHorizontal: 0, maxHeight: 5 * lineHeight + 24,
            }}
          />
          {text.trim() === '' ? (
            <RoundButton icon="mic" label="Speak a task" onPress={onSpeak} />
          ) : (
            <RoundButton icon="send" label="Send" onPress={onSend} />
          )}
        </>
      )}
      {voice === 'recording' && (
        <View style={{ flex: 1 }}>
          <Wave level={level} />
          <Row>
            <Txt color={colors.secondary} style={{ flex: 1, paddingLeft: 16 }}>Listening…</Txt>
            <Button kind="text" label="Cancel" onPress={onCancel} />
            <RoundButton icon="check" label="Done speaking" onPress={onDone} />
          </Row>
        </View>
      )}
      {voice === 'working' && (
        <>
          <Txt color={colors.secondary} style={{ flex: 1, paddingLeft: 16 }}>Writing your task…</Txt>
          <ActivityIndicator color={colors.primary} size={24} style={{ padding: 12 }} />
        </>
      )}
    </Row>
  );
}

/** Moves with the voice, so that it is clear that Done hears it. */
function Wave({ level }: { level: () => number }) {
  const color = useColors().onSurface;
  const [levels, setLevels] = useState<number[]>(Array(28).fill(0));
  const latest = useRef(level);
  latest.current = level;
  useEffect(() => {
    // The square root makes quiet speech visible as well.
    const timer = setInterval(() => setLevels((old) => [...old.slice(1), Math.min(1, Math.sqrt(latest.current()))]), 70);
    return () => clearInterval(timer);
  }, []);
  return (
    <Row style={{ height: 80, gap: 4, justifyContent: 'center' }}>
      {levels.map((loud, i) => (
        <View key={i} style={{ width: 5, height: 6 + 58 * loud, borderRadius: 3, backgroundColor: color }} />
      ))}
    </Row>
  );
}

function RoundButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const colors = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      android_ripple={{ color: '#8E8E8E55' }}
      style={{
        width: 48, height: 48, borderRadius: 24, overflow: 'hidden', backgroundColor: colors.primary,
        alignItems: 'center', justifyContent: 'center',
      }}
    >
      <Icon name={icon} color={colors.onPrimary} />
    </Pressable>
  );
}
