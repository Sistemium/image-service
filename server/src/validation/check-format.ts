import sharp from 'sharp';
import debug from 'debug';
import { checkIfRaw } from '../rawFile';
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
  const md = await sharp(image.path).metadata();
  const format = md.format ?? '';
  const contentType = contentTypeFor[format.toLowerCase()];
  if (!contentType) throw new Error('Unsupported format');
  log('supported:', contentType);
  image.contentType = contentType;
  return image;
}
