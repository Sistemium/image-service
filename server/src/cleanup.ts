import { rm } from 'node:fs/promises';
import debug from 'debug';

const log = debug('stm:ims:cleanup');

export default async function cleanupFiles(directory: string): Promise<void> {
  try {
    await rm(directory, { recursive: true, force: true });
    log('Deleted directory: %s', directory);
  } catch (err) {
    log('Delete directory error: %s', (err as Error).message);
  }
}
