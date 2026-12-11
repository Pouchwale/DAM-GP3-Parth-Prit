# API contract used by the web dashboard and the Android app

The frontends call the FastAPI server under `/api/v1`. **The exact request and response shapes are the zod schemas in [`src/schemas.ts`](src/schemas.ts)**: every response is parsed with them, and a response that does not match fails with `bad_response` on screen. This file lists the endpoints, the rules around them, and what the frontend needs beyond the table in `docs/SPEC.md` "REST API".

Backend side: mirror `schemas.ts` as Pydantic models. If a shape has to change, change `schemas.ts` in the same pull request so both sides stay in step.

## Conventions (SPEC "REST API", plus details the clients rely on)

- **Auth:** `Authorization: Bearer <token>` on every call except `POST /auth/login` and `GET /health`. A `401` on any call signs the client out.
- **Errors:** `{"error": {"code": "...", "message": "..."}}`. The `message` is shown to the person as written, so write it for an accounts clerk ("Wrong username or password", not "AuthError"). If the body is missing, the client falls back to a generic message for 401, 403, 404, 413, 423 and 5xx.
- **Money:** JSON **strings** with two decimals (`"124600.00"`), never floats. The client also accepts numbers, but strings are the contract.
- **Dates:** `DATE` as `"YYYY-MM-DD"`; timestamps as ISO 8601 with offset. The clients display them as dd/mm/yyyy.
- **Paging:** `page` (from 1) and `page_size` (at most 100; the clients send 25). Lists return `{"items": [...], "total": N, "page": N, "page_size": N}` (`paged()` in schemas.ts).
- **Image URLs** in responses (`image_url`, `thumb_url`, `crop_url`) are **paths** such as `/api/v1/documents/12/image`, not full URLs. Those endpoints need the bearer token too: the web fetches them as blobs and the app sends the header on `<Image>`.
- **Search snippets:** `snippet` is HTML-escaped text with only the hit wrapped in `<mark>…</mark>`. The client renders text nodes only, never raw HTML.

## Endpoints in the SPEC table

