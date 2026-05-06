import { createWriteStream } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { Request, Response, NextFunction } from 'express';
import { v4 as uuidv4 } from 'uuid';
import _ from 'lodash';
import debug from 'debug';

import checkFormat from './validation/check-format';
import putAllFilesToS3 from './put-all-files-to-s3';
import notAlreadyUploadedOrBadData from './validation/check-if-checksum-exist-on-s3';
import generateChecksum from './generate-checksum';
import getResponse from './get-response';
import cleanupFiles from './cleanup';
import config from '../config/config.json';
import type { ProcessedImage } from './types/express';

const log = debug('stm:ims:process-request');

export default async function processRequest(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const files = req.files as Express.Multer.File[] | undefined;
  const file = _.first(files);
  const folder = `${config.uploadFolderPath}/${uuidv4()}`;

  if (file) {
    log('Multipart file upload', file);
    const ext = file.mimetype.match(/[^/]+$/)?.[0] ?? 'bin';
    req.image = {
      path: file.path,
      name: `${file.filename}.${ext}`,
      folder,
      filename: file.originalname,
    };
    await mkdir(folder, { recursive: true });
    checkFormatAndStartProcessing(req, res, next);
    return;
  }

  if (req.imageFromSrc) {
    log('image from src');
    checkFormatAndStartProcessing(req, res, next);
    return;
  }

  log('Binary content request');
  const imageName = `${config.imageInfo.original.name}.${config.format}`;
  const imagePath = `${folder}/${imageName}`;
  await mkdir(folder, { recursive: true });
  req.image = { path: imagePath, name: imageName, folder };
  const writeStream = createWriteStream(imagePath);
  writeStream.on('finish', () => checkFormatAndStartProcessing(req, res, next));
  req.pipe(writeStream);
}

function getResponseAndCleanup(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const image = req.image as ProcessedImage;
  const dataForUrlFormation = {
    checksum: image.checksum as string,
    folder:
      (req.body as { folder?: string } | undefined)?.folder ||
      (req.query.folder as string) ||
      'undefined',
  };

  if (image.raw) {
    const { ext, mime } = image.raw;
    const { folder, checksum: name } = dataForUrlFormation;
    const url = `${config.s3.Domain}${config.s3.Bucket}/${folder}/${name}/file.${ext}`;
    res.json({ name, ext, url, folder, mime });
    return;
  }

  getResponse(dataForUrlFormation)
    .then((data) => res.json(data), next)
    .then(() => cleanupFiles(image.folder));
}

function processImage(req: Request, res: Response, next: NextFunction): void {
  const image = req.image as ProcessedImage;
  generateChecksum(image.path)
    .then((checksum) => {
      image.checksum = checksum;
      notAlreadyUploadedOrBadData(req)
        .then(() =>
          putAllFilesToS3(req, next)
            .then(() => getResponseAndCleanup(req, res, next))
            .catch(next),
        )
        .catch(() => getResponseAndCleanup(req, res, next));
    })
    .catch(next);
}

function checkFormatAndStartProcessing(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  checkFormat(req.image as ProcessedImage)
    .then(() => processImage(req, res, next))
    .catch(next);
}
