import { PutObjectCommand } from '@aws-sdk/client-s3';
import { s3 } from './s3-client';
import config from '../config/config.json';
import type { MakeImageResult } from './make-image';

export interface PutResizedResult {
  name: string;
  width: number;
  height: number;
  bucketKey: string;
}

export default async function putResizedImageToS3(
  options: MakeImageResult,
): Promise<PutResizedResult> {
  const { image, key: name, dataForUrlFormation, metadata, buffer } = options;
  const key = `${dataForUrlFormation.folder}/${dataForUrlFormation.checksum}/${options.key}.${config.format}`;

  await s3.send(
    new PutObjectCommand({
      Bucket: config.s3.Bucket,
      Key: key,
      Body: buffer,
      ContentType: image.contentType,
      Metadata: {
        width: String(metadata.width ?? 0),
        height: String(metadata.height ?? 0),
      },
    }),
  );

  return {
    name,
    width: metadata.width ?? 0,
    height: metadata.height ?? 0,
    bucketKey: key,
  };
}
