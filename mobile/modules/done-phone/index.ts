import { NativeModule, requireNativeModule, requireNativeView } from 'expo';
import type { ComponentType } from 'react';
import type { NativeSyntheticEvent, ViewProps } from 'react-native';

declare class DonePhone extends NativeModule<{
  onProgress: (event: { percent: number }) => void;
  onOpened: () => void;
}> {
  chooseGoogleAccount(clientId: string, nonceHash: string): Promise<{ email: string; idToken: string }>;
  installUpdate(url: string): Promise<void>;
  /** Asks where to save [text] as a file. False when the user cancels. */
  saveFile(name: string, text: string): Promise<boolean>;
  /** What was chosen in the menu of the app's icon, only once. */
  takeStart(): 'speak' | 'type' | null;
}

/** Tells how far, in dp, the list inside is pulled down when it is already at its top. */
export const PullView: ComponentType<ViewProps & {
  active: boolean;
  onPull: (event: NativeSyntheticEvent<{ y: number }>) => void;
  onLetGo: () => void;
}> = requireNativeView('DonePhone');

export default requireNativeModule<DonePhone>('DonePhone');