| Call | Response schema | Notes for the frontend |
| --- | --- | --- |
| `POST /auth/login` `{username, password, device}` | `loginResponse` `{token, expires_at, user}` | `device` is a readable name ("Chrome on Windows", "Android app · Pixel 7") shown in the sessions list. Lockout: `423` with a message saying when to try again. |
| `POST /auth/logout` | any 2xx | |
| `POST /documents` (multipart) | `uploadResponse` | Form fields: `files` (one or more), `doc_type`, optional `company_id`, `department`, optional `combine_pages`. Without `combine_pages` each file becomes its own document. With `combine_pages=true` (the app's multi-page scan) all files are the pages of **one** document, in the order sent. The web sends one file per request so each row shows its own result. |
| `GET /documents/{id}` | `documentDetail` | `fields` holds final values by field name; `field_reads` holds per-field flag, reason, suggestion and crop; `job_id` is the latest OCR job. |
| `GET /documents/{id}/image?page=N` | image bytes | `page` (from 1) for multi-page PDFs; `pages` in `documentDetail` says how many. |
| `GET /documents/{id}/crops/{field}` | PNG | |
| `PATCH /documents/{id}/fields` `{changes, complete}` | `documentDetail` | `changes[].action` is `confirm` (value checked, unchanged) or `correct` (writes `corrections`). With `complete: true`, refuse with `409` while any red field is still open. |
| `POST /documents/{id}/reprocess` | `{job_id}` | |
| `DELETE /documents/{id}` | any 2xx | Soft delete, superadmin only. |
| `GET /search` | `searchResponse` (paged `documentSummary`) | Parameters in `searchParams`: `q, type, company_id, department, from, to, vendor, buyer, hsn, min_total, max_total, status, uploaded_by, sort (relevance, date, amount, uploaded), page, page_size`. **Home "Recent uploads" uses `sort=uploaded&page_size=8`.** |
| `GET /search/export.csv` | CSV | Same parameters, without paging. |
| `GET /review` | `reviewResponse` `{items, total}` | Oldest first; `total` is the full count (shown in the nav as "Review · N"). |
| `GET /jobs/{id}` | `job` | Polled every 2 s during upload. `document_status` and `step` ("Reading 2 of 3") drive the row label. |
| `GET /parties?q=&kind=` | `partiesResponse` | |
| `GET /health` | `health` | No auth. The app uses it to test the server address on its Settings screen. |
| `GET, POST /admin/users`, `PATCH /admin/users/{id}` | `adminUsersResponse` (list), `adminUser`, input `newUserInput` / `updateUserInput` | |
| `GET, POST /admin/storage`, `PATCH /admin/storage/{id}` | `storageResponse`, input `storageInput` | Free space is per location. `storageResponse` also carries the current migration and the last health check. |
| `POST /admin/storage/migrate` | `migration` | Body `migrateRequest`: `action` start, pause, resume or remove_source. |
| `POST /admin/storage/healthcheck` | `healthReport` | |
| `GET, PATCH /admin/models` | `modelsResponse`, input `modelSettings` | |
| `GET /admin/queue?status=` | `queueResponse` | |
| `GET /admin/accuracy?vendor=&from=&to=` | `accuracyResponse` | |
| `GET /admin/audit?user=&action=&from=&to=&document_id=&page=` | `auditResponse` | |

## Endpoints the frontend needs that the SPEC table does not list

These follow from SPEC screens and features but have no row in the table. All need the same auth, role check and `audit_log` rules as the rest.

| Call | Role | Response | Why |
| --- | --- | --- | --- |
| `GET /auth/me` | any | `user` | Refresh name and role on load; a revoked session gets `401` here. |
| `GET /meta` | any | `meta` | Companies and departments for the upload and search pickers, server version, `server_public_url` (footer and APK QR code), organisation name. |
| `GET /stats` | any | `stats` | Home stat cards: totals, needs review, processing, queued, free space on the writable location, last backup. |
| `GET /documents/{id}/original` | all with download | file bytes | "Download original": the uploaded file as received, with `Content-Disposition` carrying `original_filename`. |
| `POST /documents/{id}/links` `{to_document_id}` | accounts, superadmin | `documentDetail` | "Link manually" (SPEC "Document view"). Stored with `method: manual`. |
| `GET /admin/users/{id}/sessions` | superadmin | `sessionsResponse` | "Manage users and sessions". |
| `POST /admin/users/{id}/sessions/revoke` `{session_id?}` | superadmin | any 2xx | No `session_id` revokes every session of that user. |
| `POST /admin/storage/{id}/test` | superadmin | `storageTestResult` | "Test write access" on a new location. |
| `POST /admin/models/test` (multipart `file`, `doc_type`) | superadmin | `modelTestResponse` | "Test endpoint" in the SPEC row, made concrete. |
| `POST /admin/queue/{id}/retry`, `/cancel`, `/prioritise` | superadmin | `job` | Queue screen actions. |
| `GET, POST /admin/templates`, `PATCH /admin/templates/{id}` | superadmin | `templatesResponse`, `template` | Templates screen (SPEC superadmin table). |
| `POST /admin/parties`, `PATCH /admin/parties/{id}`, `POST /admin/parties/merge` `{from_id, into_id}` | superadmin | `party` | Parties screen: add, edit aliases, merge duplicates. |
| `GET /admin/accuracy/export.csv`, `GET /admin/audit/export.csv` | superadmin | CSV | Export buttons; same filters as the JSON calls. |
| `GET /admin/backups`, `POST /admin/backups/run` | superadmin | `backupsResponse` | Backups screen: last run, history, schedule, restore steps. |
| `GET /admin/downloads` | superadmin | `downloadsResponse` | Latest APK (version, size, `url` to fetch it with the token) for the Downloads screen. |

## Optional fields the review screen uses when present

`fieldRead.box` (`[x, y, width, height]` as fractions of the page) and `fieldRead.page` let "Zoom to field" jump to the value on the scan. Without them the button is disabled and review still works from the crop.
