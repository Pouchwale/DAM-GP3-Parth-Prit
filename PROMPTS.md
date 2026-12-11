# Claude Code prompts for Invoice DAM

How to use each prompt: open a fresh session in `C:\Projects\invoice-dam` (`claude`, or `/clear`), press **Shift+Tab** until it shows **plan mode**, paste the whole grey block, read the plan, answer its questions, approve. After it finishes, do the **How you check it** steps yourself before moving on.

Every phase prompt ends with the same finishing routine, so each phase closes the same way: checks run, independent review, progress updated, commit, report.

---

## Phase 0 — Machine check and repo skeleton

```text
Phase 0: machine check and repo skeleton for the Invoice DAM project.

Context: read CLAUDE.md, START-HERE.md sections 3-5, docs/SPEC.md sections "System architecture", "Tech stack" and "Deployment", and docs/PROGRESS.md. This is a Windows 11 PC; use PowerShell commands.

Goal:
1. Check my machine. Run and show the output of: git --version, python --version, node --version, npm --version, psql --version, ollama --version, ollama list, nvidia-smi. Tell me clearly what is missing or the wrong version (need Python 3.12, Node 22, PostgreSQL 17, both models qwen3-vl:8b-instruct and glm-ocr). Stop and tell me how to fix anything missing before continuing.
2. Quick GPU test: send docs/testset/samples/shikha-trading-940.jpg to qwen3-vl:8b-instruct through the Ollama HTTP API on 127.0.0.1:11434 with the prompt "Transcribe all text on this page, including handwriting and margin notes." Show me the first 40 lines of the answer and how many seconds it took.
3. Create the repo skeleton from the layout in CLAUDE.md: api/, worker/, web/ (empty for now), app/ (empty for now), shared/, scripts/, docs/. For api/ and worker/: a Python 3.12 venv each, pyproject.toml with ruff and pytest configured, a minimal package that imports, and one passing test each. A root .gitignore (Python, Node, Expo, .env, venvs, build outputs, uploaded scans) and .env.example listing every setting the SPEC needs (DATABASE_URL, JWT_SECRET, STORAGE_DEFAULT_ROOT, OLLAMA_URL, PRIMARY_MODEL, FAST_MODEL, SERVER_PUBLIC_URL) with safe placeholder values.
4. PostgreSQL: give me the exact commands to run MYSELF to create a database "dam" and a user "dam_app" with a password I choose, and enable pg_trgm. Do not ask me to paste the password into the chat. After I say done, verify you can connect using DATABASE_URL from my .env (I will create .env from .env.example myself).

Out of scope: database tables, any API endpoints, web or app code.

Acceptance criteria:
- Missing tools are listed with fix steps, or all present.
- The GPU test answer and timing are shown.
- `ruff check .` and `pytest -q` pass in api/ and worker/.
- Connection to the dam database works.
- .env is gitignored; .env.example is committed.

Finish: run the checks and show the output, update docs/PROGRESS.md (phase 0 status, timings from the GPU test, open items), commit with message "phase 0: repo skeleton and machine check", then give me a short report: what changed, files created, checks with results, anything I must do.
```

**How you check it:** the report shows all versions; the GPU test printed real text from the invoice; `git log` shows the commit.

---

## Phase 1 — Backend foundation: database, login, roles, audit log

