import { createReadStream } from 'node:fs';
import { PutObjectCommand } from '@aws-sdk/client-s3';
import contentDisposition from 'content-disposition';
import { s3 } from './s3-client';
import getFileInfo from './get-file-info';
import config from '../config/config.json';
import type { ProcessedImage, RawFileInfo } from './types/express';

export interface PutOriginalOptions {
  image: ProcessedImage;
  dataForUrlFormation: { folder: string; checksum: string };
  extension: string;
  key?: string;
  raw?: RawFileInfo;
  filename?: string;
}

export interface PutOriginalResult {
  name: string;
  bucketKey: string;
  width?: number;
  height?: number;
}

export default async function putOriginalImageToS3(
  options: PutOriginalOptions,
): Promise<PutOriginalResult> {
  const { image, dataForUrlFormation: urlData, raw, filename } = options;
  const name = raw ? `file.${raw.ext}` : `${options.key}.${options.extension}`;
  const key = `${urlData.folder}/${urlData.checksum}/${name}`;
  const fileInfo = raw ? null : await getFileInfo(image.path);

  await s3.send(
    new PutObjectCommand({
      Bucket: config.s3.Bucket,
      Key: key,
      Body: createReadStream(image.path),
      ContentType: raw ? raw.mime : image.contentType,
      Metadata: raw
        ? {}
        : {
            width: String(fileInfo!.width),
            height: String(fileInfo!.height),
          },
      ...(raw && filename
        ? { ContentDisposition: contentDisposition(filename, { fallback: false }) }
        : {}),
    }),
  );

  if (raw) {
    return { name: config.imageInfo.original.name, bucketKey: key };
  }
  return {
    name: config.imageInfo.original.name,
    bucketKey: key,
    width: fileInfo!.width,
    height: fileInfo!.height,
  };
}
