import { useEffect, useRef, useState, type ComponentRef, type ReactNode, type Ref } from 'react';
import {
  Animated, BackHandler, Keyboard, Modal, PanResponder, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View,
  type StyleProp, type TextInputProps, type TextProps, type TextStyle, type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { dayOf, longDate, today, WEEKDAYS, weekdayName, partsOf } from '../logic/dates.ts';
import { CATEGORIES, CATEGORY_LABEL, type Category } from '../logic/tasks.ts';
import { Icon, type IconName } from './icons.tsx';
import { CARD_RADIUS, CATEGORY_COLOR, useColors, useText, type Kind } from './theme.ts';

type Children = { children?: ReactNode };

export function Txt({ kind = 'body', color, bold, style, ...rest }: TextProps & {
  kind?: Kind;
  color?: string;
  bold?: TextStyle['fontWeight'];
}) {
  const colors = useColors();
  const text = useText(kind);
  // Headings and small texts sit close to what is around them, without the extra height of their lines.
  const extra = kind === 'body' ? 0 : (text.lineHeight - text.fontSize * 1.172) / 2;
  return (
    <Text
      {...rest}
      style={[
        text,
        { color: color ?? colors.onSurface, includeFontPadding: false, marginVertical: -extra },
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

export function Small(props: TextProps) {
  return <Txt {...props} kind="small" color={useColors().secondary} />;
}

/** The card used on every screen. */
export function Card({ onPress, onLongPress, onComplete, selected, style, children }: Children & {
  onPress?: () => void;
  onLongPress?: () => void;
  /** Offered by screen readers. */
  onComplete?: () => void;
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
      accessibilityActions={onComplete && [{ name: 'complete', label: 'Complete' }]}
      onAccessibilityAction={onComplete}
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
  const text = kind === 'filled' ? colors.onPrimary : colors.primary;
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

const Dot = ({ color, size = 8 }: { color: string; size?: number }) => (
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

export function Segments<T extends string | boolean>({ options, current, onChange }: {
  options: [string, T][];
  current: T;
  onChange: (value: T) => void;
}) {
  const colors = useColors();
  return (
    <Row>
      {options.map(([label, value]) => (
        <Pressable
          key={label}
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

/** Opens a small window with [content] next to whatever [children] draws. */
function Popup({ content, style, children }: {
  content: (close: () => void) => ReactNode;
  style?: StyleProp<ViewStyle>;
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
            style={[
              { position: 'absolute', left, top, opacity: size ? 1 : 0, borderRadius: 20, backgroundColor: colors.raised, elevation: 3 },
              style,
            ]}
          >
            {content(close)}
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

/** The "•••" button with a list of actions. */
export function MoreMenu({ actions }: { actions: [string, () => void][] }) {
  const colors = useColors();
  return (
    <Popup
      style={{ minWidth: 112, maxWidth: 280, paddingVertical: 8 }}
      content={(close) => actions.map(([label, action]) => (
        <Pressable
          key={label}
          accessibilityRole="menuitem"
          android_ripple={{ color: colors.ripple }}
          onPress={() => {
            close();
            action();
          }}
          style={{ minHeight: 48, paddingHorizontal: 16, justifyContent: 'center' }}
        >
          <Txt>{label}</Txt>
        </Pressable>
      ))}
    >
      {(open) => <IconButton icon="more" label="More" onPress={open} color={colors.secondary} />}
    </Popup>
  );
}

export type CardAction = { label: string; icon: IconName; run: () => void };

/** The three dots of a task card, which open a small bar with a few [actions]. Deleting is red. */
export function CardMenu({ actions }: { actions: CardAction[] }) {
  const colors = useColors();
  return (
    <Popup
      style={{ flexDirection: 'row', padding: 6 }}
      content={(close) => actions.map(({ label, icon, run }) => {
        const color = icon === 'delete' ? colors.error : colors.onSurface;
        return (
          <Pressable
            key={label}
            accessibilityRole="button"
            android_ripple={{ color: colors.ripple }}
            onPress={() => {
              close();
              run();
            }}
            style={{
              minWidth: 68, paddingHorizontal: 12, paddingVertical: 12, gap: 8, alignItems: 'center',
              borderRadius: CARD_RADIUS, overflow: 'hidden',
            }}
          >
            <Icon name={icon} size={20} color={color} />
            <Txt kind="secondary" color={color}>{label}</Txt>
          </Pressable>
        );
      })}
    >
      {(open) => <IconButton icon="more" label="More" onPress={open} color={colors.secondary} />}
    </Popup>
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
export const Confirm = ({ title, text, action, cancel = 'Cancel', danger, onConfirm, onClose }: {
  title: string;
  text: string;
  action: string;
  cancel?: string;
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
          <Button kind="text" label={cancel} onPress={onClose} />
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

/** A text field that looks like the cards; [label] is shown while it is empty. */
export function Field({ label, placeholder = label, background, style, editable = true, multiline, ref, ...rest }: TextInputProps & {
  label: string;
  background?: string;
  value: string;
  ref?: Ref<ComponentRef<typeof TextInput>>;
}) {
  const colors = useColors();
  const { fontSize, lineHeight } = useText('body');
  const [focused, setFocused] = useState(false);
  return (
    <TextInput
      {...rest}
      ref={ref}
      editable={editable}
      multiline={multiline}
      placeholder={placeholder}
      placeholderTextColor={placeholder === label ? colors.secondary : colors.outline}
      accessibilityLabel={label}
      cursorColor={colors.primary}
      selectionColor={colors.outline}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={[
        {
          fontSize, lineHeight: multiline ? lineHeight : undefined, includeFontPadding: false,
          color: editable ? colors.onSurface : colors.onDisabled, backgroundColor: background ?? colors.raised,
          borderRadius: CARD_RADIUS, borderWidth: 1, borderColor: focused ? colors.outline : 'transparent',
          paddingHorizontal: 16, paddingVertical: 14, minHeight: multiline ? 2 * lineHeight + 30 : 54,
          maxHeight: 8 * lineHeight + 30, textAlignVertical: multiline ? 'top' : 'center',
        },
        style,
      ]}
    />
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

/** The header of every page: its title and [children] above a thin line. */
export const PageBar = ({ title, onBack, backLabel = 'Back', children }: Children & {
  title: string;
  onBack?: () => void;
  backLabel?: string;
}) => (
  <>
    <Row style={{ minHeight: 64, paddingLeft: onBack ? 4 : 16, paddingRight: 4 }}>
      {onBack && <IconButton icon="back" label={backLabel} onPress={onBack} />}
      <Txt kind="title" accessibilityRole="header" style={{ flex: 1 }}>{title}</Txt>
      {children}
    </Row>
    <Divider style={{ marginHorizontal: 16 }} />
  </>
);

/** A screen with a title, opened on top of the tabs. */
export function Page({ title, onBack, children }: Children & { title: string; onBack: () => void }) {
  const insets = useSafeAreaInsets();
  useBack(onBack);
  return (
    <View style={{ flex: 1, paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right }}>
      <PageBar title={title} onBack={onBack} />
      <ScrollView
        key={title}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16, paddingBottom: 16 + insets.bottom, gap: 12 }}
      >
        {children}
      </ScrollView>
    </View>
  );
}

/** Opens another page; [text] says what is there. */
export const LinkCard = ({ icon, title, text, onPress }: {
  icon: IconName;
  title: string;
  text?: string;
  onPress?: () => void;
}) => (
  <Card onPress={onPress}>
    <Row>
      <View style={{ flex: 1, gap: 4 }}>
        <CardTitle icon={icon} title={title} />
        {text !== undefined && <Secondary style={{ paddingLeft: 34 }}>{text}</Secondary>}
      </View>
      {onPress && <Icon name="chevron" />}
    </Row>
  </Card>
);

/** A window that comes from below and can be pulled down. */
export function Sheet({ onClose, children }: Children & { onClose: () => void }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardHeight();
  const [drag] = useState(() => new Animated.Value(700));
  const settle = () => Animated.timing(drag, { toValue: 0, duration: 250, useNativeDriver: true }).start();
  useEffect(settle, []);
  const close = useRef(onClose);
  close.current = onClose;
  const [handle] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderMove: (_, { dy }) => drag.setValue(Math.max(0, dy)),
      onPanResponderRelease: (_, { dy, vy }) => {
        if (dy > 120 || vy > 1) close.current();
        else settle();
      },
    }),
  );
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
            {children}
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}

/** One of several choices that are all visible. */
export function Choice({ label, selected = false, onPress, style, children }: Children & {
  label: string;
  selected?: boolean;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const colors = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked: selected }}
      android_ripple={{ color: colors.ripple }}
      style={[
        {
          minHeight: 44, paddingHorizontal: 12, paddingVertical: 8, borderRadius: CARD_RADIUS, overflow: 'hidden',
          flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
          backgroundColor: selected ? colors.track : colors.raised,
        },
        style,
      ]}
    >
      {children ?? <Txt kind="secondary" color={selected ? colors.onSurface : colors.secondary}>{label}</Txt>}
    </Pressable>
  );
}

const Square = ({ size, radius, color }: { size: number; radius: number; color: string }) => (
  <View style={{ width: size, height: size, borderRadius: radius, backgroundColor: color }} />
);

/** The priority as its place in the matrix; the label is shown when a task is opened. */
export function PriorityMark({ category, rest }: { category: Category; rest?: string }) {
  const colors = useColors();
  return (
    <View accessible accessibilityLabel={CATEGORY_LABEL[category]} style={{ width: 21, flexDirection: 'row', flexWrap: 'wrap', gap: 3 }}>
      {CATEGORIES.map((c) => (
        <Square key={c} size={9} radius={3} color={c === category ? CATEGORY_COLOR[c] : (rest ?? colors.line)} />
      ))}
    </View>
  );
}

/** Always four squares: one for each of the first [tasks], pale if not due now, and grey for the rest. */
export function Squares({ tasks }: { tasks: { category: Category; due: boolean }[] }) {
  const colors = useColors();
  return (
    <Row style={{ gap: 6 }}>
      {[0, 1, 2, 3].map((i) => {
        const task = tasks[i];
        return <Square key={i} size={12} radius={4} color={task ? CATEGORY_COLOR[task.category] + (task.due ? '' : '4D') : colors.line} />;
      })}
    </Row>
  );
}

/** The weekdays as letters. */
export function WeekRow({ selected, onSelect }: { selected: number | null; onSelect: (weekday: number) => void }) {
  return (
    <Row style={{ gap: 6, marginVertical: 8 }}>
      {WEEKDAYS.map((name, day) => <DayBox key={day} name={name} selected={day === selected} onPress={() => onSelect(day)} />)}
    </Row>
  );
}

const DayBox = ({ name, selected, onPress }: { name: string; selected: boolean; onPress: () => void }) => {
  const colors = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityLabel={name}
      accessibilityState={{ checked: selected }}
      style={{
        flex: 1, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: CARD_RADIUS,
        backgroundColor: selected ? colors.track : undefined,
      }}
    >
      <Txt kind="secondary" color={selected ? colors.onSurface : colors.secondary}>{name[0]}</Txt>
    </Pressable>
  );
};

/**
 * Seven [days], with a dot on every day that is [marked].
 * Without [dates], a letter stands for that weekday in every week; today's is brighter.
 */
export function DateRow({ days, selected, onSelect, marked, dates = true }: {
  days: number[];
  selected: number | null;
  onSelect: (day: number) => void;
  marked: (day: number) => boolean;
  dates?: boolean;
}) {
  const colors = useColors();
  const now = today();
  return (
    <Row style={{ gap: 6 }}>
      {days.map((day) => {
        const bright = day === selected || day === now;
        const color = bright ? colors.onSurface : colors.secondary;
        return (
          <Pressable
            key={day}
            onPress={() => onSelect(day)}
            accessibilityRole="radio"
            accessibilityLabel={dates ? longDate(day) : weekdayName(day)}
            accessibilityState={{ checked: day === selected }}
            style={{
              flex: 1, height: dates ? 66 : 52, alignItems: 'center', justifyContent: 'center', borderRadius: CARD_RADIUS,
              backgroundColor: day === selected ? colors.track : undefined,
            }}
          >
            <Txt kind={dates ? 'small' : 'body'} color={color} bold={bright && !dates ? '500' : undefined}>{weekdayName(day)[0]}</Txt>
            {dates && <Txt color={color} bold="500" style={{ marginTop: 4 }}>{partsOf(day).date}</Txt>}
            <View style={{ marginTop: 5, opacity: marked(day) ? 1 : 0 }}><Dot color={color} size={4} /></View>
          </Pressable>
        );
      })}
    </Row>
  );
}

const BAR_AREA = 96;

/** One bar for every day; [say] tells its value to a screen reader. */
export function DayBars({ days, numbers, say }: {
  days: { day: number; count: number }[];
  numbers?: boolean;
  say: (count: number) => string;
}) {
  const colors = useColors();
  const now = dayOf(Date.now());
  const most = Math.max(1, ...days.map((d) => d.count));
  return (
    <View style={{ flexDirection: 'row', gap: 6, alignItems: 'flex-end' }}>
      {days.map(({ day, count }) => (
        <View key={day} accessible accessibilityLabel={`${weekdayName(day)}: ${say(count)}`} style={{ flex: 1, gap: 8, alignItems: 'center' }}>
          {numbers && count > 0 && <Small>{count}</Small>}
          <View
            style={{
              alignSelf: 'stretch', height: Math.max(6, (BAR_AREA * count) / most), borderRadius: count > 0 ? 10 : 3,
              backgroundColor: count === 0 ? colors.line : colors.good, opacity: count === 0 || day === now ? 1 : 0.45,
            }}
          />
          <Txt kind="secondary" color={day === now ? colors.onSurface : colors.secondary}>{weekdayName(day)[0]}</Txt>
        </View>
      ))}
    </View>
  );
}