```text
Phase 1: backend foundation.

Context: read CLAUDE.md, docs/PROGRESS.md, and docs/SPEC.md sections "Users and roles", "Data model and database", "REST API" (auth and conventions only), "Security".

Goal:
1. FastAPI app in api/ with settings from .env (pydantic-settings), structured logging to rotating files, CORS limited to the LAN origin, error format {"error": {"code", "message"}} as in the SPEC.
2. SQLAlchemy 2.0 models and ONE Alembic migration for every table in the SPEC data model, plus a `departments` table (id, name, is_active) and a `companies` table seeded with: PouchWale; Gujarat Print Pack Publication (GP3); Shri Export Import LLC. Seed departments: Accounts, Purchase, Sales, Stores and dispatch, Production. doc_type values: sales_invoice, purchase_invoice, delivery_challan, gst_document. Enable pg_trgm; generated tsvector column on full_text; all indexes listed in the SPEC. Money as NUMERIC(14,2), dates as DATE, JSONB where the SPEC says JSONB.
3. Auth: POST /api/v1/auth/login, POST /api/v1/auth/logout, GET /api/v1/auth/me. pwdlib bcrypt hashes, PyJWT tokens, sessions table (30-day expiry, revocable), lock the account for 15 minutes after 5 failed logins. Role dependency for superadmin, accounts, viewer.
4. Audit log helper used by every mutating endpoint (login, logout included).
5. CLI: `python -m app.cli create-superadmin` that asks for username and password in the terminal (never in a file).
6. GET /api/v1/health returning API status, database reachable, Ollama reachable (HEAD to 127.0.0.1:11434), disk free per storage location.
7. Admin user management endpoints from the SPEC REST API table (list, create, deactivate, reset password, revoke sessions), superadmin only.

Tests (pytest, against a separate test database): login success and failure, lockout, token expiry, each role allowed/denied on a user endpoint, audit row written on login and on user create, migration upgrade and downgrade.

Out of scope: storage, upload, OCR, web UI.

Acceptance criteria:
- `alembic upgrade head` on an empty database creates every table and index; `alembic downgrade base` removes them.
- I can create the superadmin with the CLI and log in through /docs.
- All tests pass; ruff clean.

Finish: run the checks and show the output, ask the spec-reviewer agent to review this phase against SPEC and CLAUDE.md, fix everything it reports, update docs/PROGRESS.md, commit "phase 1: database, auth, roles, audit", and report: what changed, files, checks with results, open items.
```

**How you check it:** open `http://localhost:8000/docs`, click **Authorize**, log in with your superadmin, try **GET /auth/me**. Try a wrong password 5 times and see the lock message.

---

## Phase 2 — Storage locations and upload API

```text
Phase 2: storage locations and upload.

Context: read CLAUDE.md, docs/PROGRESS.md, and docs/SPEC.md sections "Storage and dynamic drive switching", "REST API" (documents endpoints), "Mobile APK" (upload limits) and "Data model and database".

Goal:
1. storage_locations CRUD for superadmin (add with a write test, set the single writable location, deactivate). On first start, create a default location from STORAGE_DEFAULT_ROOT if none exists.
2. A single path module: real path = location.root_path + document.relative_path, built with pathlib. Nothing else in the code may join paths for documents. Relative path pattern: YYYY\MM\<doc_id 6 digits>.<ext>; thumbnails under thumbs\YYYY\MM\; crops under crops\<doc_id>\.
3. POST /api/v1/documents: multipart, one or many files (PDF, JPG, PNG; reject others; 50 MB max each), with doc_type, company_id, department_id required. Stream to disk, compute SHA-256, warn (do not block) when the same checksum already exists, store page count for PDFs (PyMuPDF), make a 400 px thumbnail (first page for PDFs), insert documents row with status queued, insert one jobs row of kind ocr, write audit_log. Return document ids, job ids and duplicate warnings.
4. GET /api/v1/documents/{id}, GET /api/v1/documents/{id}/image (streams the original or a page as JPEG with ?page=n), GET /api/v1/documents/{id}/thumb, GET /api/v1/jobs/{id}. Viewer role can read; accounts and superadmin can upload.
5. POST /api/v1/admin/storage/healthcheck: reports files missing on disk, files on disk with no row, checksum mismatches.
6. GET /api/v1/meta: lists doc types, companies and departments for the clients' forms.

Tests: upload each file type, reject an .exe and a 51 MB file, checksum duplicate warning, path never stored absolute (assert relative_path has no drive letter), switching the writable location sends the next upload to the new root while old files still open, healthcheck finds a deleted file.

Out of scope: migration between locations (phase 7), OCR, UI.

Acceptance criteria: as in tests; plus I can upload the sample invoice through /docs and see the file under the storage root and its thumbnail.

Finish: checks with output, spec-reviewer review and fixes, update docs/PROGRESS.md, commit "phase 2: storage locations and upload", report.
```

