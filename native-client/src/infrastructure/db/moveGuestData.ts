import { GUEST_USER_ID } from '@/domain/auth';
import { databaseFileName } from './databaseName';
import { initDatabase, type InitializedDatabase } from './initDatabase';
import { moveLocalData } from './moveLocalData';

/**
 * Moves the guest database's contents into `userId`'s database. Both files are
 * opened (and migrated to the same schema) here and closed again; the caller
 * must have closed its own handle on the guest database first.
 */
export async function moveGuestData(
  userId: string,
  open: (fileName: string) => Promise<InitializedDatabase> = initDatabase,
): Promise<void> {
  const guest = await open(databaseFileName(GUEST_USER_ID));
  try {
    const account = await open(databaseFileName(userId));
    try {
      await moveLocalData(guest.db, account.db);
    } finally {
      await account.db.close();
    }
  } finally {
    await guest.db.close();
  }
}
