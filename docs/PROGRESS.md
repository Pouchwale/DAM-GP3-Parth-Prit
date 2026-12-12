# Progress

Update at the end of every phase: status, what was built, checks run, open items.

| Phase | Name | Status | Notes |
| --- | --- | --- | --- |
| 0 | Machine setup and repo | Partly done (2026-12-11) | Repo skeleton, api/worker venvs, ruff + pytest passing. Both models pulled and the sample read on CPU (750 s, second dev PC). Still open: DB connection check (user creates `dam` DB) and the timed test on the RTX 5070 PC. |
| 1 | Backend foundation: database, auth, audit | Not started | |
| 2 | Storage locations and upload API | Not started | |
| 3 | OCR worker: image prep and reading | Not started | |
| 4 | Validation, flags, challan linking, scoring | Not started | Gate: 97% on printed fields |
| 5 | Search, document and review APIs | Not started | |
| 6 | Web dashboard: accounts screens | Frontend done, waiting for API (2026-12-11) | Login, Home, Search, Upload, Review queue, Review, Document view in `web/`. Real API only, so no screen shows data until Phases 1–5 exist. See notes below. |
| 7 | Web dashboard: superadmin screens | Frontend done, waiting for API (2026-12-11) | Users, Storage, Models, Queue, Templates, Parties, Accuracy, Audit log, Backups, Downloads · APK. |
| 8 | Android app (Expo) | Frontend done, not run on a phone yet (2026-12-11) | All 11 screens in `app/`: server setup (QR or typed address), login, home, scan setup, scanner, bulk upload, offline upload queue, review list and review, search, document, settings. |
| 9 | Deployment, services, backup, USB bundle | Not started | |
| 10 | Pilot hardening and go-live | Not started | Gate: go-live criteria in SPEC |

## Phases 6–8 notes: web and app frontend (2026-12-11)

Built frontend-first while the backend is written separately. Nothing in `api/` or `worker/` changed.