**How you check it:** in `/docs`, upload `docs\testset\samples\shikha-trading-940.jpg`; open the storage folder and find the file and thumbnail; open `/api/v1/documents/<id>/image` in the browser.

---

## Phase 3 — OCR worker: image prep and reading

```text
Phase 3: OCR worker, image preparation and model reading.

Context: read CLAUDE.md, docs/PROGRESS.md, and docs/SPEC.md sections "OCR engine", "Tech stack" (AI and OCR table), "Purpose and scope" (field lists) and "Data model and database". Sample with answer key: docs/testset/samples/.

Goal:
1. Worker process in worker/: loop that claims one queued ocr job at a time with SELECT ... FOR UPDATE SKIP LOCKED, heartbeat, max 2 attempts, error stored on the job, document status updated (processing, needs_review, complete, failed). Graceful stop on Ctrl+C. Reads the same .env as the API.
2. Image prep with OpenCV: render PDF pages at 300 DPI; detect the page outline and warp to a flat rectangle when found; deskew; CLAHE contrast; soften glare; keep long side 1,500-2,400 px. Save the prepared image next to the original for review.
3. Ollama client (only 127.0.0.1, model names from settings): /api/chat with the image, temperature 0, num_predict cap, 120 s timeout, one retry.
   - Pass 1: full-page transcription including handwriting, margin notes and stamps → full_text.
   - Pass 2: field extraction with `format` set to a JSON schema per doc_type (purchase/sales invoice, delivery challan, gst_document as in the SPEC; gst_document = GSTIN, period, date, amount plus full text). Parse with Pydantic models; store raw output in raw_json unchanged; write fields, line_items and per-field field_reads (pass2 value, source printed/handwritten if the model says so).
   - Every value stays a string until validation (phase 4) converts it; never invent a value: missing = null.
4. A command for testing one file without the database: `python -m worker.run_one <image> --type purchase_invoice` that prints the prepared-image path, pass 1 text and pass 2 JSON, with timings.
5. Prompts live in worker/prompts/ as text files, one per pass and doc type, so I can tune them without code changes.

Tests: unit tests for image prep on a synthetic skewed image (deskew within 1 degree), JSON schema parsing with a recorded model answer (no GPU in unit tests), job claiming with two workers (no double processing), failure path marks the job failed with the error.

Out of scope: validation rules, flags, crop re-read, GLM-OCR routing (phase 4), UI.

Acceptance criteria:
- `python -m worker.run_one docs/testset/samples/shikha-trading-940.jpg --type purchase_invoice` runs on the GPU; show me its output next to shikha-trading-940.expected.json, field by field, marking each match or mismatch.
- Uploading through the API produces fields, line_items and full_text rows within 30 s.

Finish: checks with output, spec-reviewer review and fixes, update docs/PROGRESS.md (include the field-by-field result), commit "phase 3: OCR worker reading", report.
```

**How you check it:** look at the field-by-field table in the report. Expect the printed fields right and some handwritten ones wrong — that is what Phase 4 fixes.

---

## Phase 4 — Validation, flags, crop re-read, challan linking, scoring (gate)

