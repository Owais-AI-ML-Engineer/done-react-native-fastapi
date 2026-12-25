import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { isKeyValid, MODELS } from '../logic/api.ts';
import type { Settings } from '../storage.ts';
import { VERSION } from '../updates.ts';
import {
  Button, Card, CardTitle, Dialog, Divider, Field, Menu, MoreMenu, Page, Row, Secondary, Segments, Txt,
} from './components.tsx';
import { Icon, type IconName } from './icons.tsx';
import { useColors } from './theme.ts';

export function SettingsScreen({ settings, onChange, newVersion, onUpdate, onBack }: {
  settings: Settings;
  onChange: (settings: Settings) => void;
  newVersion: string | null;
  onUpdate: () => void;
  onBack: () => void;
}) {
  const { ai } = settings;
  return (
    <Page title="Settings" onBack={onBack}>
      <Secondary>Appearance</Secondary>
      <Card>
        <CardTitle icon="palette" title="Theme" style={{ marginBottom: 8 }} />
        <Segments
          options={[['Dark', 'DARK'], ['Light', 'LIGHT'], ['System', 'SYSTEM']]}
          current={settings.theme}
          onChange={(theme) => onChange({ ...settings, theme })}
        />
      </Card>
      <Secondary style={{ paddingTop: 8 }}>Artificial intelligence</Secondary>
      <KeysCard keys={settings.apiKeys} onKeys={(apiKeys) => onChange({ ...settings, apiKeys })} />
      <Card>
        <ChoiceRow
          icon="model" title="Model selection" current={ai.model}
          options={[['Automatic', null], ...MODELS.map((m): [string, string] => [m, m])]}
          onChange={(model) => onChange({ ...settings, ai: { ...ai, model } })}
        />
        <Divider style={{ marginVertical: 12 }} />
        <ChoiceRow
          icon="bolt" title="Performance mode" current={ai.accurate}
          options={[['Low latency', false], ['Best accuracy', true]]}
          onChange={(accurate) => onChange({ ...settings, ai: { ...ai, accurate } })}
        />
        <Divider style={{ marginVertical: 12 }} />
        <ChoiceRow
          icon="mic" title="Speech to text" current={settings.phoneSpeech}
          options={[['Gemini', false], ['Phone voice typing', true]]}
          onChange={(phoneSpeech) => onChange({ ...settings, phoneSpeech })}
        />
      </Card>
      <Secondary style={{ paddingTop: 8 }}>About</Secondary>
      <Card onPress={onUpdate}>
        <TitleAndValue
          icon="update" title="App update"
          value={newVersion ? `Version ${newVersion} is available` : `Version ${VERSION}`}
        />
      </Card>
    </Page>
  );
}

const TitleAndValue = ({ icon, title, value }: { icon: IconName; title: string; value: string }) => (
  <Row>
    <View style={{ flex: 1 }}>
      <CardTitle icon={icon} title={title} />
      <Secondary style={{ paddingLeft: 34 }}>{value}</Secondary>
    </View>
    <Icon name="chevron" />
  </Row>
);

/** A setting showing its current value; tapping it lists the [options]. */
function ChoiceRow<T>({ icon, title, options, current, onChange }: {
  icon: IconName;
  title: string;
  options: [string, T][];
  current: T;
  onChange: (value: T) => void;
}) {
  const ripple = useColors().ripple;
  const label = options.find(([, value]) => value === current)?.[0] ?? '';
  return (
    <Menu actions={options.map(([name, value]) => [name, () => onChange(value)])}>
      {(open) => (
        <Pressable onPress={open} accessibilityRole="button" android_ripple={{ color: ripple }}>
          <TitleAndValue icon={icon} title={title} value={label} />
        </Pressable>
      )}
    </Menu>
  );
}

function KeysCard({ keys, onKeys }: { keys: string[]; onKeys: (keys: string[]) => void }) {
  // Position of the key being edited; keys.length means a new one, null means closed.
  const [editing, setEditing] = useState<number | null>(null);
  // A missing entry is still being checked; null means Gemini could not be reached.
  const [valid, setValid] = useState<Map<string, boolean | null>>(new Map());
  useEffect(() => {
    let current = true;
    keys.filter((key) => !valid.has(key)).forEach(async (key) => {
      const result = await isKeyValid(key);
      if (current) setValid((old) => new Map(old).set(key, result));
    });
    return () => {
      current = false;
    };
  }, [keys]);

  const inUse = keys.find((key) => valid.get(key) === true);
  return (
    <Card>
      <CardTitle icon="key" title="Gemini API keys" />
      {keys.map((key, index) => (
        <View key={key}>
          <Divider style={{ marginVertical: 12 }} />
          <Row>
            <View style={{ flex: 1 }}>
              <Txt>API key {index + 1}</Txt>
              <Secondary>{'••••••••' + key.slice(-4)}</Secondary>
            </View>
            <KeyStatus valid={valid.get(key)} inUse={key === inUse} />
            <MoreMenu
              actions={[
                ['Edit', () => setEditing(index)],
                ['Remove', () => onKeys(keys.filter((k) => k !== key))],
              ]}
            />
          </Row>
        </View>
      ))}
      <Button
        kind="outlined" label="Add API key" onPress={() => setEditing(keys.length)} style={{ marginTop: 20 }}
        icon={<View style={{ marginRight: 8 }}><Icon name="add" color={useColors().secondary} /></View>}
      />
      {editing !== null && (
        <KeyDialog
          initial={keys[editing] ?? ''}
          onClose={() => setEditing(null)}
          onSave={(key) => {
            onKeys([...new Set([...keys.slice(0, editing), key, ...keys.slice(editing + 1)])]);
            setEditing(null);
          }}
        />
      )}
    </Card>
  );
}

/** The first valid key is the one in use; other valid keys wait as standby. */
function KeyStatus({ valid, inUse }: { valid: boolean | null | undefined; inUse: boolean }) {
  const colors = useColors();
  let [label, color] = ['Standby', colors.secondary];
  if (valid === undefined) label = 'Checking…';
  else if (valid === null) label = 'Not checked';
  else if (!valid) [label, color] = ['Invalid', colors.error];
  else if (inUse) [label, color] = ['● Valid', colors.good];
  return <Txt kind="small" color={color}>{label}</Txt>;
}

function KeyDialog({ initial, onClose, onSave }: { initial: string; onClose: () => void; onSave: (key: string) => void }) {
  const [key, setKey] = useState(initial);
  return (
    <Dialog
      title="Gemini API key"
      onClose={onClose}
      buttons={
        <>
          <Button kind="text" label="Cancel" onPress={onClose} />
          <Button kind="text" label="Save" onPress={() => onSave(key)} disabled={key === ''} />
        </>
      }
    >
      <Field
        label="API key" value={key} surface={useColors().raised} autoFocus secureTextEntry autoCapitalize="none" autoCorrect={false}
        // Pasted keys often carry spaces or line breaks, which are never part of a key.
        onChangeText={(text) => setKey(text.replace(/[^!-~]/g, ''))}
      />
    </Dialog>
  );
}
