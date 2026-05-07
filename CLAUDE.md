# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

- `npm run serve` — dev server via `tsx watch server/src/index.ts`. `DEBUG=stm:*` is set inline in the script, so `debug('stm:ims:...')` calls print.
- `npm run build` — compiles `server/**/*.ts` to `dist/` via `tsc`. The `prebuild` step copies `server/config/config.example.json` to `config.json` if missing, so a fresh checkout builds without provisioning a config out of band.
- `npm start` — runs the compiled output (`node dist/src/index.js`).

There is no test suite or linter configured.

## Required runtime configuration

`server/config/config.json` is gitignored. Replace the auto-copied example with real values before running. Key sections the code reads:

- `imageInfo` — map of variants. Each non-`original` entry needs `width`/`height`/`suffix`; `original` needs `name` and `extension`. Variants are iterated by `_.each(imageInfo, ...)` in `put-all-files-to-s3.ts` and `get-response.ts`, so adding a key here automatically adds a resize target.
- `format` — output format for resized variants (e.g. `"png"`).
- `contentTypeFor` — mime lookup keyed by sharp's detected format string. Includes `heif` so HEIC passes format validation; the decode itself is handled separately (see Architecture).
- `rawFile` — `mime → ext` map for non-image passthrough types (pdf / docx / xlsx / xls). Uploads matching this map skip sharp entirely and stream as-is to S3.
- `s3.Bucket`, `s3.Domain`, `applicationPort`, `uploadFolderPath`, `picturesInfoFileName`.
- `auth.url` (optional) — when present, every request is validated by forwarding the `Authorization` header to that URL. Renaming the key to `auth-none` (as in prod) bypasses auth.
- `awsCredentials` (optional) — only for local dev. In production rely on the EC2 instance role / default credential provider chain. If absent, `s3-client.ts` falls back to env vars or `~/.aws/credentials`.

The `uploads/` directory (path from `config.uploadFolderPath`, typically `../uploads` relative to the source) is also gitignored and used as scratch space during processing.

## Architecture

Express service in TypeScript (CommonJS output via `tsc`). Accepts an image (multipart, raw binary body, or remote URL), generates resized variants with sharp, and uploads everything to S3 via `@aws-sdk/client-s3` v3.

### Request pipeline (`server/src/index.ts`)

Three routes share one processing pipeline:

- `POST /api/image` — multipart upload (`files[]`) or raw binary body
- `GET /api/image?src=<url>` — `getImageByUrl` middleware downloads the remote URL into `uploads/<uuid>/` first, then runs the same pipeline
- `GET /api/image/download?url=&name=` — pure passthrough proxy with optional `Content-Disposition` (does NOT go through the processor)

The shared `processor` chain is `[multer().any(), processRequest, logErrors, nextOnErrors]`. `auth()` (from `validation/auth.ts`) wraps protected routes and either no-ops (when `config.auth?.url` is unset) or forwards the `Authorization` header to a remote validator using native `fetch`.

### Processing flow (`process-request.ts` → `put-all-files-to-s3.ts`)

1. **Land the file on disk** in `uploads/<uuid>/`. Three branches: multer-handled multipart, `req.imageFromSrc` (already downloaded by `imageByUrl/get-image-by-url.ts`), or raw-body stream piped to a write stream.
2. **Format check** (`validation/check-format.ts`):
   - First call `checkIfRaw` (`rawFile.ts`), which uses `file-type` to detect mime. If the detected mime appears in `config.rawFile`, the upload is marked `image.raw = { ext, mime }` and bypasses sharp entirely.
   - Otherwise sharp reads metadata. If the detected format is `heif` (HEIC container), `heic-to-jpeg.ts` converts the file to JPEG via the npm `heic-convert` package — sharp's prebuilt libheif lacks libde265 (HEVC patent), so HEIC pixels are decoded in WASM rather than via sharp/system libheif. The JPEG replaces `image.path` and the rest of the pipeline runs unchanged.
   - Finally, the format must be in `config.contentTypeFor` to proceed.
3. **Checksum** the file (md5 via `generate-checksum.ts`); the checksum becomes both the S3 folder name and the renamed local file. For HEIC, the checksum is of the converted JPEG.
4. **Dedup check** (`validation/check-if-checksum-exist-on-s3.ts`): list S3 objects under `<folder>/<checksum>/`. If the variants and `picturesInfo.json` are all present and valid (`check-json-file-structure.ts` + `check-data-validity.ts`), skip upload and just return the existing response. Raw files skip the JSON check.
5. **Generate + upload variants** (`put-all-files-to-s3.ts`):
   - Raw path: a single `putOriginalImageToS3` with `ContentDisposition` set from the original filename.
   - Image path: iterate `config.imageInfo`. For `original`, upload as-is (dimensions read with sharp's `metadata`). For every other key, run `make-image.ts` (sharp: rotate → resize `fit: inside, withoutEnlargement: true` → optional `trim` if `?trim=1` → png buffer) then `putResizedImageToS3`.
   - After all variants upload, `put-json-to-s3-with-pictures-info.ts` writes `picturesInfo.json` (filename from config) listing each variant's bucketKey and dimensions.
6. **Respond** (`get-response.ts` for normal images; inline JSON for raw): re-list the S3 prefix, fetch `picturesInfo.json`, build `{ folder, name, pictures: [{ name, width, height, src }] }`. Then `cleanup.ts` removes the local upload directory.

### Conventions to know

- S3 layout is always `<folder>/<checksum>/<variant>.<ext>` plus `picturesInfo.json`. `<folder>` comes from `req.body.folder || req.query.folder` and defaults to the literal string `'undefined'` in the response path.
- `sharp` is `^0.34.5` (libvips 8.16, libheif 1.18 — but only AVIF decode in prebuilt; HEIC pixel decode goes through `heic-convert`).
- Adding a new image variant = add a key to `config.imageInfo`. The pipeline picks it up automatically; no code changes needed unless the variant needs different resize options (currently all non-`original` variants share `make-image.ts`'s logic).
- Adding a new raw passthrough type = add a `mime → ext` entry to `config.rawFile`. `file-type@16` must be able to detect that mime — there is no `mmmagic` fallback (it was dropped because it doesn't build on Node 22+).
- `s3-client.ts` is a single shared `S3Client` instance. Default region is `eu-west-1`; credentials are taken from `config.awsCredentials` if present, otherwise from the default provider chain (instance role / env vars / `~/.aws/credentials`).
- Express `Request` is augmented in `server/src/types/express.d.ts` with `req.image` and `req.imageFromSrc` so handlers can carry pipeline state without `as any` casts.
- `debug` namespaces are all `stm:ims:*`. Enable selectively with `DEBUG=stm:ims:make-image`, etc.
