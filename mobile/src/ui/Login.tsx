import * as Crypto from 'expo-crypto';
import { useRef, useState, type ComponentProps } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import DonePhone from '../../modules/done-phone';
import { ApiError, Cloud, messageOf } from '../logic/api.ts';
import {
  Button, Card, CardTitle, Dialog, Field, Heading, IconButton, MoreMenu, Row, Secondary, Txt, useBack,
  useKeyboardHeight,
} from './components.tsx';
import { GoogleIcon, Icon, type IconName } from './icons.tsx';
import { CARD_RADIUS, useColors } from './theme.ts';

const GOOGLE_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID;
const LOGO = require('../../assets/icon-foreground.png');
const MIN_PASSWORD = 8;

const MAX_CODE = 10;

const MODES = {
  start: { title: 'Done', action: '', text: '' },
  logIn: { title: 'Log in', action: 'Log in', text: 'Welcome back.' },
  signUp: { title: 'Sign up', action: 'Create account', text: 'Your tasks stay the same on all your phones.' },
  confirm: {
    title: 'Check your email', action: 'Continue',
    text: 'We sent you a code. Check spam too. No code? You may already have an account, so try logging in.',
  },
  forgot: { title: 'Forgot password', action: 'Send code', text: 'We send you a code by email.' },
  reset: {
    title: 'New password', action: 'Save and log in',
    text: 'If this email has an account, a code is on its way. Check spam too.',
  },
};

type Mode = keyof typeof MODES;

const WIDE = { minHeight: 50, borderRadius: 25 };

