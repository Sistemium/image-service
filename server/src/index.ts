import express, {
  ErrorRequestHandler,
  Request,
  Response,
  NextFunction,
} from 'express';
import multer from 'multer';
import debug from 'debug';

import auth from './validation/auth';
import multerConfig from '../config/multer-config';
import processRequest from './process-request';
import logErrors from './log-errors';
import getImageByUrl from './imageByUrl/get-image-by-url';
import downloader from './imageByUrl/downloader';
import config from '../config/config.json';

process.env.NODE_ENV = process.env.NODE_ENV || 'development';

const log = debug('stm:ims');
debug.log = console.info.bind(console);

function allowCrossDomain(_req: Request, res: Response, next: NextFunction): void {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'HEAD,GET,PUT,DELETE,POST,OPTIONS,PATCH');
  res.header('Access-Control-Allow-Headers', 'Authorization,Content-Type');
  next();
}

const nextOnErrors: ErrorRequestHandler = (err, _req, res, next) => {
  if (err) res.status(500).json({ error: 'Something went wrong' });
  else next();
};

const app = express();
app.use(allowCrossDomain);
app.use(express.json());

const processor = [multer(multerConfig).any(), processRequest, logErrors, nextOnErrors];

app.post('/api/image', auth(), processor);
app.get('/api/image/download', downloader);
app.get('/api/image', auth(), getImageByUrl, processor);

app.listen(config.applicationPort, () => {
  log('Server listening on port %d', config.applicationPort);
});
