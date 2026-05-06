import { Request, Response, NextFunction, RequestHandler } from 'express';
import debug from 'debug';
import config from '../../config/config.json';

const log = debug('stm:ims:auth');

export default function auth(): RequestHandler {
  const url = (config as { auth?: { url?: string } }).auth?.url;
  if (!url) return (_req, _res, next) => next();

  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const upstream = await fetch(url, {
        headers: { Authorization: req.headers.authorization ?? '' },
      });
      const body = await upstream.text();
      if (upstream.status === 200) {
        const { account } = JSON.parse(body);
        log('auth:success:', account.org, account.name);
        next();
        return;
      }
      log('error:', upstream.status, body);
      res.status(upstream.status).send(body);
    } catch (err) {
      log('auth:error:', err);
      next(err as Error);
    }
  };
}
