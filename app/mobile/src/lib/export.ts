// Saves the personal data of the user as a JSON file, in a folder they choose.
import { Directory, File, Paths } from 'expo-file-system';

import { getServerUrl } from './api';

// Folder shown first by Android. The picker refuses "Download" itself since Android 11.
const DOCUMENTS = 'content://com.android.externalstorage.documents/document/primary%3ADocuments';

// False when the user closes the picker
export async function saveExport(token: string): Promise<boolean> {
  let folder: Directory;
  try {
    folder = await Directory.pickDirectoryAsync(DOCUMENTS);
  } catch (error) {
    // By its message: the error code comes from a class name that the release build may shorten
    if (error instanceof Error && error.message.includes('cancelled by the user')) {
      return false;
    }
    throw error;
  }
  // The date makes a new file each time. Written to the disk as it arrives: a long history can be heavy.
  const date = new Date().toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '-');
  const temporary = new File(Paths.cache, `area-export-${date}.json`);
  try {
    await File.downloadFileAsync(`${getServerUrl()}/api/auth/export`, temporary, {
      headers: { Authorization: `Bearer ${token}` },
    });
    await temporary.copy(folder);
  } finally {
    // No copy of the personal data stays in the app
    if (temporary.exists) {
      temporary.delete();
    }
  }
  return true;
}