```text
Phase 4: validation rules, confidence flags, crop re-read, GLM-OCR fast lane, challan linking, and the accuracy scoring script. This phase ends at a gate.

Context: read CLAUDE.md, docs/PROGRESS.md, and docs/SPEC.md sections "Validation rules and confidence flags", "OCR engine" (three passes and the two-model diagram), "Accuracy targets and testing plan", "Data model and database" (document_links, corrections).

Goal:
1. Validation module with one function per rule in the SPEC table: GSTIN (python-stdnum check digit + state code matches the State Code box), HSN, dates (dd/mm/yy and dd-mm-yyyy; not future; within 3 years), invoice/challan number duplicate warning per vendor, line arithmetic (qty x rate = amount ±1), taxes (CGST = SGST at 9/6/2.5%, or IGST alone ±1), grand total ±1, amount in words with lakh/crore support compared to the total, vehicle number formats, party name snapping with rapidfuzz against the parties table (85+ snap, 70-85 yellow).
2. Flags exactly as the SPEC: green, yellow, red, stored on field_reads with the reason text shown to the reviewer.
3. Pass 3: for every handwritten field, crop its box (ask the model for a bounding box in pass 2, or locate the value in the image), upscale 2x, re-read that value alone; pass2 ≠ pass3 → yellow. Save crops to the crops folder (relative paths).
4. Routing: if the vendor template is marked printed and pass 1 finds no handwriting, read with GLM-OCR first; if any field fails validation, re-run the page through Qwen before flagging. Configurable on/off.
5. Challan-to-invoice linking job as in the SPEC (written invoice number first, then PO + vendor + quantities within 30 days); unmatched challan = yellow.
6. Document status: all green → complete; otherwise needs_review.
7. scripts/score_testset.py: runs every document in docs/testset/ (image + .expected.json) through the full pipeline and prints a table per field group (printed fields, handwritten numbers, handwritten names, totals) with correct / wrong / flagged counts, plus total time. Writes a CSV to docs/testset/results/.

Tests: one test per validation rule including the sample's traps (24AAFFF8437M122 must fail, 24AAFFF8437M1Z2 must pass; total 47848 vs computed 47849 must be yellow not red; FletoArt snaps to Flexo Art when Flexo Art is in parties).

Acceptance criteria:
- All tests pass.
- The scoring script runs on the sample and shows the expected flags.
- GATE: when I have added at least 50 more documents to docs/testset/, printed fields score 97% or better. If below, show me the worst fields and propose prompt or rule changes; do not lower the target.

Finish: checks with output, spec-reviewer review and fixes, update docs/PROGRESS.md with the score table, commit "phase 4: validation, flags, scoring", report.
```

**How you check it:** run `python scripts/score_testset.py --set docs/testset` and read the table. Before the gate, collect real documents: for each, put the image in `docs\testset\` and type its correct values into a matching `.expected.json` (copy the sample's format). Ask Claude Code to help you make these files.

---

## Phase 5 — Search, document detail, review and corrections APIs

```text
Phase 5: search and review APIs.

Context: read CLAUDE.md, docs/PROGRESS.md, and docs/SPEC.md sections "Search and retrieval", "REST API", "Validation rules and confidence flags" (review behaviour), "Users and roles".

Goal:
1. GET /api/v1/search with q, doc_type, company, department, from, to, vendor, min_total, max_total, status, page, page_size. Detect the query kind as the SPEC says (GSTIN pattern, number, vehicle number, date) and search those columns first; otherwise pg_trgm similarity + tsvector rank on full_text, plus party fuzzy match. Return thumbnail URL, key fields, status and a highlighted text snippet. Target under 200 ms with 100,000 rows: add a script that seeds that many fake rows into a separate database and measure.
2. GET /api/v1/search/export.csv streaming the same results (fields and line items).
3. GET /api/v1/documents/{id} returns fields, line items, field_reads with flags and reasons, crop URLs, links to challans/invoices, correction history.
4. GET /api/v1/review: documents needing review, oldest first.
5. PATCH /api/v1/documents/{id}/fields: confirm or correct fields; every change writes corrections and audit_log; red fields must be corrected or explicitly overridden with a reason before status becomes complete.
6. POST /api/v1/documents/{id}/reprocess, DELETE (soft delete, superadmin), POST/DELETE links between challan and invoice, GET /api/v1/parties (autocomplete).

Tests: each query kind, filters combined, permissions per role, red field blocks completion, correction recorded, soft-deleted documents hidden from search, CSV columns.

Out of scope: UI.

Acceptance criteria: tests pass; the performance script shows search time at 100,000 rows; I can search "24AAFFF8437M1Z2", "shikha", "PO 54" in /docs and get the sample.

