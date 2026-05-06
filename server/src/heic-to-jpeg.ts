import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { dirname, basename, extname, join } from 'node:path';
import debug from 'debug';

const exec = promisify(execFile);
const log = debug('stm:ims:heic-to-jpeg');

/**
 * Convert a HEIC/HEIF file to JPEG using the system `heif-convert` binary.
 *
 * The bundled libvips/libheif inside sharp's prebuilt does not include the
 * libde265 HEVC decoder (HEVC is patent-encumbered). The `heif-convert`
 * CLI from the `libheif-examples` apt package, paired with
 * `libheif-plugin-libde265`, decodes HEVC-encoded HEIC produced by iPhones.
 *
 * Returns the path to the produced JPEG. The caller is responsible for
 * cleanup of both files (the existing pipeline removes the upload folder
 * at end of request).
 */
export default async function heicToJpeg(inputPath: string): Promise<string> {
  const outputPath = join(
    dirname(inputPath),
    `${basename(inputPath, extname(inputPath))}.jpg`,
  );
  log('converting %s -> %s', inputPath, outputPath);
  await exec('heif-convert', ['-q', '95', inputPath, outputPath]);
  return outputPath;
}
