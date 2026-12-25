import { useEffect, useRef, type ComponentRef } from 'react';
import { ActivityIndicator, Keyboard, Pressable, TextInput, View } from 'react-native';

import { Button, Dot, IconButton, Row, Txt } from './components.tsx';
import { Icon, type IconName } from './icons.tsx';
import { TEXT, useColors } from './theme.ts';

export type Voice = 'idle' | 'recording' | 'working';

/** The bar for adding tasks by typing or speaking. */
export function Composer({ voice, text, onText, onAdd, onSend, onSpeak, onDone, onCancel }: {
  voice: Voice;
  text: string;
  onText: (text: string) => void;
  onAdd: () => void;
  onSend: () => void;
  onSpeak: () => void;
  onDone: () => void;
  onCancel: () => void;
}) {
  const colors = useColors();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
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
              ...TEXT.body, flex: 1, color: colors.onSurface, includeFontPadding: false, paddingVertical: 12,
              paddingHorizontal: 0, maxHeight: 5 * TEXT.body.lineHeight + 24,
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
        <>
          <View style={{ paddingLeft: 16 }}><Dot color={colors.error} size={10} /></View>
          <Txt style={{ flex: 1, paddingLeft: 12 }}>Listening…</Txt>
          <Button kind="text" label="Cancel" onPress={onCancel} />
          <RoundButton icon="check" label="Done speaking" onPress={onDone} />
        </>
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
