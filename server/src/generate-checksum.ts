import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';

export default function generateChecksum(image: string): Promise<string> {
  const stream = createReadStream(image);
  const hash = createHash('md5');
  return new Promise((resolve, reject) => {
    stream.on('data', (data) => hash.update(data as Buffer));
    stream.on('end', () => resolve(hash.digest('hex')));
    stream.on('error', (err) => reject(err));
  });
}