Finish: checks with output, spec-reviewer review and fixes, update docs/PROGRESS.md, commit "phase 5: search and review APIs", report.
```

**How you check it:** in `/docs`, run the three searches above. Correct a field with PATCH and see it in the document's correction history.

---

## Phase 6 — Web dashboard: accounts screens

```text
Phase 6: web dashboard for the accounts team.

Context: read CLAUDE.md, docs/PROGRESS.md, docs/SPEC.md sections "Web dashboard screens", "Search and retrieval", "Users and roles", and docs/design/README.md. Match these mockups closely: docs/design/screens/WebHome.html, WebUpload.html, WebReview.html. Brand tokens: docs/design/pouchwale-tokens.json. Logos: docs/design/assets/.

Goal:
1. Set up web/ with React 19, Vite, TypeScript, Tailwind CSS mapped to the PouchWale tokens, shadcn/ui restyled to the brand (ink borders, hard shadows, pill buttons), lucide-react, TanStack Query and Table, React Router, react-hook-form + zod. Bundle Mada and Mulish as local woff2 files; no request may leave the LAN (check the built files for any http URL that is not relative).
2. shared/: zod schemas and TS types for the API responses, used by web (and later the app).
3. Screens: Login; Home and search (search box, example chips, stat cards, recent uploads table, filters for type, company, department, date, amount); Upload (document type, company, department, drag-and-drop multi-file, per-file status polling); Review queue; Review document (image with react-zoom-pan-pinch, red and yellow fields first with crop, value, reason and actions, green fields grid, mark complete, keyboard shortcuts); Document view (image, fields, line items, full text, linked documents, history, download, re-run OCR); Search results with export CSV.
4. Role-aware navigation (viewer sees no upload/edit). Session expiry sends the user to login.
5. FastAPI serves web/dist at / with SPA fallback, API stays under /api/v1.
6. Responsive: everything usable at 390 px phone width as well as 1280 px.

Tests: vitest for the review form logic; Playwright smoke test: log in, upload the sample, wait for processing, open review, confirm a yellow field, search for it.

Acceptance criteria: lint, typecheck, unit tests, Playwright and build all pass; screens match the mockups in layout, colours and copy; the built site works with the network cable unplugged.

Finish: checks with output, take screenshots of each screen at 1280 px and 390 px and compare with the mockups, spec-reviewer review and fixes, update docs/PROGRESS.md, commit "phase 6: web accounts screens", report.
```

**How you check it:** open `http://localhost:8000` on the PC and on your phone (same WiFi, PC's IP). Do a full upload → review → search with a real invoice.

---

## Phase 7 — Web dashboard: superadmin screens and storage migration

```text
Phase 7: superadmin screens and storage migration.

Context: read CLAUDE.md, docs/PROGRESS.md, docs/SPEC.md sections "Web dashboard screens" (superadmin table), "Storage and dynamic drive switching", "Accuracy targets and testing plan", "Security", and the mockup docs/design/screens/WebAdminStorage.html. Undrawn admin screens follow the same layout.

Goal:
1. Storage migration backend: job kind migrate that copies files from location A to B one by one, verifies SHA-256, switches storage_id per document, can pause and resume after a restart, and deletes source copies only after a separate superadmin confirmation. Endpoints from the SPEC REST API table.
2. Admin screens: Users (add, deactivate, reset password, revoke sessions); Storage (locations, free space, writable, add with write test, migration with progress/pause/resume, health check report); Models (active models, loaded status from Ollama, thresholds, test an image and see the JSON); Queue (jobs by status, retry, cancel); Templates (per vendor and doc type, field boxes as JSON with an image preview that draws the boxes); Parties (vendor/customer/transporter list with aliases, import from CSV, merge); Accuracy (auto-pass and correction rate per field per week, from corrections); Audit log (filters, export); Backups (last run, size, target, run now — calls the script from phase 9 when present); Downloads (latest APK file and a QR code of SERVER_PUBLIC_URL, generated locally).
3. Low-disk warning banner under 10% free.

Tests: migration resumes after a simulated crash mid-way and never leaves a document pointing at a missing file; non-superadmin gets 403 on every admin endpoint; template JSON validation.

Acceptance criteria: checks pass; I can migrate the test documents from one folder to another and every document still opens.

Finish: checks with output, screenshots, spec-reviewer review and fixes, update docs/PROGRESS.md, commit "phase 7: superadmin and migration", report.
```

