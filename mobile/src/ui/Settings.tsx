import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { isKeyValid, MODELS } from '../logic/api.ts';
import { today } from '../logic/dates.ts';
import { monthUsage, type Usage } from '../logic/stats.ts';
import type { ApiKeys } from '../logic/sync.ts';
import { NORMAL_TEXT, TEXT_SIZES, type Settings } from '../storage.ts';
import { HAS_UPDATES, VERSION } from '../updates.ts';
import {
  Button, Card, CardTitle, Choice, DayBars, Dialog, Divider, Field, Heading, LinkCard, MoreMenu, Page, Row, Secondary, Txt,
} from './components.tsx';
import { Icon, type IconName } from './icons.tsx';
import { CARD_RADIUS, useColors } from './theme.ts';

const PAGES = { all: 'Settings', keys: 'Gemini API keys', advanced: 'Advanced' };

/** "gemini-3.5-flash-lite" becomes "3.5 Flash-Lite". */
const modelName = (model: string) => {
  const [, version, ...name] = model.split('-');
  return `${version} ${name.map((word) => word[0].toUpperCase() + word.slice(1)).join('-')}`;
};

export function SettingsScreen({ settings, onChange, usage, newVersion, onUpdate, onSaveCopy, onBringBack, onBack }: {
  settings: Settings;
  onChange: (settings: Settings) => void;
  usage: Usage;
  newVersion: string | null;
  onUpdate: () => void;
  onSaveCopy: () => void;
  onBringBack: () => void;
  onBack: () => void;
}) {
  const [page, setPage] = useState<keyof typeof PAGES>('all');
  const { ai, apiKeys } = settings;
  const count = apiKeys.keys.length;
  function saveKeys(keys: string[]) {
    // Always later than the last change, even if the phone's clock was set back.
    const changed: ApiKeys = { keys, changed_at: Math.max(Date.now(), apiKeys.changed_at + 1) };
    onChange({ ...settings, apiKeys: changed });
  }
  return (
    <Page title={PAGES[page]} onBack={() => (page === 'all' ? onBack() : setPage('all'))}>
      {page === 'all' && (
        <>
          <Secondary>Appearance</Secondary>
          <ChoiceRow
            icon="palette" title="Theme" current={settings.theme} options={[['Dark', 'DARK'], ['Light', 'LIGHT'], ['System', 'SYSTEM']]}
            onChange={(theme) => onChange({ ...settings, theme })}
          />
          <TextSizeCard size={settings.textSize} onChange={(textSize) => onChange({ ...settings, textSize })} />
          <Secondary style={{ paddingTop: 8 }}>Artificial intelligence</Secondary>
          <LinkCard
            icon="key" title={PAGES.keys} onPress={() => setPage('keys')}
            text={count === 0 ? 'Add a key for smarter tasks' : count === 1 ? '1 key' : `${count} keys`}
          />
          <LinkCard icon="model" title={PAGES.advanced} text="Usage, model, speed and voice" onPress={() => setPage('advanced')} />
          <Secondary style={{ paddingTop: 8 }}>Your data</Secondary>
          <LinkCard icon="copy" title="Save a copy" text="One file with all your tasks" onPress={onSaveCopy} />
          <LinkCard icon="restore" title="Bring back a copy" text="Adds the tasks from a file" onPress={onBringBack} />
          <Secondary style={{ paddingTop: 8 }}>About</Secondary>
          <LinkCard
            icon="update" title={HAS_UPDATES ? 'App update' : 'Done'} onPress={HAS_UPDATES ? onUpdate : undefined}
            text={newVersion ? `Version ${newVersion} is available` : `Version ${VERSION}`}
          />
        </>
      )}
      {page === 'keys' && <KeysCard keys={apiKeys.keys} onKeys={saveKeys} />}
      {page === 'advanced' && (
        <>
          <UsageCard usage={usage} />
          <ChoiceRow
            icon="model" title="Model selection" current={ai.model}
            options={[['Automatic', null], ...MODELS.map((m): [string, string] => [modelName(m), m])]}
            onChange={(model) => onChange({ ...settings, ai: { ...ai, model } })}
          />
          <ChoiceRow
            icon="bolt" title="Performance mode" current={ai.accurate}
            options={[['Low latency', false], ['Best accuracy', true]]}
            onChange={(accurate) => onChange({ ...settings, ai: { ...ai, accurate } })}
          />
          <ChoiceRow
            icon="mic" title="Speech to text" current={settings.phoneSpeech}
            options={[['Gemini', false], ['Phone voice typing', true]]}
            onChange={(phoneSpeech) => onChange({ ...settings, phoneSpeech })}
          />
        </>
      )}
    </Page>
  );
}

function UsageCard({ usage }: { usage: Usage }) {
  const now = today();
  const { requests, tokens } = monthUsage(usage, now);
  const days = [6, 5, 4, 3, 2, 1, 0].map((ago) => ({ day: now - ago, count: usage[now - ago]?.[1] ?? 0 }));
  return (
    <Card>
      <CardTitle icon="bolt" title="Gemini this month" />
      <Row style={{ paddingTop: 16, paddingBottom: 20 }}>
        {([['requests', requests], ['tokens', tokens]] as const).map(([label, count]) => (
          <View key={label} style={{ flex: 1, gap: 6 }}>
            <Heading>{count.toLocaleString()}</Heading>
            <Secondary>{label}</Secondary>
          </View>
        ))}
      </Row>
      <DayBars days={days} say={(count) => `${count} tokens`} />
      <Secondary style={{ paddingTop: 12 }}>Tokens in the last 7 days, on this phone</Secondary>
    </Card>
  );
}

/** A setting with all its [options] visible. */
const ChoiceRow = <T,>({ icon, title, options, current, onChange }: {
  icon: IconName;
  title: string;
  options: [string, NoInfer<T>][];
  current: T;
  onChange: (value: T) => void;
}) => (
  <Card>
    <CardTitle icon={icon} title={title} />
    <Row style={{ flexWrap: 'wrap', gap: 8, paddingTop: 14 }}>
      {options.map(([label, value]) => (
        <Choice key={label} label={label} selected={value === current} onPress={() => onChange(value)} />
      ))}
    </Row>
  </Card>
);

function TextSizeCard({ size, onChange }: { size: number; onChange: (size: number) => void }) {
  const [least, most] = TEXT_SIZES;
  return (
    <Card>
      <Row>
        <CardTitle icon="text" title="Text size" style={{ flex: 1 }} />
        <Choice label="−" onPress={() => onChange(Math.max(size - 1, least))} />
        <Txt bold="500" style={{ width: 52, textAlign: 'center' }}>{size}</Txt>
        <Choice label="+" onPress={() => onChange(Math.min(size + 1, most))} />
      </Row>
      <Secondary style={{ paddingLeft: 34, paddingTop: 8 }}>
        {size === NORMAL_TEXT ? 'Normal' : `From ${least} to ${most}. Normal is ${NORMAL_TEXT}.`}
      </Secondary>
    </Card>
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
        kind="outlined" label="Add API key" onPress={() => setEditing(keys.length)} style={{ marginTop: 20, borderRadius: CARD_RADIUS }}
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
        label="API key" value={key} background={useColors().card} autoFocus secureTextEntry autoCapitalize="none" autoCorrect={false}
        // Pasted keys often carry spaces or line breaks, which are never part of a key.
        onChangeText={(text) => setKey(text.replace(/[^!-~]/g, ''))}
      />
    </Dialog>
  );
}
