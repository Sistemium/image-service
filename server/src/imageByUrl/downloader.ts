import { Readable } from 'node:stream';
import { Request, Response, NextFunction } from 'express';
import contentDisposition from 'content-disposition';

export default async function downloader(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const { url, name } = req.query as { url?: string; name?: string };
  if (!url) {
    next('Url not specified');
    return;
  }
  if (name) {
    res.header('Content-Disposition', contentDisposition(name, { fallback: false }));
  }

  try {
    const upstream = await fetch(url);
    if (!upstream.ok || !upstream.body) {
      res.status(upstream.status).end();
      return;
    }
    Readable.fromWeb(upstream.body as never).pipe(res);
  } catch (err) {
    next(err as Error);
  }
}
