import { File } from 'expo-file-system';
import { ResultCode, startActivityAsync } from 'expo-intent-launcher';

/** Asks where to save [text] as a file. Null if the user cancels, false if it could not be saved. */
export async function saveFile(name: string, text: string): Promise<boolean | null> {
  try {
    const { resultCode, data } = await startActivityAsync('android.intent.action.CREATE_DOCUMENT', {
      category: 'android.intent.category.OPENABLE', type: 'application/json', extra: { 'android.intent.extra.TITLE': name },
    });
    if (resultCode !== ResultCode.Success || !data) return null;
    await new File(data).write(text);
    return true;
  } catch {
    return false;
  }
}

/** The text of a file that the user chooses. Null if the user cancels, empty if it can't be read. */
export async function openFile(): Promise<string | null> {
  try {
    const picked = await File.pickFileAsync(); // Some phones don't know the type of the file.
    return picked.canceled ? null : await picked.result.text();
  } catch {
    return '';
  }
}
