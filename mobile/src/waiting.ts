import { Directory, File, Paths } from 'expo-file-system';

/** Recordings made without internet, private to the app and apart for every account. The name is the time. */
const folderOf = (email: string | null) =>
  new Directory(Paths.document, 'waiting', email === null ? 'nobody' : `account-${encodeURIComponent(email)}`);

const saidAt = (file: File) => Number.parseInt(file.name, 10) || 0;

export type Recording = { saidAt: number; file: File };

export const waitingStore = {
  /** Oldest first. */
  load(email: string | null): Recording[] {
    const folder = folderOf(email);
    if (!folder.exists) return [];
    return folder.list().filter((item): item is File => item instanceof File)
      .map((file) => ({ saidAt: saidAt(file), file })).sort((a, b) => a.saidAt - b.saidAt);
  },

  /** False if it could not be saved. */
  async add(email: string | null, audio: string, time: number): Promise<boolean> {
    try {
      const folder = folderOf(email);
      folder.create({ intermediates: true, idempotent: true });
      await new File(folder, `${time}.aac`).write(audio, { encoding: 'base64' });
      return true;
    } catch {
      return false;
    }
  },

  /** What was said before logging in belongs to the account, like the tasks. */
  giveTo(email: string) {
    const folder = folderOf(email);
    for (const { file } of waitingStore.load(null)) {
      folder.create({ intermediates: true, idempotent: true });
      file.moveSync(new File(folder, file.name));
    }
  },

  delete(email: string) {
    const folder = folderOf(email);
    if (folder.exists) folder.delete();
  },
};

export const recordingsOf = (count: number) => (count === 1 ? '1 recording' : `${count} recordings`);