- **Layout:** npm workspaces at the root (`shared`, `web`, `app`). `shared/` holds the API contract as zod schemas, a typed API client, money/date/GSTIN helpers, review logic and role checks, used by both web and app.
- **API contract for the backend:** `shared/API.md`. It lists the endpoints the frontends call, including ones the SPEC table does not name (`/auth/me`, `/meta`, `/stats`, `/documents/{id}/original`, `/documents/{id}/links`, sessions, storage test, queue actions, templates, parties admin, CSV exports, backups, downloads).
- **Web stack:** React 19.3, Vite 8, TypeScript 6, Tailwind 4 (PouchWale tokens as `@theme`, default palette off), TanStack Query 5 and Table 9, React Router 8, react-hook-form + zod 4, radix-ui, react-zoom-pan-pinch, lucide-react, qrcode.react, fonts from @fontsource (bundled).
- **Checks (web):** `npm run lint` clean, `npm run typecheck` clean, `npm test` 17 passed (format, GSTIN check digit, review flow, roles), `npm run build` passed, and `scripts/check-offline.mjs` found no remote loads in `dist`.
- **Browser check:** the login page at 1280 and 375 px. Admin pages were checked at 1280 and 390 px with a fetch stub in the browser only. The other screens need the API to show data.
- **App (Expo SDK 58, React Native 0.88):** expo-router, ML Kit document scanner with a camera/gallery fallback, offline upload queue on disk (200 files or 1 GB), token in SecureStore, fonts bundled. Checks: `npx tsc --noEmit` clean, `npx expo lint` clean, `npx expo-doctor` 20/20, `npx expo export --platform android` bundled. Not yet seen on a device or emulator.
- **App scanner without ML Kit (Expo Go, iPhone in development):** own camera (expo-camera) with a page guide and a torch; `lib/pageFind.ts` finds the page from edges and straight lines (Sobel, Hough transform, the four lines whose sides are best backed by edges; the paper region as a fallback). The camera shows the page outline live (a small silent photo about once a second, since Expo Go cannot read preview frames) and, with Auto on, takes the photo when the page holds still; zoom by pinch or − / +. After each photo the person can drag the four corners; the page is flattened on the phone (perspective transform, pure JS with `jpeg-js`, a new app dependency) before upload. The server still runs its own image prep.
- **App scan modes:** Single (one page) and Multi-page only; Batch was removed at the user's request (SPEC "Capture" still lists batch mode). Before submit, all pages of the document are shown in one list where they can be dragged into order or removed; they upload in that order as one document.
- **Expo Go dev run:** `app/.env` (gitignored) can set `EXPO_PUBLIC_SERVER_URL`, so the app opens at Sign in instead of the server address screen.
- **Upload contract detail:** several files in one request become several documents; with `combine_pages=true` (the app's multi-page scan) they become the pages of one document.
- **Not done yet:** Playwright smoke tests (need the API). The FastAPI app must serve `web/dist` with an SPA fallback to `index.html`. The app's icon and splash images are still the Expo template ones.

## Phase 0 notes (2026-12-11)

Dev machine: laptop, Intel Core i3-1115G4, 16 GB RAM, Intel UHD graphics (no NVIDIA GPU). Not the RTX 5070 server.

| Tool | Found | Needed | Decision |
| --- | --- | --- | --- |
| git | 2.46.0 | any | OK |
| Python | 3.12.0 | 3.12 | OK |
| Node / npm | 24.19.0 / 11.14.1 | 22 | Keep Node 24 (LTS) for dev; revisit in Phase 6 |
| PostgreSQL | 18 on port 5432, 16 on port 5433; `psql` not on PATH | 17 | Use PG 18 on 5432 for dev; server gets 17 |
| Ollama | 0.40.21, not running | any | OK |
| Models | none pulled | qwen3-vl:8b-instruct, glm-ocr | Pull on the RTX 5070 PC |
| nvidia-smi | not found | RTX 5070 | GPU test deferred to the RTX 5070 PC |

GPU test timing: not run yet (no GPU on the dev laptop).

Checks run: `ruff check .`, `ruff format --check .`, `pytest -q` pass in `api/` and `worker/` (1 test each).

### Second dev PC check (2026-12-11, Pritpatel11)

| Tool | Found | Decision |
| --- | --- | --- |
| Python | 3.12.10 (via `py -3.12`; default `py` is 3.14) | Venvs created with `py -3.12 -m venv .venv` |
| Node / npm | 24.20.0 / 11.19.0 | OK for dev |
| PostgreSQL | 18, service `postgresql-x64-18` running; `psql` not on PATH | Same as first dev PC |
| GPU | Intel HD Graphics 630 (no NVIDIA), 16 GB RAM | Models run on CPU only |
| Ollama | 0.40.21 at `%LOCALAPPDATA%\Programs\Ollama\ollama.exe` (not on PATH in older shells) | OK |
| Models | `qwen3-vl:8b-instruct` (6.2 GB), `glm-ocr` (2.7 GB) pulled to `%USERPROFILE%\.ollama\models` on C: | OK; C: has about 9 GB free after the pull |

Checks run: `ruff check .`, `ruff format --check .`, `pytest -q` pass in `api/` and `worker/`; `ruff check scripts` and `ruff format --check scripts` pass after adding a root `ruff.toml` (line length 100, same rules as api/worker).

#### Model test on CPU (2026-12-11)

`shikha-trading-940.jpg` sent to `qwen3-vl:8b-instruct` through `http://127.0.0.1:11434/api/chat` (temperature 0) with the prompt "Transcribe all text on this page, including handwriting and margin notes."

| Step | Time |
| --- | --- |
| Model load | 46.8 s |
| Reading the image (3,624 tokens) | 487.3 s |
| Writing the answer (472 tokens) | 215.1 s |
| **Total** | **749.9 s (about 12.5 min)** |

This is CPU speed on a laptop, not the target. Repeat the test on the RTX 5070 PC and record that time; the Phase 3 target is fields ready within 30 s of upload.

What it read, compared with `shikha-trading-940.expected.json`:

| Field | Read | Expected | Result |
| --- | --- | --- | --- |
| Vendor name | Shikha Trading Co. | Shikha Trading Co. | Match |
| Vendor GSTIN | 24AGS PS6280N1ZG | 24AGSPS6280N1ZG | Match after removing the space |
| Invoice no. | 940 | 940 | Match |
| Date | 4/12/26 | 2026-12-04 | Match (dd/mm/yy) |
| State code | 24 | 24 | Match |
| Buyer name (handwritten) | FietoAzt | Flexo Art | Wrong; party snapping in Phase 4 must fix it |
| Buyer GSTIN (handwritten) | 24AAFF8437m122 | 24AAFFF8437M1Z2 | Wrong (one F missing, Z read as 2); GSTIN check digit must flag it |
| Line descriptions | AROCRYL 155 / AROCRYL 255 | AROBOND 58 / AROCRYL 845 | Wrong (handwritten) |
| HSN codes | 8506919 / 3905910 | 35069190 / 39059100 | Wrong (digits dropped) |
| Rates / amounts | 2031- 203001- / 1351- 202501- | 203.00 20300.00 / 135.00 20250.00 | Digits right, but the "/-" endings were read as "1-" |
| Taxable total | 405501- | 40550.00 | Same "/-" problem |
| CGST / SGST | 36497- / 36491- | 3649.50 / 3649.50 | Same "/-" problem |
| Amount in words | Forty Seven Thousand Eight hundred Forty Eight | same | Match |
| PO no. (top margin), grand total | not in the answer | 54, 48 / 47848.00 | Missing; Phase 3 field extraction (pass 2) must ask for these |

As the kit expects, printed fields came out mostly right and handwritten ones wrong. Phases 3 and 4 (prompts, crop re-read, validation, party snapping) are where this gets fixed.

#### Lighter models for testing on CPU (2026-12-11)

Same sample, same PC (no NVIDIA GPU). Each model was run once; load time is the first load from disk.

| Model | Size | Total | Load | Reading the image | Writing the answer |
| --- | --- | --- | --- | --- | --- |
| `qwen3-vl:8b-instruct` | 6.2 GB | 750 s | 47 s | 487 s | 215 s |
| `qwen3-vl:4b-instruct` | 3.3 GB | 537 s | 17 s | 347 s | 174 s |
| `glm-ocr` (prompt `Text Recognition:`) | 2.7 GB | 459 s | 70 s | 310 s | 78 s |

What each got right on the hard fields:

| Field | Expected | 8B | 4B | glm-ocr |
| --- | --- | --- | --- | --- |
| Vendor GSTIN | 24AGSPS6280N1ZG | right (with a space) | right | right |
| Date | 4/12/26 | right | 4/1/2/26 | right |
| PO numbers (margin) | 54, 48 | missed | missed | 54, 47 |
| Buyer name | Flexo Art | FietoAzt | FictoArt | Fie+oArt |
| Buyer GSTIN | 24AAFFF8437M1Z2 | 24AAFF8437m122 | 24AAEFF8437M122 | 24AAFFF8437m122 (only Z read as 2) |
| HSN line 1 | 35069190 | 8506919 | 3506919 | 35069190 |
| Line items | 2 rows | 2 rows | 2 rows | 1 row; table layout lost |
| Totals after tax | 47848 | missed | missed | 478481 (47848/-) |

Decision for this dev PC: use `qwen3-vl:4b-instruct` as `PRIMARY_MODEL` in `.env` while testing. It is the same model family as the 8B, so the Phase 3 prompts and JSON schemas carry over, and the server switches back to 8B by changing `.env` only. `glm-ocr` stays the fast lane: best raw text here, but it lost the table layout, so it can't replace Qwen for field extraction.

Phase 3 notes from this test:
- `glm-ocr` failed with HTTP 400 at Ollama's default 4,096-token context ("request exceeds the available context size"); it worked with `num_ctx` 16384. Qwen used 3,624 of 4,096. The Ollama client must set `num_ctx` (16384) on every call.
- Reading the image is most of the time. The Phase 3 image prep (long side 1,500-2,400 px) should cut it; re-time after Phase 3.

## Open items

- Phase 0: install PostgreSQL 17 in `D:\DATABASE POSTGRES\17` on port **5435**, create the `dam` database and `dam_app` user, write `.env` (`...@127.0.0.1:5435/dam`), then run `api\.venv\Scripts\python scripts\check_db.py` (it rejects any other port). PostgreSQL 18 on C: (port 5432) is to be removed.
- Dev PC without GPU: set `PRIMARY_MODEL=qwen3-vl:4b-instruct` in `.env` (pulled, 3.3 GB). The RTX 5070 server keeps `qwen3-vl:8b-instruct`.
- Phase 0: on the RTX 5070 PC, pull both models and repeat the model test (shikha-trading-940.jpg via qwen3-vl:8b-instruct); record the GPU timing here. On the second dev PC it ran on CPU in 750 s.
- Dev moves to PostgreSQL 17 on port 5435 to match the server. Node is 24 on dev and 22 in the server spec. Any dev `pg_dump` made on PostgreSQL 18 can't be restored on 17.
- Backend: implement the contract in `shared/API.md`; keep `shared/src/schemas.ts` and the Pydantic models in step.
- Web: Playwright smoke tests once the API runs (login, upload, review, search).
- App: run a dev build on an office phone. Check the ML Kit scanner without internet (it may need Play services to download it once), cleartext HTTP to the server, and multipart upload. Add the real app icon and splash.
- Put the PouchWale logo PNG files in `docs/design/assets/` before Phase 6.
