import { PutObjectCommand } from '@aws-sdk/client-s3';
import { s3 } from './s3-client';
import config from '../config/config.json';

export default async function putJSONWithPicturesInfo<T>(
  metadata: T,
  urlData: { folder: string; checksum: string },
): Promise<T> {
  const key = `${urlData.folder}/${urlData.checksum}/${config.picturesInfoFileName}`;
  await s3.send(
    new PutObjectCommand({
      Bucket: config.s3.Bucket,
      Key: key,
      Body: JSON.stringify(metadata),
      ContentType: 'application/json',
    }),
  );
  return metadata;
}
