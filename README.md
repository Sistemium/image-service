# imageService

HTTP service that resizes uploaded images into configured variants (small / large / thumbnail / original) and uploads them to S3, with deduplication by md5 checksum and a passthrough path for non-image raw files (pdf / docx / xlsx / xls).

## Requirements

- Node ≥ 22 (see `.nvmrc`)
- A writable scratch directory at `config.uploadFolderPath` (default `../uploads` relative to the source)
- For HEIC support: system `heif-convert` (apt: `libheif-examples`) plus the libde265 HEVC plugin (apt: `libheif-plugin-libde265`, `libde265-0`). Sharp's prebuilt libheif decodes AVIF but not HEVC due to patent constraints, so iPhone-style HEIC is pre-converted to JPEG via the system tool before reaching sharp.

## Configuration

`server/config/config.json` is gitignored. On first build, the prebuild step copies `server/config/config.example.json` over so `tsc` can resolve the import. For a real run, replace it with your own values.

Notable fields:

- `imageInfo` — map of variants. `original` plus any number of resize keys with `width`/`height`/`suffix`. Adding a key here adds a resize target — no code change needed.
- `format` — output format for resized variants (e.g. `"png"`).
- `contentTypeFor` — MIME lookup keyed by sharp's detected format string. Includes `heif` for HEIC support via sharp 0.34+.
- `rawFile` — `mime → ext` map for non-image passthrough types (pdf / docx / xlsx / xls).
- `s3.Bucket`, `s3.Domain` — destination bucket and its public URL prefix.
- `applicationPort` — HTTP listen port (default 8088).
- `auth.url` (optional) — if present, every request is validated by forwarding the `Authorization` header to that URL. Omit (or rename to `auth-none`) to bypass.
- `awsCredentials` (optional) — only for local development. In production rely on the EC2 instance role / default credential provider chain. If the field is absent, the SDK reads credentials from env vars or `~/.aws/credentials`.

## Scripts

- `npm run serve` — run the dev server (`tsx watch`, `DEBUG=stm:*` enabled).
- `npm run build` — compile TS to `dist/` via `tsc`. Prebuild copies the example config if `server/config/config.json` is missing.
- `npm start` — run the compiled output (`node dist/src/index.js`).

## Endpoints

- `POST /api/image` — multipart upload (`files[]`) or raw binary body. Optional `?folder=<folder>` and `?trim=1`. Returns `{ folder, name, pictures: [{ name, width, height, src }] }` for images, `{ name, ext, url, folder, mime }` for raw passthrough.
- `GET /api/image?src=<url>&folder=<folder>` — same pipeline, but downloads the source from a remote URL first.
- `GET /api/image/download?url=<url>&name=<filename>` — pure passthrough proxy with optional `Content-Disposition`.

## Debug namespaces

All under `stm:ims:*` (e.g. `DEBUG=stm:ims:make-image`). The umbrella `stm:*` is enabled in the dev script.
