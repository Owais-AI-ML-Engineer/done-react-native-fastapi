import * as ImagePicker from 'expo-image-picker';
import { useState, type ReactNode } from 'react';
import { Image, Linking, ToastAndroid, View } from 'react-native';

import type { Profile } from '../storage.ts';
import { Button, Dialog, Field, LinkCard, Page, Row, Secondary } from './components.tsx';
import { Icon } from './icons.tsx';
import { PhotoEditor, readPicture, type Picture } from './PhotoEditor.tsx';
import { useColors } from './theme.ts';

const HELP = 'https://github.com/Owais-AI-ML-Engineer/done-app/issues';

export function Avatar({ photo, size }: { photo: string | null; size: number }) {
  const colors = useColors();
  const round = { width: size, height: size, borderRadius: size / 2 };
  if (photo) return <Image source={{ uri: `data:image/jpeg;base64,${photo}` }} style={round} accessibilityLabel="Profile" />;
  return (
    <View style={[round, { backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' }]}>
      <Icon name="account" size={size * 0.6} />
    </View>
  );
}

/** [profile] is null while nobody is logged in. */
export function ProfileScreen({ profile, onChange, onBack, children }: {
  profile: Profile | null;
  onChange: (change: Partial<Profile>) => void;
  onBack: () => void;
  children: ReactNode;
}) {
  const colors = useColors();
  const [name, setName] = useState<string | null>(null); // While it is being edited
  const [picture, setPicture] = useState<Picture | null>(null); // A new photo

  async function choosePhoto() {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'] });
    if (result.canceled) return;
    try {
      setPicture(await readPicture(result.assets[0]));
    } catch {
      ToastAndroid.show("This picture can't be opened.", ToastAndroid.LONG);
    }
  }

  if (picture) {
    return (
      <PhotoEditor
        picture={picture}
        onCancel={() => setPicture(null)}
        onSave={(photo) => {
          setPicture(null);
          onChange({ photo });
        }}
      />
    );
  }
  return (
    <Page title="Profile" onBack={onBack}>
      {profile && (
        <>
          <View style={{ alignItems: 'center' }}>
            <Avatar photo={profile.photo} size={96} />
            <Row>
              <Button kind="text" label={profile.photo ? 'Change photo' : 'Add photo'} onPress={choosePhoto} />
              {profile.photo && <Button kind="text" label="Remove" onPress={() => onChange({ photo: null })} />}
            </Row>
          </View>
          <Secondary>Name</Secondary>
          <LinkCard icon="account" title={profile.name || 'Add your name'} onPress={() => setName(profile.name)} />
        </>
      )}
      {children}
      <Secondary>Help and support</Secondary>
      <LinkCard icon="help" title="Ask for help" text="Opens our public help page" onPress={askForHelp} />
      {name !== null && (
        <Dialog
          title="Your name"
          onClose={() => setName(null)}
          buttons={
            <>
              <Button kind="text" label="Cancel" onPress={() => setName(null)} />
              <Button
                kind="text"
                label="Save"
                onPress={() => {
                  onChange({ name: name.trim() });
                  setName(null);
                }}
              />
            </>
          }
        >
          <Field label="Name" background={colors.card} value={name} onChangeText={setName} />
        </Dialog>
      )}
    </Page>
  );
}

/** The public page where anybody can ask for help, so that no email address is needed. */
const askForHelp = () =>
  Linking.openURL(HELP).catch(() => ToastAndroid.show('Install a browser to ask for help.', ToastAndroid.LONG));
