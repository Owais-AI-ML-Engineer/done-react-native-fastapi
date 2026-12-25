import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import {
  BackHandler, Keyboard, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View,
  type StyleProp, type TextInputProps, type TextProps, type TextStyle, type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CATEGORY_LABEL, type Category } from '../logic/tasks.ts';
import { Icon, type IconName } from './icons.tsx';
import { CARD_RADIUS, CATEGORY_COLOR, TEXT, useColors } from './theme.ts';

type Children = { children?: ReactNode };

/** Headings and small texts sit close to what is around them, without the extra height of their lines. */
const extraHeight = (kind: keyof typeof TEXT) =>
  kind === 'body' ? 0 : (TEXT[kind].lineHeight - TEXT[kind].fontSize * 1.172) / 2;

export function Txt({ kind = 'body', color, bold, style, ...rest }: TextProps & {
  kind?: keyof typeof TEXT;
  color?: string;
  bold?: TextStyle['fontWeight'];
}) {
  const colors = useColors();
  return (
    <Text
      {...rest}
      style={[
        TEXT[kind],
        { color: color ?? colors.onSurface, includeFontPadding: false, marginVertical: -extraHeight(kind) },
        bold && { fontWeight: bold },
        style,
      ]}
    />
  );
}

export const Heading = (props: TextProps) => <Txt {...props} kind="heading" />;

export function Secondary(props: TextProps) {
  return <Txt {...props} kind="secondary" color={useColors().secondary} />;
}

/** The card used on every screen. */
export function Card({ onPress, onLongPress, selected, style, children }: Children & {
  onPress?: () => void;
  onLongPress?: () => void;
  selected?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const colors = useColors();
  const look = [{ backgroundColor: colors.card, borderRadius: CARD_RADIUS, overflow: 'hidden', padding: 16 } as const, style];
  const outline = selected && (
    <View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { borderWidth: 2, borderColor: colors.onSurface, borderRadius: CARD_RADIUS }]}
    />
  );
  if (!onPress) return <View style={look}>{children}</View>;
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      android_ripple={{ color: colors.ripple }}
      accessibilityState={{ selected }}
      style={look}
    >
      {children}
      {outline}
    </Pressable>
  );
}

export const Row = ({ style, children }: Children & { style?: StyleProp<ViewStyle> }) => (
  <View style={[{ flexDirection: 'row', alignItems: 'center' }, style]}>{children}</View>
);

export function IconButton({ icon, label, onPress, disabled, color, children }: Children & {
  icon?: IconName;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  color?: string;
}) {
  const colors = useColors();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      android_ripple={{ color: colors.ripple, borderless: true, radius: 20 }}
      style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}
    >
      {icon ? <Icon name={icon} color={disabled ? colors.onDisabled : color} /> : children}
    </Pressable>
  );
}

/** kind: "filled" for the main action, "outlined" for others, "text" for the quietest. */
export function Button({ kind = 'filled', label, onPress, disabled, icon, color, style }: {
  kind?: 'filled' | 'outlined' | 'text';
  label: string;
  onPress: () => void;
  disabled?: boolean;
  icon?: ReactNode;
  color?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const colors = useColors();
  const filled = kind === 'filled';
  const text = kind === 'filled' ? colors.onPrimary : kind === 'outlined' ? colors.secondary : colors.primary;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      android_ripple={{ color: filled ? '#8E8E8E55' : colors.ripple }}
      hitSlop={4}
      style={[
        {
          minHeight: 40, marginVertical: 4, paddingHorizontal: kind === 'text' ? 12 : 24, paddingVertical: 8,
          borderRadius: CARD_RADIUS, overflow: 'hidden', flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
        },
        filled && { backgroundColor: disabled ? colors.disabled : colors.primary },
        kind === 'outlined' && { borderWidth: 1, borderColor: colors.line },
        style,
      ]}
    >
      {icon}
      <Txt bold="500" color={disabled ? colors.onDisabled : (color ?? text)}>{label}</Txt>
    </Pressable>
  );
}

export const Divider = ({ style }: { style?: StyleProp<ViewStyle> }) => (
  <View style={[{ height: 1, backgroundColor: useColors().line }, style]} />
);

export const Dot = ({ color, size = 8 }: { color: string; size?: number }) => (
  <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color }} />
);

