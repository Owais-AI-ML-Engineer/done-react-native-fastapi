import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { useState, type ReactNode } from 'react';
import { Image, Linking, ToastAndroid, View } from 'react-native';

import type { Profile } from '../storage.ts';
import { Button, Card, CardTitle, Dialog, Field, Page, Row, Secondary } from './components.tsx';
import { Icon, type IconName } from './icons.tsx';
import { useColors } from './theme.ts';

const SUPPORT_EMAIL = process.env.EXPO_PUBLIC_SUPPORT_EMAIL;
const PHOTO_SIZE = 384;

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

/** The middle of the picture as a small square. */
async function readPhoto({ uri, width, height }: ImagePicker.ImagePickerAsset): Promise<string> {
  const side = Math.min(width, height);
  const image = await ImageManipulator.manipulate(uri)
    .crop({ originX: (width - side) / 2, originY: (height - side) / 2, width: side, height: side })
    .resize({ width: PHOTO_SIZE, height: PHOTO_SIZE })
    .renderAsync();
  const { base64 } = await image.saveAsync({ base64: true, compress: 0.9, format: SaveFormat.JPEG });
  return base64!;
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

  async function choosePhoto() {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'] });
    if (result.canceled) return;
    try {
      onChange({ photo: await readPhoto(result.assets[0]) });
    } catch {
      ToastAndroid.show("This picture can't be opened.", ToastAndroid.LONG);
    }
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
      {SUPPORT_EMAIL && (
        <>
          <Secondary>Help and support</Secondary>
          <LinkCard icon="help" title="Contact us" onPress={contactSupport} />
        </>
      )}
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
          <Field label="Name" surface={colors.raised} value={name} onChangeText={setName} />
        </Dialog>
      )}
    </Page>
  );
}

const LinkCard = ({ icon, title, onPress }: { icon: IconName; title: string; onPress: () => void }) => (
  <Card onPress={onPress}>
    <Row>
      <CardTitle icon={icon} title={title} style={{ flex: 1 }} />
      <Icon name="chevron" />
    </Row>
  </Card>
);

function contactSupport() {
  Linking.openURL(`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent('Help with the Done app')}`).catch(() =>
    ToastAndroid.show('Install an email app to contact us.', ToastAndroid.LONG),
  );
}