**How you check it:** add a second storage location (e.g. `D:\ScansTest`), migrate, then open several documents. Make a viewer account and confirm it cannot see Admin.

---

## Phase 8 — Android app (Expo)

```text
Phase 8: Android app.

Context: read CLAUDE.md, docs/PROGRESS.md, docs/SPEC.md section "Mobile APK", docs/design/README.md and the app mockups: AppHome.html, AppScanSetup.html, AppCapture.html, AppBulkUpload.html, AppReview.html, AppDocument.html.

First: check that Android Studio, the Android SDK and JDK 17 are installed and ANDROID_HOME is set; if not, give me the steps and stop. Explain to me in two lines why this app needs a development build instead of Expo Go (native document-scanner plugin).

Goal:
1. Expo app in app/ with TypeScript, expo-router, brand theme from the PouchWale tokens with local fonts, shared zod schemas from shared/.
2. Setup: scan the server QR code from the dashboard (or type the address), save it in AsyncStorage; login with expo-secure-store for the token.
3. Screens as the mockups: Home (search, Scan a document, Upload PDFs or images, counters, recent); Scan setup form (document type, company, department from /api/v1/meta; applies to the batch); Scanner using react-native-document-scanner-plugin (edge detection, corner adjust, filters, multi-page) with the summary strip and Change button; Bulk upload with expo-document-picker (many PDFs and images), list with remove; Review fields; Search; Document with pinch zoom; Settings.
4. Offline upload queue on the phone (expo-file-system + a small local index): files wait when the server is unreachable and upload automatically when it is back; cap 200 files or 1 GB with a warning at 80%; per-item status; logout clears the queue.
5. Images: keep full resolution, JPEG quality 92, long side at least 1,500 px (expo-image-manipulator).
6. Android config: usesCleartextTraffic true for the LAN, camera and storage permissions with clear explanations, app name "Invoice DAM", PouchWale icon from docs/design/assets.
7. Build a signed release APK (expo prebuild, gradlew assembleRelease); tell me where the keystore is and how to back it up. Copy the APK where the Downloads admin screen serves it.

Acceptance criteria: typecheck and lint pass; APK installs on my phone; on office WiFi I can scan a 2-page invoice, upload 5 files at once, see them processed, and review one; with WiFi off, uploads wait and then go when WiFi returns.

Finish: checks with output, spec-reviewer review and fixes, update docs/PROGRESS.md, commit "phase 8: Android app", report with the exact steps to install the APK on a phone.
```

**How you check it:** install the APK on two phones, do the WiFi-off test, and scan your crumpled Shikha invoice from the app to compare quality with the earlier photo. Note: the ML Kit scanner downloads its model once on the phone, so the first scan needs the phone's mobile data on briefly.

---

## Phase 9 — Deployment, services, backup and USB updates