export const CategoryLabel = ({ category, text }: { category: Category; text?: string }) => (
  <Row style={{ gap: 8 }}>
    <Dot color={CATEGORY_COLOR[category]} />
    <Secondary>{text ?? CATEGORY_LABEL[category]}</Secondary>
  </Row>
);

export const CardTitle = ({ icon, title, style }: { icon: IconName; title: string; style?: StyleProp<ViewStyle> }) => (
  <Row style={[{ gap: 12 }, style]}>
    <Icon name={icon} size={22} />
    <Txt bold="500" style={{ flexShrink: 1 }}>{title}</Txt>
  </Row>
);

export function Segments<T extends string>({ options, current, onChange }: {
  options: [string, T][];
  current: T;
  onChange: (value: T) => void;
}) {
  const colors = useColors();
  return (
    <Row>
      {options.map(([label, value]) => (
        <Pressable
          key={value}
          onPress={() => onChange(value)}
          accessibilityRole="button"
          accessibilityState={{ selected: value === current }}
          android_ripple={{ color: colors.ripple }}
          style={{
            borderRadius: CARD_RADIUS, overflow: 'hidden', paddingHorizontal: 16, paddingVertical: 12,
            backgroundColor: value === current ? colors.background : undefined,
          }}
        >
          <Txt kind="secondary" bold="500" color={value === current ? colors.onSurface : colors.secondary}>{label}</Txt>
        </Pressable>
      ))}
    </Row>
  );
}

type Place = { x: number; y: number; width: number; height: number };

/** Opens a list of actions next to whatever [children] draws. */
export function Menu({ actions, children }: {
  actions: [string, () => void][];
  children: (open: () => void) => ReactNode;
}) {
  const colors = useColors();
  const window = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const anchor = useRef<ComponentRef<typeof View>>(null);
  const [place, setPlace] = useState<Place | null>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const open = () =>
    anchor.current?.measureInWindow((x, y, width, height) => {
      setSize(null);
      setPlace({ x, y, width, height });
    });
  const close = () => setPlace(null);

  let left = 0;
  let top = 0;
  if (place && size) {
    left = place.x + size.width <= window.width ? place.x : Math.max(0, place.x + place.width - size.width);
    const below = place.y + place.height;
    const bottom = window.height - insets.bottom;
    top = below + size.height <= bottom ? below : Math.max(insets.top, place.y - size.height);
  }
  return (
    <View ref={anchor} collapsable={false}>
      {children(open)}
      <Modal visible={place !== null} transparent statusBarTranslucent navigationBarTranslucent animationType="fade" onRequestClose={close}>
        <Pressable style={{ flex: 1 }} onPress={close} accessibilityLabel="Close menu">
          <View
            onLayout={(e) => setSize(e.nativeEvent.layout)}
            style={{
              position: 'absolute', left, top, opacity: size ? 1 : 0, minWidth: 112, maxWidth: 280, paddingVertical: 8,
              borderRadius: 4, backgroundColor: colors.raised, elevation: 3,
            }}
          >
            {actions.map(([label, action]) => (
              <Pressable
                key={label}
                accessibilityRole="menuitem"
                android_ripple={{ color: colors.ripple }}
                onPress={() => {
                  close();
                  action();
                }}
                style={{ minHeight: 48, paddingHorizontal: 12, justifyContent: 'center' }}
              >
                <Txt>{label}</Txt>
              </Pressable>
            ))}
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

/** The "•••" button on a card. */
export function MoreMenu({ actions }: { actions: [string, () => void][] }) {
  const colors = useColors();
  return (
    <Menu actions={actions}>
      {(open) => <IconButton icon="more" label="More" onPress={open} color={colors.secondary} />}
    </Menu>
  );
}

export function useKeyboardHeight() {
  const { bottom } = useSafeAreaInsets();
  const [height, setHeight] = useState(Keyboard.metrics()?.height ?? 0);
  useEffect(() => {
    const shown = Keyboard.addListener('keyboardDidShow', (e) => setHeight(e.endCoordinates.height));
    const hidden = Keyboard.addListener('keyboardDidHide', () => setHeight(0));
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);
  return height && height + bottom; // Android doesn't count the navigation bar.
}

export function Dialog({ title, onClose, buttons, children }: Children & {
  title: string;
  onClose: () => void;
  buttons: ReactNode;
}) {
  const colors = useColors();
  const keyboard = useKeyboardHeight();
  return (
    <Modal visible transparent statusBarTranslucent navigationBarTranslucent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: 'center', padding: 24, paddingBottom: 24 + keyboard }}>
        <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: '#00000099' }]} onPress={onClose} accessible={false} />
        <View
          style={{
            alignSelf: 'center', width: '100%', maxWidth: 400, maxHeight: '85%', padding: 24, borderRadius: 28,
            backgroundColor: colors.raised,
          }}
        >
          <Heading>{title}</Heading>
          <ScrollView style={{ marginTop: 16, flexGrow: 0 }} keyboardShouldPersistTaps="handled">
            {typeof children === 'string' ? <Secondary>{children}</Secondary> : children}
          </ScrollView>
          <Row style={{ marginTop: 20, justifyContent: 'flex-end', gap: 8 }}>{buttons}</Row>
        </View>
      </View>
    </Modal>
  );
}

