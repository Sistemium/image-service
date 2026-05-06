import { readFile, writeFile } from 'node:fs/promises';
import { dirname, basename, extname, join } from 'node:path';
import debug from 'debug';

// heic-convert ships no types and pulls libheif via WASM (libheif-js).
// Works on iPhone HDR HEIC where the apt'd libheif 1.12 on Ubuntu 22.04
// chokes ("Metadata not correctly assigned to image"). Slightly slower
// than native, but acceptable for typical photo sizes.
// eslint-disable-next-line @typescript-eslint/no-var-requires
const convert: (opts: {
  buffer: Buffer;
  format: 'JPEG' | 'PNG';
  quality?: number;
}) => Promise<ArrayBuffer> = require('heic-convert');

const log = debug('stm:ims:heic-to-jpeg');

export default async function heicToJpeg(inputPath: string): Promise<string> {
  const outputPath = join(
    dirname(inputPath),
    `${basename(inputPath, extname(inputPath))}.jpg`,
  );
  log('converting %s -> %s', inputPath, outputPath);
  const input = await readFile(inputPath);
  const output = await convert({ buffer: input, format: 'JPEG', quality: 0.95 });
  await writeFile(outputPath, Buffer.from(output));
  return outputPath;
}
