import { readFileSync } from 'node:fs';
import imageSize from 'image-size';

export default function getFileInfo(filePath: string): { width: number; height: number } {
  const r = imageSize(readFileSync(filePath));
  return { width: r.width ?? 0, height: r.height ?? 0 };
}
