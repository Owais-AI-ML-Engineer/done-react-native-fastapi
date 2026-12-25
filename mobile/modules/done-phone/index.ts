import { NativeModule, requireNativeModule } from 'expo';

type OldApp = Record<'account' | 'tasks' | 'settings' | 'profile' | 'updates', Record<string, any>>;

declare class DonePhone extends NativeModule<{ onProgress: (event: { percent: number }) => void }> {
  chooseGoogleAccount(clientId: string, nonceHash: string): Promise<{ email: string; idToken: string }>;
  installUpdate(url: string): Promise<void>;
  readOldApp(): OldApp | null;
  clearOldApp(): void;
}

export default requireNativeModule<DonePhone>('DonePhone');
