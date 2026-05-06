import 'express';

export interface RawFileInfo {
  ext: string;
  mime: string;
}

export interface ProcessedImage {
  path: string;
  name: string;
  folder: string;
  filename?: string;
  contentType?: string;
  checksum?: string;
  raw?: RawFileInfo;
}

declare module 'express-serve-static-core' {
  interface Request {
    image?: ProcessedImage;
    imageFromSrc?: boolean;
  }
}
