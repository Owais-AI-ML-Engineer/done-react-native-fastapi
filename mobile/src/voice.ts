import { AudioModule, useAudioRecorder, type RecordingOptions } from 'expo-audio';
import { File } from 'expo-file-system';
import { ResultCode, startActivityAsync } from 'expo-intent-launcher';

// Clear enough for speech, and small so that it uploads quickly.
const SPEECH: RecordingOptions = {
  extension: '.aac',
  sampleRate: 16_000,
  numberOfChannels: 1,
  isMeteringEnabled: true,
  bitRate: 32_000,
  android: { outputFormat: 'aac_adts', audioEncoder: 'aac', audioSource: 'voice_recognition' },
  ios: { audioQuality: 32, linearPCMBitDepth: 16, linearPCMIsBigEndian: false, linearPCMIsFloat: false },
  web: {},
};

export function useRecorder() {
  const recorder = useAudioRecorder(SPEECH);
  return {
    /** False if the user doesn't allow the microphone. */
    allowed: async () => (await AudioModule.requestRecordingPermissionsAsync()).granted,

    async start() {
      await recorder.prepareToRecordAsync();
      recorder.record();
    },

    /** How loud it is right now, from 0 to 1. */
    level: () => 10 ** ((recorder.getStatus().metering ?? -160) / 20),

    /** Returns the recording as base64, or null if nothing was captured. The file is not kept. */
    async stop(): Promise<string | null> {
      try {
        await recorder.stop();
      } catch {
        return null; // Stopped before any sound was captured.
      }
      if (!recorder.uri) return null;
      const file = new File(recorder.uri);
      if (!file.exists) return null;
      const audio = await file.base64();
      file.delete();
      return audio || null;
    },
  };
}

/** Android's own voice typing. Null if nothing was said; throws if the phone has none. */
export async function listenWithPhone(prompt: string): Promise<string | null> {
  const result = await startActivityAsync('android.speech.action.RECOGNIZE_SPEECH', {
    extra: {
      'android.speech.extra.LANGUAGE_MODEL': 'free_form',
      'android.speech.extra.PROMPT': prompt,
    },
  });
  if (result.resultCode !== ResultCode.Success) return null;
  const texts = (result.extra as Record<string, string[]> | undefined)?.['android.speech.extra.RESULTS'];
  return texts?.[0] ?? null;
}
