import { renameSync } from 'node:fs';
import _ from 'lodash';
import { Request, NextFunction } from 'express';
import debug from 'debug';

import makeImage from './make-image';
import putOriginalImageToS3, {
  PutOriginalOptions,
  PutOriginalResult,
} from './put-original-image-to-s3';
import putResizedImageToS3, { PutResizedResult } from './put-resized-image-to-s3';
import putJSONWithPicturesInfo from './put-json-to-s3-with-pictures-info';
import config from '../config/config.json';
import type { ProcessedImage } from './types/express';

const log = debug('stm:ims:put-all-files-to-s3');

const imageInfo = config.imageInfo as Record<string, { width?: number; height?: number }>;
const contentTypeFor = config.contentTypeFor as Record<string, string>;

export default async function putAllFilesToS3(
  req: Request,
  next: NextFunction,
): Promise<unknown> {
  const image = req.image as ProcessedImage;
  const folder =
    (req.body as { folder?: string } | undefined)?.folder ||
    (req.query.folder as string);
  const checksum = image.checksum as string;
  const nameParts = image.name.split('.');
  const imageNameWithoutExt = nameParts[0] ?? image.name;
  const extension = nameParts[nameParts.length - 1] ?? '';
  const imageName = image.name.replace(new RegExp(imageNameWithoutExt), checksum);
  const imagePath = `${image.folder}/${imageName}`;
  const dataForUrlFormation = { checksum, folder };

  renameSync(image.path, imagePath);
  image.name = imageName;
  image.path = imagePath;

  const baseOptions: PutOriginalOptions = {
    image,
    dataForUrlFormation,
    extension,
  };

  const promises: Promise<PutOriginalResult | PutResizedResult>[] = [];

  if (image.raw) {
    promises.push(
      putOriginalImageToS3({
        ...baseOptions,
        raw: image.raw,
        filename: image.filename,
      }),
    );
  } else {
    try {
      _.each(imageInfo, (variantInfo, key) => {
        if (key === 'original') {
          promises.push(putOriginalImageToS3({ ...baseOptions, key }));
          return;
        }
        image.contentType = contentTypeFor[config.format];
        promises.push(
          makeImage(req, {
            image,
            imageInfo: variantInfo,
            trim: !!req.query.trim,
            extension,
            key,
            dataForUrlFormation,
          }).then(putResizedImageToS3),
        );
      });
    } catch (err) {
      next(err as Error);
    }
  }

  const data = await Promise.all(promises);
  const result = await putJSONWithPicturesInfo(data, dataForUrlFormation);
  log('Data is put to s3');
  return result;
}
