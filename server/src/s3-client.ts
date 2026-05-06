import { S3Client, S3ClientConfig } from '@aws-sdk/client-s3';
import config from '../config/config.json';

// Use explicit credentials only if config provides them (legacy / local dev).
// Otherwise rely on the default credential provider chain — instance role on
// EC2, env vars, or ~/.aws/credentials locally.
const creds = (config as {
  awsCredentials?: { accessKeyId: string; secretAccessKey: string };
}).awsCredentials;

const clientConfig: S3ClientConfig = { region: 'eu-west-1' };
if (creds?.accessKeyId && creds.secretAccessKey) {
  clientConfig.credentials = {
    accessKeyId: creds.accessKeyId,
    secretAccessKey: creds.secretAccessKey,
  };
}

export const s3 = new S3Client(clientConfig);
