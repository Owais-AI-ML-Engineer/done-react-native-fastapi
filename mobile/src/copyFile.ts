import { File } from 'expo-file-system';

import DonePhone from '../modules/done-phone';

/** Asks where to save [text] as a file. Null if the user cancels, false if it could not be saved. */
export async function saveFile(name: string, text: string): Promise<boolean | null> {
  try {
    return (await DonePhone.saveFile(name, text)) || null;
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
