import sharp from 'sharp';
import type { ProcessedImage } from './types/express';

export interface MakeImageOptions {
  image: ProcessedImage;
  imageInfo: { width?: number; height?: number };
  trim?: boolean;
  key: string;
  dataForUrlFormation: { folder: string; checksum: string };
  extension: string;
}

export interface MakeImageResult extends MakeImageOptions {
  buffer: Buffer;
  metadata: sharp.Metadata;
}

export default async function makeImage(
  _req: unknown,
  options: MakeImageOptions,
): Promise<MakeImageResult> {
  const width = options.imageInfo.width || 100;
  const height = options.imageInfo.height || 100;
  const image = options.image;

  const pipe = sharp(image.path)
    .rotate()
    .resize({ width, height, fit: 'inside', withoutEnlargement: true });
  if (options.trim) pipe.trim();

  const buffer = await pipe.png().toBuffer();
  const metadata = await sharp(buffer).metadata();

  return { ...options, buffer, metadata };
}
