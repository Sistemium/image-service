import { Request } from 'express';
import { ListObjectsV2Command } from '@aws-sdk/client-s3';
import debug from 'debug';
import { s3 } from '../s3-client';
import checkDataValidity from './check-data-validity';
import checkJsonFileStructure from './check-json-file-structure';
import config from '../../config/config.json';
import type { ProcessedImage } from '../types/express';

const log = debug('stm:ims:check-if-checksum-exist-on-s3');

export default async function notAlreadyUploadedOrBadData(req: Request): Promise<void> {
  const image = req.image as ProcessedImage;
  const folder =
    (req.body as { folder?: string } | undefined)?.folder ||
    (req.query.folder as string);
  const checksum = image.checksum as string;
  const prefix = `${folder}/${checksum}/`;

  const listed = await s3.send(
    new ListObjectsV2Command({ Bucket: config.s3.Bucket, Prefix: prefix }),
  );
  const contents = listed.Contents ?? [];

  if (contents.length === 0) {
    log('No images with checksum %s', checksum);
    return;
  }

  log('Image with checksum %s already uploaded', checksum);
  if (image.raw) return;

  try {
    await checkJsonFileStructure(prefix);
    await checkDataValidity(contents);
  } catch (err) {
    log('error: %s', (err as Error).message);
    return;
  }
  throw new Error('already uploaded');
}
