# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

- `npm run serve` — run the dev server with nodemon + esm (ES module imports work in `.js`). `DEBUG=stm:*` is set via `nodemon.json`, so `debug('stm:ims:...')` calls print.
- `npm run build` — copies `server/src` and `package.json` into `dist/` (no transpile; ESM is loaded at runtime via `esm`). There is no test suite or linter configured.

There is no single-test runner because there are no tests.

## Required runtime configuration

`server/config/` is **gitignored** and must exist locally with two files before the server can start:

- `server/config/config.json` — see `README.md` for the full shape. Key sections the code reads:
  - `imageInfo` — map of variants (e.g. `smallImage`, `mediumImage`, `thumbnail`, `original`). Each non-`original` entry needs `width`/`height`/`suffix`; `original` needs `name` and `extension`. Variants are iterated by `_.each(imageInfo, ...)` in `put-all-files-to-s3.js` and `get-response.js`, so adding a key here automatically adds a resize target.
  - `format` — output format for resized variants (e.g. `"png"`).
  - `contentTypeFor` — mime lookup keyed by sharp's detected format string.
  - `rawFile` — map of `mime → ext` used by `rawFile.js` to decide that an upload is a non-image "raw" file (passed through to S3 unmodified).
  - `s3.Bucket`, `s3.Domain`, `awsCredentials.{accessKeyId,secretAccessKey}`, `applicationPort`, `uploadFolderPath`, `picturesInfoFileName`, `auth.url` (optional — auth is bypassed if absent).
- `server/config/multer-config.js` — multer storage config imported by `server/src/index.js`.

The `uploads/` directory (path from `config.uploadFolderPath`, typically `../uploads` relative to `server/src/`) is also gitignored and used as scratch space during processing.

## Architecture

Express service that accepts an image (multipart, raw binary body, or remote URL), generates resized variants with sharp, and uploads everything to S3. Source is ESM in `.js` files, loaded via `esm` (`node -r esm`) — there is no build step at runtime.

### Request pipeline (`server/src/index.js`)

Three routes share one processing pipeline:

- `POST /api/image` — multipart upload or raw body
- `GET /api/image?src=<url>` — `getImageByUrl` middleware downloads the remote URL into `uploads/<uuid>/` first, then runs the same pipeline
- `GET /api/image/download?url=&name=` — pure passthrough proxy with optional `Content-Disposition` (does NOT go through the processor)

The shared `processor` chain is `[multer().any(), processRequest, logErrors, nextOnErrors]`. `auth()` (from `validation/auth.js`) wraps protected routes and either no-ops (when `config.auth.url` is unset) or forwards the `Authorization` header to a remote validator.

### Processing flow (`process-request.js` → `put-all-files-to-s3.js`)

1. **Land the file on disk** in `uploads/<uuid>/`. Three branches: multer-handled multipart, `req.imageFromSrc` (already downloaded), or raw-body stream piped to a write stream.
2. **Format check** (`validation/check-format.js`):
   - First call `checkIfRaw` (`rawFile.js`), which uses `file-type` and falls back to `mmmagic` for ambiguous types like `application/x-cfb`. If the detected mime appears in `config.rawFile`, the upload is marked `image.raw = { ext, mime }` and bypasses sharp entirely.
   - Otherwise sharp reads metadata and the format must be in `config.contentTypeFor`.
3. **Checksum** the file (md5 via `generate-checksum.js`); the checksum becomes both the S3 folder name and the renamed local file.
4. **Dedup check** (`validation/check-if-checksum-exist-on-s3.js`): list S3 objects under `<folder>/<checksum>/`. If the variants and `picturesInfo.json` are all present and valid (`check-json-file-structure.js` + `check-data-validity.js`), skip upload and just return the existing response. Raw files skip the JSON check.
5. **Generate + upload variants** (`put-all-files-to-s3.js`):
   - Raw path: a single `putOriginalImageToS3` with `ContentDisposition` set from the original filename.
   - Image path: iterate `config.imageInfo`. For `original`, upload as-is. For every other key, run `make-image.js` (sharp: rotate → resize `fit: inside, withoutEnlargement: true` → optional `trim` if `?trim=1` → png buffer) then `putResizedImageToS3`.
   - After all variants upload, `put-json-to-s3-with-pictures-info.js` writes `picturesInfo.json` (filename from config) listing each variant's bucketKey and dimensions.
6. **Respond** (`get-response.js` for normal images; inline JSON for raw): re-list the S3 prefix, fetch `picturesInfo.json`, build `{ folder, name, pictures: [{ name, width, height, src }] }`. Then `cleanup.js` removes the local upload directory.

### Conventions to know

- S3 layout is always `<folder>/<checksum>/<variant>.<ext>` plus `picturesInfo.json`. `<folder>` comes from `req.body.folder || req.query.folder` and defaults to the literal string `'undefined'` in the response path.
- `sharp` is pinned to `^0.26.2` and uses libvips; the `sharp` resize uses `withoutEnlargement: true`, so configured `width`/`height` are upper bounds.
- Adding a new image variant = add a key to `config.imageInfo`. The pipeline picks it up automatically; no code changes needed unless the variant needs different resize options (currently all non-`original` variants share `make-image.js`'s logic).
- Adding a new raw passthrough type = add a `mime → ext` entry to `config.rawFile`. `file-type` and `mmmagic` between them must detect the mime.
- `debug` namespaces are all `stm:ims:*`. Enable selectively with `DEBUG=stm:ims:make-image`, etc.
