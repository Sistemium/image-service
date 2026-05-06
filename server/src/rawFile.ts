import FileType from 'file-type';
import config from '../config/config.json';

const rawFile = config.rawFile as Record<string, string>;

export async function checkIfRaw(
  { path }: { path: string },
): Promise<{ ext: string; mime: string } | null> {
  const detect = await FileType.fromFile(path);
  const mime = detect?.mime;
  if (!mime) return null;
  const ext = rawFile[mime];
  return ext ? { ext, mime } : null;
}
