import sharp from 'sharp';

export default async function getFileInfo(
  filePath: string,
): Promise<{ width: number; height: number }> {
  const md = await sharp(filePath).metadata();
  return { width: md.width ?? 0, height: md.height ?? 0 };
}
