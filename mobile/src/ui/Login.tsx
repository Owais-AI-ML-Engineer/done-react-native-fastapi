import * as Crypto from 'expo-crypto';
import { useRef, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import DonePhone from '../../modules/done-phone';
import { ApiError, Cloud, messageOf } from '../logic/api.ts';
import {
  Button, Card, CardTitle, Dialog, Field, Heading, MoreMenu, Row, Secondary, Segments, useBack, useKeyboardHeight,
} from './components.tsx';
import { GoogleIcon, Icon, type IconName } from './icons.tsx';
import { CARD_RADIUS, useColors } from './theme.ts';

const GOOGLE_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID;
const MIN_PASSWORD = 8;

const MODES = {
  logIn: { title: 'Log in', action: 'Log in' },
  signUp: { title: 'Create account', action: 'Create account' },
  confirm: { title: 'Confirm your email', action: 'Confirm' },
  reset: { title: 'Reset password', action: 'Save and log in' },
};

type Mode = keyof typeof MODES;

/** [owner] is set when the session expired: only that account may continue with these tasks. */
export function LoginScreen({ owner, onLoggedIn, onSkip }: {
  owner: string | null;
  onLoggedIn: (email: string, refreshToken: string) => void;
  onSkip: () => void;
}) {
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardHeight();
  const refreshToken = useRef<string | null>(null);
  const [cloud] = useState(() => new Cloud(null, (token) => (refreshToken.current = token)));
  const [mode, setMode] = useState<Mode>('logIn');
  const [email, setEmail] = useState(owner ?? '');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [message, setMessage] = useState('');
  const [working, setWorking] = useState(false);

  const needsCode = mode === 'confirm' || mode === 'reset';
  const minPassword = mode === 'logIn' ? 1 : MIN_PASSWORD;
  const address = email.trim().toLowerCase();
  const hasEmail = email.includes('@');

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

  function askForCode(newMode: Mode, text: string) {
    setMode(newMode);
    setPassword('');
    setCode('');
    setMessage(text);
  }

  /** False if the user must first enter the code sent to the email address. */
  async function send(): Promise<boolean> {
    if (mode === 'signUp') return cloud.signUp(address, password);
    if (mode === 'confirm') await cloud.confirmEmail(address, code);
    if (mode === 'reset') await cloud.resetPassword(address, code, password);
    if (mode === 'logIn') {
      try {
        await cloud.logIn(address, password);
      } catch (e) {
        if (!(e instanceof ApiError) || e.code !== 'email_not_confirmed') throw e;
        await cloud.resendConfirmation(address);
        return false;
      }
    }
    return true;
  }

  const submit = () =>
    attempt(async () => {
      if (await send()) return onLoggedIn(address, refreshToken.current!);
      askForCode(
        'confirm',
        'We sent a code to your email. Check spam too. No code? You may already have an account, so try logging in.',
      );
    });

  const sendCode = () =>
    attempt(async () => {
      if (mode === 'confirm') {
        await cloud.resendConfirmation(address);
        setMessage('We sent a new code. Check spam too.');
      } else {
        await cloud.sendResetCode(address);
        askForCode('reset', 'If this email has an account, a code is on its way. Check spam too.');
      }
    });

  const continueWithGoogle = () =>
    attempt(async () => {
      const nonce = Crypto.randomUUID();
      // Google gets only the hash; Supabase compares it with the nonce itself.
      const hash = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, nonce);
      const google = await DonePhone.chooseGoogleAccount(GOOGLE_CLIENT_ID!, hash);
      const account = google.email.toLowerCase();
      if (owner !== null && account !== owner.toLowerCase()) {
        throw new Error(`The tasks on this phone belong to ${owner}. Choose that account.`);
      }
      await cloud.logInWithGoogle(google.idToken, nonce);
      onLoggedIn(account, refreshToken.current!);
    });

  function back() {
    if (!needsCode) return onSkip();
    setMode('logIn');
    setMessage('');
  }

  useBack(back);
  return (
    <ScrollView
      style={{ flex: 1 }}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{
        padding: 16, gap: 12, paddingTop: insets.top + 48, paddingBottom: insets.bottom + 16 + keyboard,
      }}
    >
      <Heading>{MODES[mode].title}</Heading>
      <Secondary>Your tasks are saved online and stay the same on all your phones.</Secondary>
      <Card>
        {owner === null && !needsCode && (
          <Segments<Mode>
            options={[['Log in', 'logIn'], ['Sign up', 'signUp']]}
            current={mode}
            onChange={(newMode) => {
              setMode(newMode);
              setMessage('');
            }}
          />
        )}
        <Field
          label="Email" value={email} onChangeText={setEmail} editable={owner === null && !needsCode}
          radius={CARD_RADIUS} style={{ marginTop: 8 }} keyboardType="email-address" autoCapitalize="none"
          autoCorrect={false} autoComplete="email"
        />
        {needsCode && (
          <Field
            label="Code from the email" value={code} onChangeText={(text) => setCode(text.replace(/\D/g, ''))}
            radius={CARD_RADIUS} style={{ marginTop: 12 }} keyboardType="number-pad"
          />
        )}
        {mode !== 'confirm' && (
          <Field
            label={mode === 'reset' ? 'New password' : 'Password'} value={password} onChangeText={setPassword}
            hint={mode === 'logIn' ? undefined : `At least ${MIN_PASSWORD} characters`} radius={CARD_RADIUS}
            style={{ marginTop: 12 }} secureTextEntry autoCapitalize="none" autoCorrect={false}
            autoComplete={mode === 'logIn' ? 'current-password' : 'new-password'}
          />
        )}
        {message !== '' && <Secondary style={{ paddingTop: 12 }}>{message}</Secondary>}
        <Button
          label={working ? 'Please wait…' : MODES[mode].action}
          onPress={submit}
          disabled={
            working || !hasEmail || (mode !== 'confirm' && password.length < minPassword) || (needsCode && code === '')
          }
          style={{ marginTop: 20 }}
        />
        {mode !== 'signUp' && (
          <Button
            kind="text" label={needsCode ? 'Send a new code' : 'Forgot password?'} onPress={sendCode}
            disabled={working || !hasEmail} style={{ alignSelf: 'center', marginTop: 8 }}
          />
        )}
      </Card>
      {GOOGLE_CLIENT_ID && !needsCode && (
        <Button
          kind="outlined" label="Continue with Google" onPress={continueWithGoogle} disabled={working}
          icon={<View style={{ marginRight: 12 }}><GoogleIcon size={20} /></View>}
        />
      )}
      <Button
        kind="text" label={needsCode ? 'Back to log in' : 'Not now'} onPress={back} disabled={working}
        style={{ alignSelf: 'center' }}
      />
    </ScrollView>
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
        <View style={{ flex: 1 }}>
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
