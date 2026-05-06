import _ from 'lodash';
import {
  GetObjectCommand,
  ListObjectsV2Command,
  _Object,
} from '@aws-sdk/client-s3';
import debug from 'debug';
import { s3 } from './s3-client';
import config from '../config/config.json';

const log = debug('stm:ims:get-response');

interface PictureMeta {
  name: string;
  width: number;
  height: number;
  bucketKey: string;
}

interface ResponseShape {
  folder: string;
  name: string;
  pictures: { name: string; height: number; width: number; src: string }[];
}

const imageInfo = config.imageInfo as Record<string, unknown>;

function formResponse(data: _Object[], metadata: PictureMeta[]): ResponseShape {
  if (data.length === 0) throw new Error('formResponse length empty');
  const firstKey = data[0]?.Key ?? '';
  const splitKey = firstKey.split('/');
  const folder = splitKey[0] ?? '';
  const name = splitKey[1] ?? '';
  const out: ResponseShape = { folder, name, pictures: [] };

  _.each(imageInfo, (_n, variant) => {
    let exists = false;
    data.forEach((item) => {
      const itemKey = item.Key ?? '';
      const filename = (itemKey.split('/').slice(-1)[0] ?? '').split('.')[0];
      if (variant !== filename) return;
      exists = true;
      const meta = _.find(metadata, { name: variant });
      if (!meta) throw new Error(`No metadata for ${variant}`);
      out.pictures.push({
        name: variant,
        height: meta.height,
        width: meta.width,
        src: `${config.s3.Domain + config.s3.Bucket}/${itemKey}`,
      });
    });
    if (!exists) throw new Error(`No such key "${variant}" in config file...`);
  });

  return out;
}

export default async function getResponse(
  urlConfig: { folder: string; checksum: string },
): Promise<ResponseShape> {
  const prefix = `${urlConfig.folder}/${urlConfig.checksum}/`;
  const list = await s3.send(
    new ListObjectsV2Command({ Bucket: config.s3.Bucket, Prefix: prefix }),
  );
  const contents = list.Contents ?? [];

  const jsonItem = contents.find(
    (c) => (c.Key ?? '').split('/').slice(-1)[0] === config.picturesInfoFileName,
  );
  if (!jsonItem) throw new Error(`Cannot find "${config.picturesInfoFileName}"`);

  const obj = await s3.send(
    new GetObjectCommand({
      Bucket: config.s3.Bucket,
      Key: prefix + config.picturesInfoFileName,
    }),
  );
  if (!obj.Body) throw new Error('Empty body for picturesInfo');
  const body = await obj.Body.transformToString();
  const metadata = JSON.parse(body) as PictureMeta[];
  const response = formResponse(contents, metadata);
  log('done:', response.pictures[0]?.name, response.pictures[0]?.src);
  return response;
}