/** Asks before something that can't be undone. */
export const Confirm = ({ title, text, action, danger, onConfirm, onClose }: {
  title: string;
  text: string;
  action: string;
  danger?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) => {
  const colors = useColors();
  return (
    <Dialog
      title={title}
      onClose={onClose}
      buttons={
        <>
          <Button kind="text" label="Cancel" onPress={onClose} />
          <Button
            kind="text"
            label={action}
            color={danger ? colors.error : undefined}
            onPress={() => {
              onClose();
              onConfirm();
            }}
          />
        </>
      }
    >
      {text}
    </Dialog>
  );
};

/** A text field whose label moves to the border once it is used. */
export function Field({ label, hint, radius = 4, surface, style, value, editable = true, multiline, onFocus, onBlur, ...rest }: TextInputProps & {
  label: string;
  hint?: string;
  radius?: number;
  /** The color behind the field. */
  surface?: string;
  style?: StyleProp<ViewStyle>;
  value: string;
}) {
  const colors = useColors();
  const [focused, setFocused] = useState(false);
  const up = focused || value !== '';
  const labelColor = !editable ? colors.onDisabled : focused ? colors.primary : colors.secondary;
  return (
    <View style={[{ paddingTop: 8 }, style]}>
      <View
        style={{
          borderRadius: radius, borderWidth: focused ? 2 : 1, padding: focused ? 0 : 1,
          borderColor: !editable ? colors.disabled : focused ? colors.primary : colors.outline,
        }}
      >
        <TextInput
          {...rest}
          value={value}
          editable={editable}
          multiline={multiline}
          accessibilityLabel={label}
          cursorColor={colors.primary}
          selectionColor={colors.outline}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={{
            fontSize: TEXT.body.fontSize, lineHeight: multiline ? TEXT.body.lineHeight : undefined,
            color: editable ? colors.onSurface : colors.onDisabled, includeFontPadding: false,
            paddingHorizontal: 14, paddingVertical: 14, minHeight: multiline ? 72 : 52, maxHeight: 188,
            textAlignVertical: multiline ? 'top' : 'center',
          }}
        />
      </View>
      <View pointerEvents="none" style={{ position: 'absolute', left: 12, top: up ? 0 : 26 }}>
        <Txt
          kind={up ? 'small' : 'body'}
          color={labelColor}
          accessible={false}
          importantForAccessibility="no"
          style={{ paddingHorizontal: 4, marginVertical: 0, backgroundColor: up ? (surface ?? colors.card) : undefined }}
        >
          {label}
        </Txt>
      </View>
      {hint && <Txt kind="small" color={colors.secondary} style={{ paddingHorizontal: 16, paddingTop: 4 }}>{hint}</Txt>}
    </View>
  );
}

/** Calls [onBack] for Android's back button or gesture. */
export function useBack(onBack: () => void, enabled = true) {
  const latest = useRef(onBack);
  latest.current = onBack;
  useEffect(() => {
    if (!enabled) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      latest.current();
      return true;
    });
    return () => subscription.remove();
  }, [enabled]);
}

/** A screen with a title, opened on top of the tabs. */
export function Page({ title, onBack, children }: Children & { title: string; onBack: () => void }) {
  const insets = useSafeAreaInsets();
  useBack(onBack);
  return (
    <View style={{ flex: 1, paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right }}>
      <Row style={{ padding: 4 }}>
        <IconButton icon="back" label="Back" onPress={onBack} />
        <Heading>{title}</Heading>
      </Row>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, paddingBottom: 16 + insets.bottom, gap: 12 }}>
        {children}
      </ScrollView>
    </View>
  );
}