```text
Phase 9: deployment for the offline server.

Context: read CLAUDE.md, docs/PROGRESS.md, docs/SPEC.md sections "Deployment" and "Security".

Goal (all scripts in scripts/, PowerShell, safe to re-run, each with a -WhatIf dry run):
1. install.ps1: copies the release to C:\InvoiceDAM, creates venvs from a local wheels folder (pip install --no-index --find-links), runs alembic upgrade head, registers NSSM services InvoiceDAM-API, InvoiceDAM-Worker and Ollama (OLLAMA_HOST=127.0.0.1, OLLAMA_KEEP_ALIVE=-1), adds the firewall rule for TCP 8000 only, and checks /api/v1/health at the end.
2. Optional caddy-setup.ps1 for HTTPS with tls internal and instructions to install the root certificate on phones.
3. backup.ps1: pg_dump to the backup location with date in the name, keep the last 30, robocopy new scan files, write a status file the Backups admin screen reads; plus registering it in Task Scheduler at 02:00. restore.ps1 with a step-by-step restore drill in docs/RESTORE.md.
4. make-usb-bundle.ps1 (run on the internet PC): pip download wheels for api and worker, npm ci + build web, copy the APK, copy the Ollama models folder, list the installers to include, write a version file and checksums. apply-update.ps1 (run on the server): verifies checksums, backs up, stops services, installs, migrates, starts, health check, rolls back on failure.
5. docs/INSTALL.md: first install on a clean PC, step by step for a non-programmer, including BIOS WiFi/Bluetooth off, router setup, static IP via DHCP reservation, clock check, Windows accounts.

Acceptance criteria: on this PC, install.ps1 -WhatIf shows every step; a real run installs to C:\InvoiceDAM and services survive a reboot; a backup and a restore to a scratch database both work; an update bundle built and applied end to end.

Finish: checks with output, spec-reviewer review and fixes, update docs/PROGRESS.md, commit "phase 9: deployment scripts", report.
```

**How you check it:** reboot the PC, do not log in, and open the dashboard from your phone. Run the restore drill once.

---

## Phase 10 — Pilot hardening and go-live

```text
Phase 10: pilot hardening and go-live.

Context: read CLAUDE.md, docs/PROGRESS.md, docs/SPEC.md sections "Accuracy targets and testing plan", "Security", "Deployment". Results in docs/testset/results/.

Goal:
1. Run the full test set; compare with the SPEC targets per field group; propose and, after my approval, apply prompt, template or threshold changes; re-run and show before/after.
2. Security pass with a fresh reviewer: auth, roles on every endpoint, uploads (type checks, path traversal, size), audit coverage, secrets in the repo, anything reaching the internet at runtime (grep the code and built web/app for external URLs).
3. Performance: 50 uploads in a row (worker throughput, GPU memory with both models loaded), search speed, dashboard on an old PC.
4. docs/GO-LIVE.md checklist: every go-live criterion from the SPEC with how to verify it and a tick box; user training one-pager for the accounts team (scan, upload, review, search) in simple English; what to do when something fails.
5. Final step written for me to do by hand: unplug the internet from the server, confirm everything still works, record the date in PROGRESS.md.

Acceptance criteria: every go-live criterion in the SPEC is met or listed with a clear reason and fix plan.

Finish: checks with output, update docs/PROGRESS.md, commit "phase 10: pilot and go-live", report.
```

---

## Everyday prompts

**Continue where I left off (new session)**
```text
Read CLAUDE.md and docs/PROGRESS.md, run git log -10 and git status, and tell me in 5 lines where the project stands and what the next step is. Do not change anything yet.
```

**Something is broken**
```text
Bug: <what I did, step by step> → <what I expected> → <what happened instead, exact error text or screenshot>.
Find the root cause before changing code: reproduce it, show me the evidence, explain the cause in plain words, then propose the smallest fix. After my OK, fix it, add a test that fails before the fix and passes after, run the checks, commit.
```

**Small change**
```text
Change: <exactly what should be different, on which screen or endpoint>.
Keep everything else as it is. Show the plan first, then change only what is needed, run the related checks, and commit.
```

**Explain it to me**
```text
Explain <file / feature / error> to me as if I am new to programming: what it does, why it is built this way, and what would break if it were removed. Use a short example. Do not change any code.
```

**Review before I trust it**
```text
Use the spec-reviewer agent to review everything changed since commit <hash> against docs/SPEC.md and CLAUDE.md. Then show me its findings and your plan to fix each one. Do not fix until I approve.
```

**Spec changed**
```text
I want to change the requirements: <new requirement>. Update docs/SPEC.md first (show me the diff), list which phases and files this affects, and wait for my approval before changing code.
```

**Claude is going in circles**
Press `Esc`, then type `/clear`, then paste:
```text
Previous attempt failed: <what was tried and what went wrong>. Read CLAUDE.md and the relevant SPEC section, then solve <the problem> with a different approach. Plan first.
```
