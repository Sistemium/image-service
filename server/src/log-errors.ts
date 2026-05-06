import { ErrorRequestHandler } from 'express';

const logErrors: ErrorRequestHandler = (err, _req, _res, next) => {
  const ts = Date.now();
  console.log(`${ts} error: %s`, err);
  console.log(`${ts} error: %s`, err?.stack);
  next(err);
};

export default logErrors;
