import sharp from 'sharp';
import debug from 'debug';
import { checkIfRaw } from '../rawFile';
import heicToJpeg from '../heic-to-jpeg';
import config from '../../config/config.json';
import type { ProcessedImage } from '../types/express';

const log = debug('stm:ims:check-format');
const contentTypeFor = config.contentTypeFor as Record<string, string>;

export default async function checkFormat(image: ProcessedImage): Promise<ProcessedImage> {
  const raw = await checkIfRaw(image);
  if (raw) {
    image.raw = raw;
    return image;
  }

  let md = await sharp(image.path).metadata();
  let format = md.format ?? '';

  // Sharp's bundled libheif cannot decode HEVC-compressed HEIC (no libde265
  // shipped with the prebuilt binary). Convert to JPEG via system
  // `heif-convert` first, then proceed as if the upload was a JPEG.
  if (format === 'heif') {
    log('heic -> jpeg pre-conversion');
    const jpegPath = await heicToJpeg(image.path);
    image.path = jpegPath;
    image.name = image.name.replace(/\.[^.]+$/, '.jpg');
    md = await sharp(jpegPath).metadata();
    format = md.format ?? '';
  }

  const contentType = contentTypeFor[format.toLowerCase()];
  if (!contentType) throw new Error('Unsupported format');
  log('supported:', contentType);
  image.contentType = contentType;
  return image;
}
