import { useEffect, useState } from 'react';
import { ToastAndroid, View } from 'react-native';

import DonePhone from '../../modules/done-phone';
import { messageOf } from '../logic/api.ts';
import { downloadUrl, isNew, VERSION, type Release } from '../updates.ts';
import { Button, Card, Heading, Page, Row, Secondary, Txt } from './components.tsx';

/** Runs one update at a time, whichever screen is open. */
export function useUpdater() {
  // Percent downloaded; null while nothing is happening.
  const [progress, setProgress] = useState<number | null>(null);
  useEffect(() => {
    const subscription = DonePhone.addListener('onProgress', ({ percent }) => setProgress(percent));
    return () => subscription.remove();
  }, []);

  async function start(version: string) {
    setProgress(0);
    try {
      await DonePhone.installUpdate(downloadUrl(version));
    } catch (e) {
      ToastAndroid.show(messageOf(e), ToastAndroid.LONG);
    }
    setProgress(null);
  }

  return { progress, start };
}

export type Updater = ReturnType<typeof useUpdater>;

export function UpdateCard({ version, updater }: { version: string; updater: Updater }) {
  const { progress } = updater;
  let status = `Version ${version}`;
  if (progress === 100) status = 'Installing…';
  else if (progress !== null) status = `Downloading… ${progress}%`;
  return (
    <Card>
      <Row>
        <View style={{ flex: 1 }}>
          <Txt bold="500">Update available</Txt>
          <Secondary>{status}</Secondary>
        </View>
        <Button label="Update" onPress={() => updater.start(version)} disabled={progress !== null} />
      </Row>
    </Card>
  );
}

/** [release] is the newest one found so far; [onCheck] returns null when GitHub can't be reached. */
export function UpdateScreen({ release, updater, onCheck, onBack }: {
  release: Release | null;
  updater: Updater;
  onCheck: () => Promise<Release | null>;
  onBack: () => void;
}) {
  const [checking, setChecking] = useState(false);
  const [failed, setFailed] = useState(false);

  let status = 'You have the newest version';
  if (checking) status = 'Checking…';
  else if (failed) status = "Can't check right now. Check your internet connection.";
  else if (release === null) status = 'Not checked yet';
  else if (isNew(release)) status = 'A newer version is ready';

  async function check() {
    setChecking(true);
    setFailed((await onCheck()) === null);
    setChecking(false);
  }

  return (
    <Page title="App update" onBack={onBack}>
      <Card>
        <Secondary>Your version</Secondary>
        <Heading style={{ paddingTop: 8 }}>{VERSION}</Heading>
        <Secondary style={{ paddingTop: 8 }}>{status}</Secondary>
      </Card>
      {isNew(release) && <UpdateCard version={release.version} updater={updater} />}
      {release !== null && release.notes !== '' && (
        <>
          <Secondary>What's new in {release.version}</Secondary>
          <Card><Txt>{release.notes}</Txt></Card>
        </>
      )}
      <Button kind="outlined" label="Check for updates" onPress={check} disabled={checking || updater.progress !== null} />
    </Page>
  );
}