/** [owner] is set when the session expired: only that account may continue with these tasks. */
export function LoginScreen({ owner, onLoggedIn, onSkip }: {
  owner: string | null;
  onLoggedIn: (email: string, refreshToken: string) => void;
  onSkip: () => void;
}) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardHeight();
  const refreshToken = useRef<string | null>(null);
  const [cloud] = useState(() => new Cloud(null, (token) => (refreshToken.current = token)));
  const [mode, setMode] = useState<Mode>('start');
  const [email, setEmail] = useState(owner ?? '');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [message, setMessage] = useState('');
  const [working, setWorking] = useState(false);

  const needsCode = mode === 'confirm' || mode === 'reset';
  const needsPassword = mode === 'logIn' || mode === 'signUp' || mode === 'reset';
  const address = email.trim().toLowerCase();

  async function attempt(work: () => Promise<void>) {
    setWorking(true);
    setMessage('');
    try {
      await work();
    } catch (e) {
      setMessage(messageOf(e));
    }
    setWorking(false);
  }

  function open(next: Mode) {
    setMode(next);
    // The password is needed again to confirm a new account.
    if (next !== 'confirm') setPassword('');
    setCode('');
    setMessage('');
  }

  const enter = () => onLoggedIn(cloud.email, refreshToken.current!);

  const submit = () =>
    attempt(async () => {
      if (mode === 'forgot') {
        await cloud.sendCode(address, 'recovery');
        return open('reset');
      }
      if (mode === 'signUp' && !(await cloud.signUp(address, password))) return open('confirm');
      if (mode === 'confirm') await cloud.confirmEmail(address, password, code);
      if (mode === 'reset') await cloud.resetPassword(address, code, password);
      if (mode === 'logIn') {
        try {
          await cloud.logIn(address, password);
        } catch (e) {
          if (!(e instanceof ApiError) || e.code !== 'email_not_confirmed') throw e;
          await cloud.sendCode(address, 'signup');
          return open('confirm');
        }
      }
      enter();
    });

  const sendAgain = () =>
    attempt(async () => {
      await cloud.sendCode(address, mode === 'confirm' ? 'signup' : 'recovery');
      setMessage('We sent a new code. Check spam too.');
    });

  const continueWithGoogle = () =>
    attempt(async () => {
      const nonce = Crypto.randomUUID();
      // Google gets only the hash; the server compares it with the nonce itself.
      const hash = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, nonce);
      const google = await DonePhone.chooseGoogleAccount(GOOGLE_CLIENT_ID!, hash);
      if (owner !== null && google.email.toLowerCase() !== owner.toLowerCase()) {
        throw new Error(`The tasks on this phone belong to ${owner}. Choose that account.`);
      }
      await cloud.logInWithGoogle(google.idToken, nonce);
      enter();
    });

  function back() {
    if (working) return;
    if (mode === 'start') onSkip();
    else open(mode === 'logIn' || mode === 'signUp' ? 'start' : 'logIn');
  }
  useBack(back);

  const padding = { paddingTop: insets.top + 12, paddingBottom: (keyboard || insets.bottom) + 12, paddingHorizontal: 24 };
  if (mode === 'start') {
    return (
      <View style={[{ flex: 1 }, padding]}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 92, height: 92, borderRadius: 27, overflow: 'hidden', backgroundColor: '#232326' }}>
            {/* The launcher shows only the middle two thirds of this picture. */}
            <Image source={LOGO} style={{ position: 'absolute', left: -23, top: -23, width: 138, height: 138 }} />
          </View>
          <Txt kind="title" style={{ marginTop: 20 }}>Done</Txt>
          <Secondary style={{ marginTop: 10 }}>
            {owner === null ? 'Say it, and it becomes a task.' : `Please log in again as ${owner}.`}
          </Secondary>
        </ScrollView>
        {message !== '' && <Secondary style={{ paddingVertical: 12, textAlign: 'center' }}>{message}</Secondary>}
        {GOOGLE_CLIENT_ID && (
          <Button
            label={working ? 'Please wait…' : 'Continue with Google'} onPress={continueWithGoogle} disabled={working} style={WIDE}
            icon={<View style={{ marginRight: 12 }}><GoogleIcon size={20} /></View>}
          />
        )}
        <Button kind="outlined" label="Continue with email" onPress={() => open('logIn')} disabled={working} style={WIDE} />
        <Button kind="text" label="Not now" color={colors.secondary} onPress={onSkip} disabled={working} />
      </View>
    );
  }

  const incomplete = !email.includes('@') || (needsCode && code === '') ||
    (needsPassword && password.length < (mode === 'logIn' ? 1 : MIN_PASSWORD));
  const { title, text, action } = MODES[mode];
  return (
    <View style={[{ flex: 1 }, padding]}>
      <ScrollView keyboardShouldPersistTaps="handled">
        <View style={{ marginLeft: -12 }}><IconButton icon="back" label="Back" onPress={back} disabled={working} /></View>
        <Txt kind="title" style={{ marginTop: 12 }}>{title}</Txt>
        <Secondary style={{ marginTop: 10 }}>{text}</Secondary>
        {needsCode ? <CodeField code={code} onChange={setCode} /> : (
          <LoginField
            label="Email" value={email} onChangeText={setEmail} editable={owner === null}
            keyboardType="email-address" autoComplete="email"
          />
        )}
        {needsPassword && (
          <LoginField
            label={mode === 'reset' ? 'New password' : 'Password'} value={password} onChangeText={setPassword} secureTextEntry
            placeholder={mode === 'logIn' ? '' : `At least ${MIN_PASSWORD} characters`}
            autoComplete={mode === 'logIn' ? 'current-password' : 'new-password'}
          />
        )}
        {mode === 'logIn' && (
          <Button
            kind="text" label="Forgot password?" color={colors.secondary} onPress={() => open('forgot')} disabled={working}
            style={{ alignSelf: 'flex-end' }}
          />
        )}
        {message !== '' && <Secondary style={{ paddingTop: 16 }} accessibilityLiveRegion="polite">{message}</Secondary>}
        <Button
          label={working ? 'Please wait…' : action} onPress={submit} disabled={working || incomplete}
          style={[WIDE, { marginTop: mode === 'logIn' ? 8 : 24 }]}
        />
        {needsCode && (
          <Button kind="text" label="Send a new code" color={colors.secondary} onPress={sendAgain} disabled={working} />
        )}
      </ScrollView>
      {keyboard === 0 && owner === null && (mode === 'logIn' || mode === 'signUp') && (
        <Row style={{ justifyContent: 'center' }}>
          <Txt color={colors.secondary}>{mode === 'logIn' ? 'New here?' : 'Already have an account?'}</Txt>
          <Button
            kind="text" label={mode === 'logIn' ? 'Sign up' : 'Log in'} disabled={working}
            onPress={() => open(mode === 'logIn' ? 'signUp' : 'logIn')}
          />
        </Row>
      )}
    </View>
  );
}

