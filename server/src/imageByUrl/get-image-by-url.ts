import { createWriteStream } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import { v4 as uuidv4 } from 'uuid';
import { Request, Response, NextFunction } from 'express';
import debug from 'debug';
import config from '../../config/config.json';

const log = debug('stm:ims:get-image-by-url');

export default async function getImageByUrl(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  const src = req.query.src as string | undefined;
  if (!src) {
    log(req.query);
    next(new Error('Picture link not passed!'));
    return;
  }

  req.imageFromSrc = true;
  const folder = `${config.uploadFolderPath}/${uuidv4()}`;
  const imageName = `${config.imageInfo.original.name}.${config.format}`;
  const imagePath = `${folder}/${imageName}`;

  try {
    await mkdir(folder, { recursive: true });
    const res = await fetch(src);
    if (!res.ok || !res.body) throw new Error(`fetch ${src} -> ${res.status}`);
    req.image = { path: imagePath, name: imageName, folder };
    await pipeline(Readable.fromWeb(res.body as never), createWriteStream(imagePath));
    next();
  } catch (err) {
    next(err as Error);
  }
}
