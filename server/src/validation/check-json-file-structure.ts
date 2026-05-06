import _ from 'lodash';
import { GetObjectCommand } from '@aws-sdk/client-s3';
import debug from 'debug';
import { s3 } from '../s3-client';
import config from '../../config/config.json';

const log = debug('stm:ims:check-json-file-structure');

export default async function checkJsonFileStructure(prefix: string): Promise<void> {
  const key = prefix + config.picturesInfoFileName;
  log('Key: %s', key);
  const obj = await s3.send(
    new GetObjectCommand({ Bucket: config.s3.Bucket, Key: key }),
  );
  if (!obj.Body) throw new Error(`Empty body for ${key}`);
  const body = await obj.Body.transformToString();
  const parsed = JSON.parse(body) as { name: string }[];
  _.each(config.imageInfo, (_n, k) => {
    const res = _.filter(parsed, { name: k });
    if (res.length !== 1) throw new Error(`Incorrect "${config.picturesInfoFileName}"`);
  });
}