const LoginField = (props: ComponentProps<typeof Field>) => (
  <View style={{ paddingTop: 20, gap: 10 }}>
    <Secondary importantForAccessibility="no">{props.label}</Secondary>
    <Field placeholder="" background={useColors().card} autoCapitalize="none" autoCorrect={false} {...props} />
  </View>
);

/** A box for every number of the code. Longer codes get more boxes. */
function CodeField({ code, onChange }: { code: string; onChange: (code: string) => void }) {
  const colors = useColors();
  return (
    <View style={{ marginTop: 24 }}>
      <Row style={{ gap: 8 }}>
        {Array.from({ length: Math.max(6, code.length) }, (_, i) => (
          <View
            key={i}
            style={{
              flex: 1, height: 54, borderRadius: CARD_RADIUS, borderWidth: 1, alignItems: 'center', justifyContent: 'center',
              backgroundColor: colors.card, borderColor: i === code.length ? colors.outline : 'transparent',
            }}
          >
            <Heading>{code[i] ?? ''}</Heading>
          </View>
        ))}
      </Row>
      <TextInput
        value={code} onChangeText={(text) => onChange(text.replace(/\D/g, '').slice(0, MAX_CODE))} keyboardType="number-pad"
        accessibilityLabel="Code from the email" caretHidden autoFocus
        style={[StyleSheet.absoluteFill, { opacity: 0.02, color: 'transparent' }]}
      />
    </View>
  );
}

/** [expired] means the account needs its password again before it can sync. */
export function AccountCard({ email, status, expired, onLogIn, onSwitch, onLogOut, onDelete }: {
  email: string | null;
  status: string;
  expired: boolean;
  onLogIn: () => void;
  onSwitch: () => void;
  onLogOut: () => void;
  onDelete: () => void;
}) {
  const menu: [string, () => void][] = [
    ...(expired ? [['Log in again', onLogIn] as [string, () => void]] : []),
    ['Switch account', onSwitch],
    ['Log out', onLogOut],
    ['Delete my account', onDelete],
  ];
  return (
    <Card onPress={onSwitch}>
      <Row>
        <View style={{ flex: 1, gap: 4 }}>
          <CardTitle icon="account" title={email ?? 'Log in or sign up'} />
          <Secondary style={{ paddingLeft: 34 }}>{email === null ? 'Save your tasks online' : status}</Secondary>
        </View>
        {email === null ? <Icon name="chevron" /> : <MoreMenu actions={menu} />}
      </Row>
    </Card>
  );
}

export const AccountChooser = ({ accounts, current, onChoose, onAdd, onClose }: {
  accounts: string[];
  current: string | null;
  onChoose: (account: string) => void;
  onAdd: () => void;
  onClose: () => void;
}) => (
  <Dialog title="Switch account" onClose={onClose} buttons={<Button kind="text" label="Cancel" onPress={onClose} />}>
    {accounts.map((account) => (
      <AccountRow
        key={account} icon="account" label={account} selected={account === current}
        onPress={() => (account === current ? onClose() : onChoose(account))}
      />
    ))}
    <AccountRow icon="add" label="Add another account" onPress={onAdd} />
  </Dialog>
);

function AccountRow({ icon, label, selected, onPress }: {
  icon: IconName;
  label: string;
  selected?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      android_ripple={{ color: useColors().ripple }}
      style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 12 }}
    >
      <CardTitle icon={icon} title={label} style={{ flex: 1 }} />
      {selected && <Icon name="check" />}
    </Pressable>
  );
}
