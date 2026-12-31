import { NativeModule, requireNativeModule } from 'expo';

declare class DonePhone extends NativeModule<{
  onProgress: (event: { percent: number }) => void;
  onOpened: () => void;
}> {
  chooseGoogleAccount(clientId: string, nonceHash: string): Promise<{ email: string; idToken: string }>;
  installUpdate(url: string): Promise<void>;
  /** What was chosen in the menu of the app's icon, only once. */
  takeStart(): 'speak' | 'type' | null;
}

export default requireNativeModule<DonePhone>('DonePhone');
