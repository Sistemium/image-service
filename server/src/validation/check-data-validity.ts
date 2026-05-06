import _ from 'lodash';
import debug from 'debug';
import { _Object } from '@aws-sdk/client-s3';
import config from '../../config/config.json';

const { imageInfo, format } = config;
const log = debug('stm:ims:check-data-validity');

export default async function checkDataValidity(data: _Object[]): Promise<void> {
  let valid = true;
  _.each(imageInfo, (_v, key) => {
    const ext = key === 'original' ? '.*' : format;
    if (!_.find(data, (o) => !!(o.Key ?? '').match(`.*/${key}.${ext}$`))) {
      log('Not found file', key);
      valid = false;
      return false;
    }
    return undefined;
  });
  if (!valid) {
    log('S3 data invalid');
    throw new Error('S3 data invalid');
  }
  log('S3 data valid');
}
