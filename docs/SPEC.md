# Offline Invoice DAM — MVP Specification

Version 1.1 · 11 Dec 2026 · Exported from the MVP Specification doc. This file is the source of truth for Claude Code; when the plan changes, update this file in the same commit.

## Purpose and scope

The MVP lets the Accounts team scan or photograph sales invoices, purchase invoices and delivery challans, reads every printed and handwritten field automatically, and finds any invoice or challan in under a second by GST number, vendor, invoice or challan number, PO number, vehicle number or any word on the page. It runs fully offline on one PC in the office; no data ever leaves the building.

**Goals**

- Replace manual typing of invoice and challan data with AI reading plus a quick human confirm step.
- Store every invoice and challan image together with its extracted data, permanently linked by a document ID.
- Link each delivery challan to its invoice and PO, so goods received can be matched against what was billed.
- Give instant search and preview from any office PC or phone over the local network.
- Keep the system working when storage moves between drives (C:, D:, B:) or grows.

**In the MVP**

| Area | Included |
| --- | --- |
| Document types | Sales invoice, purchase invoice, delivery challan (inward from suppliers and outward to customers), GST document; the type is chosen at upload and confirmed by the model |
| Company and department | Every upload is tagged with a company (PouchWale, Gujarat Print Pack Publication (GP3), Shri Export Import LLC) and a department (Accounts, Purchase, Sales, Stores and dispatch, Production); both are filters in search |
| Capture | Upload image or PDF from web; take photo from the Android app or mobile browser; flatbed/ADF scanner on the server PC |
| Reading | Local vision model (Qwen3-VL-8B) reads printed and handwritten text; GLM-OCR optional for clean printed pages |
| Invoice fields | Vendor name, vendor GSTIN, buyer name, buyer GSTIN, invoice number, invoice date, PO number, supplier reference, HSN codes, line items, taxable value, CGST, SGST, IGST, grand total, amount in words |
| Challan fields | Consignor and consignee names and GSTINs, challan number, challan date, PO number, invoice number written on the challan, vehicle number, transporter, line items with quantity and unit, received-by name and date |
| Checks | GSTIN checksum, HSN format, date validity, totals arithmetic, amount-in-words match, party name matching, vehicle number format, challan-to-invoice link |
| Review | Green/yellow field screen; human confirms doubtful fields before data is final |
| Search | Full-text and field search, filters by document type, date, vendor, amount; image preview with zoom; one-click jump between a challan and its invoice |
| Admin | Users and roles, storage locations and migration, model settings, processing queue, accuracy report, audit log, backup status |
| Clients | Web dashboard (desktop and mobile browser) and Android APK |

**Not in the MVP**: accounting software integration (SAP B1, Tally), approval workflows, e-invoice/IRN lookups, iOS app, multi-site sync, fine-tuning the model. These are listed under future phases.

## Users and roles

Three roles cover the MVP. Permissions are enforced by the API, so the web dashboard and the Android app behave the same.

| Role | Who | Can do | Cannot do |
| --- | --- | --- | --- |
| Superadmin | You (developer / IT) | Everything: manage users, storage locations, model settings, migrations, backups, view audit log, delete documents | — |
| Accounts | Accounts team members | Upload and photograph invoices and challans, review and correct fields, link a challan to its invoice, search, preview, download images, export search results to CSV | Change settings, delete documents, manage users |
| Viewer | Managers, auditors | Search, preview, export | Upload, edit, delete |

Every login, upload, field correction and deletion is written to the audit log with user, time and document ID.

The Android app and the web dashboard share one account per person. A user signs in once per device; the session stays valid for 30 days or until the superadmin revokes it.

## End-to-end workflow

An invoice or challan goes through five automatic steps and reaches the search index either directly, when every field passes, or after a person confirms the doubtful ones.

```mermaid
flowchart LR
  A[Capture<br/>scan, photo, upload] --> B[Image prep<br/>flatten, deskew]
  B --> C[Read<br/>3 passes]
  C --> D[Validate rules<br/>GSTIN, HSN, totals]
  D --> E{All green?}
  E -- yes --> F[Complete and searchable]
  E -- no --> G[Human review<br/>confirm or correct]
  G --> F
```

Capture takes seconds on the phone or scanner and records the document type (sales invoice, purchase invoice or delivery challan); image prep, reading and validation run in the background worker in 5 to 15 seconds; a human review takes 15 to 30 seconds and happens only for yellow or red fields. A document that failed reading (unreadable image, worker error) returns to the queue with the error shown, and can be re-uploaded or re-run.

## System architecture

Five components run on the one server PC; the web dashboard and the Android app are thin clients that only call the API, so a ten-year-old office PC or a budget phone works as well as a new laptop.

```mermaid
flowchart TB
  W[Web dashboard<br/>React in browser] -- HTTP / JSON --> API
  M[Android app<br/>Expo] -- HTTP / JSON --> API
  subgraph Server PC - offline LAN 192.168.10.10
    API[FastAPI: REST API + static web, port 8000]
    DB[(PostgreSQL 17<br/>columns, JSONB, full text, jobs)]
    WK[Worker<br/>image prep, OCR, validation]
    ST[(Storage locations<br/>C:, D:, B: originals, crops)]
    OL[Ollama: Qwen3-VL-8B, GLM-OCR<br/>RTX 5070, 127.0.0.1:11434]
    API <--> DB
    API --> ST
    WK <--> DB
    WK --> ST
    WK --> OL
  end
```

The API writes an upload to storage and a job row to the database; the worker picks up the job, prepares the image, calls Ollama, validates, and writes results back; the API then serves fields and images to any client. Ollama and the database accept connections only from the server itself.

| Component | Technology | Why |
| --- | --- | --- |
| Web dashboard | React 19, Vite, TypeScript, Tailwind CSS and shadcn/ui on the PouchWale tokens; assets and fonts bundled locally | Built once, served as static files by the API; nothing fetched from the internet |
| Android app | Expo (React Native), TypeScript, expo-router | Camera, bulk upload, offline queue; shares TanStack Query and zod with the web; iOS later |
| API | Python 3.12, FastAPI, Uvicorn | JSON API for both clients, auto-generated docs, same language as the AI tooling |
| Worker | Python process claiming rows from the `jobs` table | OCR never blocks the web; one page at a time on the GPU |
| Image prep | OpenCV, Pillow, PyMuPDF | Flatten, deskew, enhance, PDF to image |
| OCR | Ollama with Qwen3-VL-8B-Instruct and GLM-OCR | Best local handwriting model, fits 12 GB |
| Database | PostgreSQL 17 with `pg_trgm` and `tsvector`, via SQLAlchemy 2 and psycopg 3 | Fixed fields in columns, flexible data in JSONB, instant search |
| Validation | python-stdnum, rapidfuzz, custom rules | GSTIN checksum, name snapping, arithmetic |
| Services | NSSM for API, worker and Ollama; Task Scheduler for backups; Caddy optional for HTTPS | Everything restarts after a reboot without a login |

## Tech stack

Windows-native services, PostgreSQL 17, a React dashboard and an Expo app, with the AI and OCR layer running locally in Ollama: nothing needs Docker or the internet, and one developer can maintain it.

**Server, infrastructure and database**

| Layer | Choice | Notes |
| --- | --- | --- |
| OS and runtime | Windows 11 Pro, native installs, no Docker | One PC with the RTX 5070 |
| Network | Offline WiFi router with no WAN cable; server on a static IP, e.g. `192.168.10.10:8000` | Plain HTTP on the LAN |
| HTTPS (optional) | Caddy reverse proxy with `tls internal` | Phones install Caddy's root certificate once |
| Services | NSSM: API, worker and Ollama auto-start | Everything restarts after a reboot without a login |
| Database | PostgreSQL 17 with `pg_trgm`; fixed fields as columns (document type, company, department, GSTIN, invoice or challan number, date, vendor, PO); flexible data as JSONB (line items, extra fields, confidence); GIN trigram and `tsvector` indexes for search | Files stay on disk under the storage roots; the database holds only relative paths |
| Backup | Task Scheduler: `pg_dump` plus `robocopy` to the external HDD | Nightly; weekly copy kept outside the server room |

**Backend API**

| Layer | Choice | Notes |
| --- | --- | --- |
| Language and framework | Python 3.12, FastAPI, Uvicorn | One JSON API for web and app; `/docs` for testing on the LAN |
| Config and validation | Pydantic v2, `pydantic-settings` reading `.env` | Storage roots, model names, thresholds, server address |
| Database access | SQLAlchemy 2.0, Alembic, psycopg 3 | Migrations run as part of each USB update |
| Uploads | `python-multipart` | Multi-file uploads, 50 MB each |
| Auth | PyJWT session tokens, `pwdlib` with bcrypt; superadmin, accounts and viewer roles as FastAPI dependencies | Same rules for web and app |
| Quality | pytest, ruff; the 75-document scoring script | Gates in Accuracy |

**Web dashboard (superadmin and accounts)**

| Layer | Choice | Notes |
| --- | --- | --- |
| App | React 19, Vite, TypeScript | Built once on the dev PC, served as static files by the API |
| UI | Tailwind CSS, shadcn/ui, PouchWale design tokens; lucide-react icons; Mada and Mulish fonts bundled locally, no CDN | Nothing fetched from the internet |
| Data and tables | TanStack Query, TanStack Table, React Router | Search results, review queue, admin lists, audit log |
| Forms | react-hook-form with zod | Field review and edit; zod schemas shared with the app |
| Image preview | react-zoom-pan-pinch | Invoice and crop zoom on the review screen |

**Android app (Expo)**

| Layer | Choice | Notes |
| --- | --- | --- |
| Framework | Expo (React Native), TypeScript, expo-router | iOS later from the same code |
| Capture | expo-camera, expo-image-picker | Scanner camera and gallery |
| Edge detection, corner adjust, filters | `react-native-document-scanner-plugin` (Google ML Kit on Android) through its Expo config plugin | On-device scanning for the Scanner camera, Adjust corners and Enhance screens; needs Google Play services. A fully branded viewfinder later: `react-native-vision-camera` with an OpenCV frame processor |
| Image handling | expo-image-manipulator | Rotate, compress at JPEG quality 92, keep the long side at 1,500 px or more |
| Bulk upload | expo-document-picker | PDFs and images, many at once |
| Local storage | expo-secure-store (login token), AsyncStorage (server URL), expo-file-system (offline upload queue) | Logout wipes the queue |
| Data | TanStack Query and zod, shared with the web | Same request and field schemas as the dashboard |
| Build | `expo prebuild` then `gradlew assembleRelease`; `usesCleartextTraffic: true` for HTTP on the LAN; `expo-updates` on | `expo-updates` needs an update server reachable on the LAN (self-hosted); until one exists it changes nothing |

**AI and OCR (server side, fully local)**

| Layer | Choice | Notes |
| --- | --- | --- |
| Model runtime | Ollama, native Windows, started by NSSM; `OLLAMA_HOST=127.0.0.1`, `OLLAMA_KEEP_ALIVE=-1` | Only the worker can reach port 11434 |
| Models | `qwen3-vl:8b-instruct` (Q4\_K\_M, about 6 GB) as the primary reader for printed and handwritten pages; `glm-ocr` (2.2 GB) as the fast lane for clean printed pages | Both stay loaded in the 12 GB GPU |
| Model calls | `ollama` Python client (or httpx) to `/api/chat` with the page image; `format` set to the JSON schema of the document type; temperature 0; `num_predict` capped; 120 s timeout | Returns the fields JSON directly; a failed call retries once, then the job is marked failed |
| Job queue | `jobs` table in PostgreSQL; the worker claims rows with `SELECT ... FOR UPDATE SKIP LOCKED` | No Redis or Celery; one page at a time on the GPU |
| Image preparation | OpenCV (`opencv-python-headless`), NumPy, Pillow; PyMuPDF renders PDF pages at 300 DPI | Edge detection, perspective flatten, deskew, CLAHE, glare softening, 2x upscale of handwritten crops |
| Reading pipeline | Three passes: full text, field JSON by document type, crop re-read of handwritten fields | As in OCR engine |
| Validation | `python-stdnum` (GSTIN check digit), `rapidfuzz` (vendor and buyer matching), `word2number` with a lakh and crore extension (amount in words), `python-dateutil` | As in Validation |
| Where results live | `full_text` column with GIN trigram and `tsvector` indexes; fixed fields in columns; line items, raw model output and per-field confidence in JSONB | Everything can be re-processed from the stored raw output |
| Accuracy loop | `corrections` table; scoring script (pandas) against the 75-document set; later a LoRA fine-tune of Qwen3-VL on confirmed documents (phase 3) | Gates in Accuracy |

**Network and hardware**: Windows 11 Pro, Ollama on the RTX 5070, an offline WiFi router with no WAN cable, the server fixed at `192.168.10.10:8000`, plain HTTP on the LAN; details in Deployment.

## OCR engine

One local vision model, Qwen3-VL-8B-Instruct, does all reading; it is the best open model on handwriting and fits the 12 GB GPU. It runs through Ollama, which exposes a local HTTP API on port 11434 that only the worker process may call.

**Models**

| Model | Ollama tag | Size on disk | VRAM in use | Role |
| --- | --- | --- | --- | --- |
| Qwen3-VL-8B-Instruct (Q4\_K\_M) | `qwen3-vl:8b-instruct` | \~6 GB | \~7 GB | Primary: full-page read, field extraction, crop re-read |
| GLM-OCR | `glm-ocr` | 2.2 GB | \~2.5 GB | Optional fast lane for clean printed pages and a second opinion on printed fields |

```mermaid
flowchart TB
  U[Uploaded page] --> P[Image prep: OpenCV, PyMuPDF<br/>flatten, deskew, 300 DPI]
  P --> Q{Clean printed page?}
  Q -- yes: printed form, no handwriting --> G[GLM-OCR fast lane<br/>text + fields JSON, 2-4 s]
  Q -- no: handwriting or photo --> V[Qwen3-VL-8B-Instruct Q4_K_M<br/>Pass 1 full text<br/>Pass 2 fields JSON by doc type<br/>Pass 3 handwritten crops re-read at 2x<br/>8-15 s]
  G -- fails checks --> V
  G --> R[Validation rules]
  V --> R
  R -- green --> S[Saved automatically]
  R -- yellow or red --> H[Human review] --> S
```

Every page is flattened first, then routed: a clean printed page (vendor template marked printed, no handwriting found) goes to GLM-OCR for a 2 to 4 second read; anything with handwriting or a phone photo goes to Qwen3-VL for the three passes. A GLM-OCR result whose fields fail the validation rules is sent to Qwen once more before anyone sees it, so the fast lane never lowers accuracy. GLM-OCR is optional: without it every page simply goes to Qwen.

Both stay loaded together (about 9.5 GB of the 12 GB). Use the `-instruct` tag; the plain `qwen3-vl:8b` tag is the Thinking variant, which is slower and worse at returning clean JSON.

**Image preparation (before the model sees the page)**

1. PDF pages rendered to images at 300 DPI (PyMuPDF).
2. Page edges detected and the photo flattened to a rectangle (OpenCV perspective correction).
3. Skew corrected, brightness and contrast normalised, glare softened.
4. Image kept at full resolution, long side 1,500 to 2,400 px; never downscaled below 1,500 px.
5. A 400 px thumbnail saved for lists.

**Three-pass reading**

1. **Full read**: the model transcribes the whole page to text, with an instruction to include margin notes, stamps and anything handwritten outside boxes. Saved as the document's full text for search.
2. **Field extraction**: the model first confirms the document type (tax invoice or delivery challan; the uploader's choice wins on conflict and the mismatch is flagged), then returns the JSON schema for that type (fields listed under Purpose). The prompt names the supplier template when known, so the model knows where each box sits.
3. **Crop and re-read**: for every handwritten field, the worker crops that box, upscales it 2x, and asks the model to read only that value. If pass 2 and pass 3 disagree, the field is flagged for review instead of guessed.

**Output per document**

- `full_text` (plain text, indexed for search)
- `fields` JSON with one entry per field: `value`, `source` (printed / handwritten), `pass2`, `pass3`, `agree` (true/false)
- `line_items` array: description, HSN, quantity, unit, rate, amount
- Raw model JSON kept unchanged in a `raw_json` column for audit and re-processing

**Timing**: 5 to 15 seconds per page on the RTX 5070, one page at a time. The worker processes a queue; users never wait on it.

## Validation rules and confidence flags

Rules turn the model's best guess into trusted data: a field that passes every rule and agrees across passes is green; anything else is yellow and must be confirmed by a person. Nothing enters the final record unseen.

| Field | Applies to | Rule | Catches |
| --- | --- | --- | --- |
| GSTIN (both parties) | Invoice, challan | 15 characters, pattern `99AAAAA9999A9Z9`, mod-36 check digit (python-stdnum `in.gstin`); state code = first two digits must match the State Code box | Z read as 2, O as 0, missing characters |
| HSN code | Invoice, challan | 4, 6 or 8 digits, numeric only | Letters misread into numbers |
| Invoice date / challan date | Invoice, challan | Valid calendar date, not in the future, within the last 3 years; formats dd/mm/yy and dd-mm-yyyy accepted; a challan date must be on or before its linked invoice date | 4/12/26 read as 4/2/26 |
| Invoice number / challan number | Invoice, challan | Non-empty; warning if the same vendor already has this number | Duplicate uploads |
| Line items | Invoice | Quantity x rate = amount per line (plus or minus 1); sum of amounts = total before tax (plus or minus 1) | Misread digits |
| Taxes | Invoice | CGST = SGST, each 9%, 6% or 2.5% of taxable (plus or minus 1); or IGST alone; total tax = CGST + SGST or IGST | Rounded-down totals, swapped columns |
| Grand total | Invoice | Total before tax + total tax (plus or minus 1) | Arithmetic slips by the clerk or the model |
| Amount in words | Invoice | Converted to a number and compared to the grand total | Independent cross-check of the total |
| Vendor / buyer / consignee name | Invoice, challan | Fuzzy match (rapidfuzz, score 85+) against the master list; snapped to the master spelling | "FletoArt" to "Flexo Art" |
| PO number | Invoice, challan | Non-empty when the template has a PO box; may come from margin notes | PO written outside any box |
| Vehicle number | Challan | Indian format `AA99AA9999` (also `AA99A9999` and BH series); spaces and hyphens ignored | O read as 0, I as 1 |
| Challan quantities | Challan | Quantity per line numeric with a unit; when linked, compared to the invoice's quantities and a shortfall is shown | Partial deliveries, misread digits |
| Challan to invoice link | Challan | Matched by the invoice number written on the challan ("Against Invoice"), else by PO number + vendor + matching quantities within 30 days; an unmatched challan is yellow, never red, because challans often arrive before the invoice | Challans that cannot yet be matched |

**Flag levels**

- **Green**: rule passed and pass 2 = pass 3. Auto-accepted.
- **Yellow**: rule passed but passes disagree, or rule failed by a small margin (plus or minus 1 rounding, fuzzy score 70 to 85). Shown with its cropped image; one click to confirm or correct.
- **Red**: rule failed outright (bad GSTIN checksum, totals off by more than 1, missing required field). Must be corrected before the document is marked complete.

**Learning from corrections**: every correction stores the original value, the corrected value, the field, and the crop. The accuracy report is built from this table, and the same data becomes a fine-tuning set in a later phase.

## Data model and database

PostgreSQL 17 holds all data: fixed fields as columns, flexible data (line items as read, extra fields, per-field confidence) as JSONB, and full-text search through `pg_trgm` and `tsvector` GIN indexes. SQLAlchemy 2.0 with psycopg 3 and Alembic migrations; the database runs only on the server and accepts local connections only.

| Table | Key columns | Purpose |
| --- | --- | --- |
| `documents` | id, doc\_type (sales\_invoice / purchase\_invoice / delivery\_challan / gst\_document), company\_id, department, storage\_id, relative\_path, thumb\_path, pages, status (queued / processing / needs\_review / complete / failed), uploaded\_by, uploaded\_at, completed\_at, checksum\_sha256 | One row per file; identity is `id`, never the file name |
| `companies` | id, name, gstin, is\_active | PouchWale, Gujarat Print Pack Publication (GP3), Shri Export Import LLC; chosen at capture |
| `fields` | document\_id, vendor\_name, vendor\_gstin, buyer\_name, buyer\_gstin, invoice\_no, invoice\_date, challan\_no, challan\_date, po\_no, supplier\_ref, vehicle\_no, transporter, received\_by, taxable\_total, cgst, sgst, igst, grand\_total, amount\_words, template\_id, extra (JSONB) | Final (confirmed) values, one row per document; `extra` holds fields outside the fixed set |
| `document_links` | from\_document\_id, to\_document\_id, kind (challan\_to\_invoice / invoice\_to\_po), method (written\_reference / po\_match / manual), confirmed\_by | A challan can link to several invoices and an invoice to several challans |
| `field_reads` | document\_id, field, pass2\_value, pass3\_value, final\_value, flag (green/yellow/red), confidence, source (printed/handwritten), crop\_path, confirmed\_by, confirmed\_at | Per-field evidence and review state |
| `line_items` | document\_id, line\_no, description, hsn, qty, unit, rate, amount | Products on the invoice or challan; rate and amount empty on a challan without prices |
| `full_text` | document\_id, text, text\_tsv (generated `tsvector`) | Whole-page text; GIN indexes with `pg_trgm` and `tsvector` |
| `raw_json` | document\_id, pass, payload (JSONB) | Unchanged model output for audit and re-processing |
| `storage_locations` | id, name, root\_path, is\_active, is\_writable, free\_bytes, checked\_at | Drive roots; see Storage section |
| `templates` | id, doc\_type, vendor\_gstin, name, field\_boxes (JSONB) | Known layouts per vendor and document type for better prompts and crops |
| `parties` | id, kind (vendor/customer/transporter), name, gstin, aliases | Master list for name snapping |
| `users` | id, username, password\_hash (bcrypt), role, is\_active | Login and roles |
| `sessions` | id, user\_id, token\_hash, device, expires\_at, revoked | 30-day device sessions |
| `corrections` | id, document\_id, field, old\_value, new\_value, user\_id, at | Every human edit; source of the accuracy report |
| `jobs` | id, document\_id, kind (ocr / migrate / thumb / link), status, attempts, locked\_at, error, created\_at, started\_at, finished\_at | Work queue; the worker claims rows with `FOR UPDATE SKIP LOCKED` |
| `audit_log` | id, user\_id, action, document\_id, detail, at | Who did what, when |

**Indexes**: `fields(vendor_gstin)`, `fields(buyer_gstin)`, `fields(invoice_no)`, `fields(invoice_date)`, `fields(grand_total)`, `line_items(hsn)`, `documents(status)`, `documents(company_id, department)`, GIN `pg_trgm` and `tsvector` indexes on `full_text`, and a GIN index on `fields.extra`.

**Sizes**: about 2 KB of database per invoice plus the image file (0.3 to 1 MB). 100,000 invoices = roughly 200 MB of database and 50 to 100 GB of images.

**Backup**: nightly `pg_dump` to `D:\Backup\dam-YYYY-MM-DD.dump` (last 30 kept) plus robocopy of new images; weekly copy to an external HDD stored outside the server room.

## Storage and dynamic drive switching

Moving files from one drive to another is a settings change, not a data change, because the database never stores a full path. Every file is addressed as a storage location plus a relative path, and the real path is built at run time.

**How a path is stored**

| Piece | Example | Lives in |
| --- | --- | --- |
| Storage root | `D:\Scans` | `storage_locations.root_path` (one row, editable) |
| Relative path | `2026\12\INV_000123.jpg` | `documents.relative_path` (never changes) |
| Real path at run time | `D:\Scans\2026\12\INV_000123.jpg` | Built by the API when serving the image |

**Several locations at once**

| id | name | root\_path | is\_active | is\_writable |
| --- | --- | --- | --- | --- |
| 1 | Primary (old) | `C:\Scans` | yes | no |
| 2 | Data drive | `D:\Scans` | yes | yes |
| 3 | Archive 2024 | `B:\Archive` | yes | no |

Exactly one location is writable; new uploads go there. Old documents keep their own `storage_id`, so files on C: still open while new ones land on D:. No big-bang move is ever required.

**Migration tool (superadmin screen)**

1. Pick source and destination locations.
2. The worker copies files one by one, verifies each with a SHA-256 checksum against `documents.checksum_sha256`, then updates `storage_id` for that document.
3. Progress bar, pause and resume; safe to stop the PC mid-way and continue later.
4. Source files are deleted only after the superadmin clicks "Remove source copies" following a successful verification report.

**Health check**: a button scans every document and reports files missing on disk, files on disk with no database row, and checksum mismatches.

**Folder layout inside a location**: `YYYY\MM\<doc_id padded to 6 digits>.<ext>` for originals, `thumbs\YYYY\MM\<doc_id>.jpg` for thumbnails, `crops\<doc_id>\<field>.png` for review crops. Thumbnails and crops are regenerated if missing; originals are the only irreplaceable files.

**Also configurable**: the database connection and backup target in `.env`, and a low-space alert (below 10% free) on the admin dashboard.

## Search and retrieval

Search is a database query, not an AI call, so results return in under 200 ms. The model read each page once at upload; the database answers every search after that.

**One search box, three matching layers**

1. **Exact field match**: a 15-character string that passes the GSTIN pattern searches `vendor_gstin` and `buyer_gstin`; a number searches `invoice_no`, `challan_no`, `po_no` and `grand_total`; a vehicle-number pattern searches `vehicle_no`; a date searches `invoice_date` and `challan_date`.
2. **Full text**: every word is matched against `full_text` with `pg_trgm` (GIN index) and ranked with `tsvector`, so partial words ("shikh", "arocryl") and misspellings within one or two letters still hit.
3. **Fuzzy party match**: vendor, buyer and consignee names are matched against the `parties` master list, so "flexoart" finds documents filed under "Flexo Art".

**Filters** (combinable): document type, date range, vendor, buyer, amount range, status (complete / needs review), uploaded by, HSN code.

**Results list**: thumbnail, vendor, invoice number, date, grand total, status badge, and the matching text snippet with the search term highlighted. Sorted by relevance, with a switch to date or amount. 25 per page, infinite scroll on mobile.

**Document view**: full image with pinch and scroll zoom beside the extracted fields; line items table; raw full text; history of corrections; the linked challans or invoice with a one-click jump and a quantity comparison; buttons for link manually, download original, re-run OCR, and (superadmin) delete. Fields link back to their crop so a reader can verify any value in one click.

**Export**: current search results to CSV (fields and line items) for use in Excel or Tally imports.

**Speed targets**: search under 200 ms for 500,000 documents; document view under 500 ms including the image; thumbnails cached by the browser.

## Web dashboard screens

The web dashboard is a React 19 app (Vite, TypeScript, Tailwind CSS and shadcn/ui styled with the PouchWale tokens), built once and served as static files by the API; every asset, fonts included, is bundled locally and nothing is fetched from the internet.

**Accounts user screens**

| Screen | What it shows | Main actions |
| --- | --- | --- |
| Login | Username, password | Sign in; 30-day session |
| Home | Search box, recent uploads, count of documents needing review | Search, upload, open review queue |
| Upload | Drag-and-drop or file picker (JPG, PNG, PDF, multi-file); document type selector: sales invoice, purchase invoice, delivery challan; on phones a camera button | Upload; each file shows queued / processing / ready |
| Review queue | Documents with yellow or red fields, oldest first | Open a document |
| Review document | Image left, fields right; each field with its crop, flag colour, pass 2 / pass 3 values | Confirm, correct, mark complete; keyboard shortcuts for speed |
| Search results | List with thumbnails, filters sidebar | Open, export CSV |
| Document view | Zoomable image, fields, line items, full text, history | Download original, re-run OCR |

**Superadmin screens** (in addition to the above)

| Screen | What it shows | Main actions |
| --- | --- | --- |
| Users | List of users, roles, last login, active sessions | Add, deactivate, reset password, revoke sessions |
| Storage | Locations table, free space per drive, writable location | Add location, test write access, set writable, start migration, health check |
| Migration | Progress, files done / total, errors | Pause, resume, remove source copies |
| Models | Active Ollama models, VRAM in use, flag thresholds | Switch model, change thresholds, test on a sample image |
| Queue | Jobs by status, failed jobs with error text | Retry, cancel, re-prioritise |
| Templates | Known vendor layouts with field boxes | Add or edit a template by drawing boxes on a sample |
| Parties | Vendor and customer master list with aliases | Add, merge, edit |
| Accuracy | Per-field auto-pass rate and correction rate per week | Filter by vendor, date; export |
| Audit log | Every action with user and time | Filter, export |
| Backups | Last backup time, size, target; restore instructions | Run backup now |
| Downloads | Latest Android APK and QR code with the server address | Download APK, print QR |

**Design notes**: mobile-first layout; large tap targets on the review screen; dark mode optional; no page needs more than one request per action; CSV export streams so large result sets do not time out.

## Mobile APK

The Android app is built with Expo (React Native) and TypeScript and talks to the same API as the web dashboard; its job is a clean capture, bulk upload and quick review from anywhere in the office, with no internet needed.

**Setup on a phone**

1. Install the APK from the dashboard's Downloads page over the office WiFi.
2. Open the app and scan the QR code shown on the dashboard; the server address (`http://192.168.10.10:8000`) is saved. It can also be typed by hand.
3. Sign in with the same username and password as the web.

**Screens**

| Screen | What it does |
| --- | --- |
| Scan setup | Form before capture: document type (Purchase invoice, Sales invoice, Delivery challan, GST document), company, department; the choice applies to the whole batch and can be changed from the camera and upload screens |
| Capture | Document scanner (ML Kit) with live edge detection, corner adjust, auto-crop and filters; batch mode for several documents in a row; summary strip shows type, company and department with a Change button |
| Bulk upload | Pick many PDFs and images at once (files, gallery, WhatsApp downloads); list with type badge, pages, size and remove button; uploads go through the offline queue |
| Upload queue | Photos wait on the phone if the server is unreachable and upload automatically when back on the office WiFi; shows per-item status |
| Review | Same green / yellow / red fields as the web, with the crop shown large; tap to confirm, type to correct |
| Search | Same search box and filters; results list with thumbnails |
| Document | Pinch-zoom image, fields, line items; share image to other apps if allowed by role |
| Settings | Server address, account, app version, clear local queue |

**Technical notes**

- Minimum Android 9; APK size under 40 MB.
- Images are compressed to JPEG quality 92 at full camera resolution; no downscaling on the phone.
- Edge detection, corner adjust and filters run on the phone (Google ML Kit through the document-scanner plugin); nothing leaves the phone until upload.
- Session token in `expo-secure-store` (Android keystore); logout wipes the local queue.
- Offline queue is capped at 200 photos or 1 GB, whichever comes first, with a warning at 80%.
- Phone clock is never trusted; timestamps come from the server when the upload lands.
- Plain HTTP on the LAN needs `usesCleartextTraffic: true`; with Caddy HTTPS, phones install the Caddy root certificate once.
- The same Expo code can be built for iOS later without changes to the server.

## REST API

One JSON API under `/api/v1` serves the web dashboard, the Android app, and any future integration; FastAPI generates interactive documentation at `/docs` for testing every call on the LAN.

| Method and path | Role | Purpose |
| --- | --- | --- |
| `POST /api/v1/auth/login` | any | Username + password, returns a session token |
| `POST /api/v1/auth/logout` | any | Revokes the token |
| `POST /api/v1/documents` | accounts, superadmin | Upload one or more files (multipart) with doc\_type; returns document IDs and job IDs |
| `GET /api/v1/documents/{id}` | all | Fields, line items, flags, status, linked challans or invoice, image and thumbnail URLs |
| `GET /api/v1/documents/{id}/image` | all | Original image or PDF page (served from the active storage location) |
| `GET /api/v1/documents/{id}/crops/{field}` | all | Crop image used for review |
| `PATCH /api/v1/documents/{id}/fields` | accounts, superadmin | Confirm or correct fields; writes `corrections` |
| `POST /api/v1/documents/{id}/reprocess` | accounts, superadmin | Queue a new OCR job |
| `DELETE /api/v1/documents/{id}` | superadmin | Soft delete (recoverable for 30 days) |
| `GET /api/v1/search` | all | `q`, `type`, `from`, `to`, `vendor`, `min_total`, `max_total`, `status`, `page` |
| `GET /api/v1/search/export.csv` | all | Same parameters, streamed CSV |
| `GET /api/v1/review` | accounts, superadmin | Documents needing review, oldest first |
| `GET /api/v1/jobs/{id}` | all | Job status for upload progress |
| `GET /api/v1/parties` | all | Vendor and customer master list (for autocomplete) |
| `GET /api/v1/admin/users` and `POST`, `PATCH` | superadmin | Manage users and sessions |
| `GET /api/v1/admin/storage` and `POST`, `PATCH` | superadmin | Locations, writable flag, free space |
| `POST /api/v1/admin/storage/migrate` | superadmin | Start, pause, resume a migration |
| `POST /api/v1/admin/storage/healthcheck` | superadmin | Missing-file and checksum report |
| `GET /api/v1/admin/models` and `PATCH` | superadmin | Active models, thresholds, test endpoint |
| `GET /api/v1/admin/queue` | superadmin | Jobs by status; retry and cancel |
| `GET /api/v1/admin/accuracy` | superadmin | Auto-pass and correction rates by field and week |
| `GET /api/v1/admin/audit` | superadmin | Audit log with filters |
| `GET /api/v1/health` | none | Liveness: API, worker heartbeat, Ollama reachable, disk space |

**Conventions**: bearer token in the `Authorization` header; errors as `{"error": {"code", "message"}}`; all times in ISO 8601 with the server's zone; pagination by `page` and `page_size` (max 100); uploads up to 50 MB per file; every mutating call is logged to `audit_log`.

## Deployment

Everything runs on one Windows PC on an office network that has no internet connection; users reach it at a fixed address, `http://192.168.10.10:8000`, from any PC or phone on that network.

**Server hardware (already purchased)**

| Part | Spec | Note |
| --- | --- | --- |
| CPU | Intel Core Ultra 9 285K | Handles image prep, database and web with large headroom |
| GPU | NVIDIA RTX 5070, 12 GB | Runs Qwen3-VL-8B and GLM-OCR together |
| RAM | 32 GB DDR5 6000 | Sufficient; models live in GPU memory |
| Storage | 2 TB NVMe Gen4 | OS, app, database, first scan location |
| Add | Second 2 TB drive (SATA SSD or HDD) | Scans and backups on a separate physical disk |
| Add | 1 kVA UPS | Prevents database corruption on power cuts |
| PSU | Corsair RM850e 850 W | Ample |
| Cooling, case | 360 mm AIO, Ant Esports ICE-4000 | Fine for short OCR bursts |
| Scanner | ADF document scanner, 300 DPI | Better input than phone photos for bulk work |

**Network (offline LAN)**

1. One WiFi router with the WAN/Internet port left empty. No internet can enter.
2. Server connected to the router by Ethernet; onboard WiFi and Bluetooth disabled in BIOS.
3. Router gives the server a fixed address by DHCP reservation: `192.168.10.10`.
4. Office PCs and phones join the router by cable or WiFi (WPA2 password; optional MAC filtering).
5. Windows Firewall: allow inbound TCP 8000 only. Ollama (11434) stays local.

**Software on the server**

| Component | Install | Runs as |
| --- | --- | --- |
| Ollama | `OllamaSetup.exe`; models copied into `C:\Users\<user>\.ollama\models` from USB | NSSM service, auto-start, `OLLAMA_KEEP_ALIVE=-1`, bound to `127.0.0.1` |
| PostgreSQL 17 | Offline installer; data directory on D:; `pg_trgm` enabled; local connections only | Windows service |
| Python 3.12 | Offline installer | — |
| API + web | `C:\InvoiceDAM\api`, venv, packages from USB wheels (`pip install --no-index --find-links=wheels`); React build in `C:\InvoiceDAM\web\dist` served as static files | NSSM service `InvoiceDAM-API`, Uvicorn on `0.0.0.0:8000` |
| Worker | `C:\InvoiceDAM\worker` | NSSM service `InvoiceDAM-Worker` |
| Caddy (optional) | `caddy.exe` with `tls internal`, reverse proxy to port 8000 | NSSM service; phones install the Caddy root certificate once |
| Backup job | PowerShell: `pg_dump` plus `robocopy` to the external HDD | Task Scheduler, nightly 02:00 |

**Offline install procedure (USB)**

1. On an internet PC: download Ollama, PostgreSQL 17, Python, NSSM (and Caddy if HTTPS is wanted); run `ollama pull qwen3-vl:8b-instruct` and `ollama pull glm-ocr`; run `pip download -r requirements.txt -d wheels`; build the dashboard (`npm ci`, `vite build`); build the APK (`expo prebuild`, `gradlew assembleRelease`).
2. Copy installers, `.ollama\models`, `wheels`, the API folder, the `dist` folder and the APK to the USB drive.
3. On the server: install PostgreSQL (create the `dam` database and user, enable `pg_trgm`), Ollama, Python, NSSM; paste the models folder; create the venv and install wheels; copy the API and `dist`; write `.env`; run `alembic upgrade head`; register the services; start them; open `/api/v1/health`.
4. Verify from a phone with mobile data off: dashboard loads, upload works, search works.

**Updates**: new app versions, wheels, models and APKs travel the same USB route. The dashboard shows the current version; the APK is published on the Downloads page.

**Clock**: no internet means no automatic time sync. Set the server clock at install and check it monthly; all timestamps use server time.

**Two Windows accounts**: an administrator account for maintenance and a standard account for daily use, so the services and configuration cannot be changed by accident.

## Security

The air gap keeps outsiders out; the controls below keep data safe from mistakes and misuse inside the office.

- **No internet path**: router WAN port empty, onboard WiFi and Bluetooth off in BIOS, Windows Firewall allows only TCP 8000 inbound. Ollama and the database are reachable only from the server itself.
- **Login on every client**: Argon2 password hashes, 30-day device sessions, superadmin can revoke any session. Five failed logins lock the account for 15 minutes.
- **Roles enforced in the API**, never only in the UI, so the APK and the web cannot bypass them.
- **Soft delete**: deleted documents are hidden, kept for 30 days, and recoverable by the superadmin.
- **Audit log**: every upload, correction, deletion, setting change and login is recorded with user and time; the log is append-only.
- **Checksums**: SHA-256 stored at upload and verified during migration and health checks, so a silently corrupted file is detected.
- **Backups**: nightly to the second drive, weekly to an external drive kept outside the server room; restore procedure documented on the Backups screen and tested once a quarter.
- **Windows accounts**: a standard account for daily use, an administrator account only for maintenance; BitLocker on both drives so a stolen disk is unreadable.
- **USB hygiene**: only the designated USB drive is used for updates; it is scanned on the internet PC before transfer and never used for anything else.
- **Physical**: the server sits in a locked room or cabinet; the UPS keeps it running through short cuts and shuts it down cleanly on long ones.

## Accuracy targets and testing plan

The model alone will not reach zero misses on handwritten, phone-photographed invoices and challans; the targets below are for the whole system (image prep, three-pass reading, validation, human confirm) and are measured on your own invoices, not on public benchmarks.

**Targets after the pilot (scanner input)**

| Field group | Auto-pass (green) rate | Error rate after human confirm |
| --- | --- | --- |
| Printed fields (vendor name, vendor GSTIN, HSN, bank details) | 97% or better | under 0.1% |
| Handwritten numbers (invoice no, amounts, dates) | 85 to 90% | under 0.5% |
| Handwritten names and margin notes (buyer, PO) | 70 to 80% | under 1% |
| Totals arithmetic consistent | 95% or better | 100% (red fields cannot be completed unchecked) |

Phone photos taken at an angle, as in the Shikha Trading sample, lower the auto-pass rates by 10 to 20 points; the human confirm step still catches the rest.

**Test set**

1. Collect 75 real documents before building: 50 invoices (20 clean scans, 15 phone photos, 15 mixed-quality with heavy handwriting) and 25 delivery challans, including 10 challan-and-invoice pairs; at least 10 different suppliers.
2. An Accounts person types the true values for every field once; this is the answer key.
3. The worker runs the full pipeline and a script scores each field: correct, wrong, or flagged.
4. Repeat after every change to prompts, thresholds or image prep; keep the score history.

**Go-live criteria**

- Printed-field accuracy at or above 97% on the test set.
- No red field can be marked complete without a correction or an explicit override.
- Search returns the right document in the top 3 results for 50 of 50 test queries (GSTIN, invoice number, challan number, vehicle number, vendor, product word, PO number); the 10 test pairs are linked automatically or flagged, never mislinked.
- Full pipeline time under 20 seconds per page; search under 200 ms.
- Backup and restore performed successfully once.

**After go-live**: the Accuracy screen tracks auto-pass and correction rates per field per week. Fields whose correction rate rises above 5% trigger a prompt or template review.

## Build plan and milestones

The MVP takes about 12 weeks for one developer, in five phases with two gates; the OCR gate comes early so the hardest risk, reading accuracy, is settled before the screens are polished.

Timeline: weeks 1-2 Foundation · weeks 3-4 OCR pipeline · gate (97% on printed fields) · weeks 5-6 Review and search · weeks 7-9 Admin and Android app · weeks 10-12 Pilot and go-live · gate (go-live criteria met).

Each phase ends with something the Accounts team can try on the server PC; the 75-document test set of invoices and challans is collected during phase 1 so the gate in week 5 has real data.

| Phase | Weeks | Deliverables | Done when |
| --- | --- | --- | --- |
| 1 Foundation | 1 to 2 | FastAPI skeleton, PostgreSQL 17 schema (columns, JSONB, pg\_trgm) and `storage_locations`, login and roles, upload page, file storage with relative paths, services installed on the server, 75-document test set collected | A file uploaded from a phone browser lands on D: with a database row |
| 2 OCR pipeline | 3 to 4 | Worker, image prep, Ollama calls, document-type check, three-pass reading with invoice and challan schemas, validation rules, challan-to-invoice linking, flags, scoring script against the test set | Gate: 97% or better on printed fields of the test set |
| 3 Review and search | 5 to 6 | Review screen with crops, search with filters, document view with zoom, CSV export | Accounts team processes one real day of invoices end to end |
| 4 Admin and Android app | 7 to 9 | Users, storage and migration tool, health check, models, queue, templates, parties, accuracy report, audit log, backups; Expo app with scanner, bulk upload, offline queue, review, search; QR setup | Migration C: to D: of the test set verified; APK installed on two phones |
| 5 Pilot and go-live | 10 to 12 | Two weeks of parallel running with the old manual process, fixes, prompt and threshold tuning, backup and restore drill, training | Gate: all go-live criteria met; manual typing stopped |

## Out of scope and future phases

The MVP stops at reliable capture, reading, review and search; the items below are planned for later phases once the pilot proves accuracy.

| Phase | Item | Why later |
| --- | --- | --- |
| 2 | Export to SAP Business One / Tally (purchase invoice drafts from confirmed fields) | Needs stable field accuracy first |
| 2 | Duplicate and fraud checks across vendors (same invoice number, same amount, altered GSTIN) | Needs a few months of data |
| 2 | Vendor-specific templates drawn by the superadmin for every regular supplier | MVP ships with a generic template plus the first few suppliers |
| 3 | Fine-tuning Qwen3-VL on your own corrected invoices (LoRA) | Needs 1,000+ confirmed documents |
| 3 | Natural-language questions ("total purchases from Shikha last quarter") via a small local text model | Nice to have; filters cover most needs |
| 3 | iOS app from the same Expo code | Only if iPhones are in use |
| 3 | Other document types: purchase orders, e-way bills, bank statements | Same pipeline, new field schemas |
| 4 | Second server with database replication for a second site | Requires streaming replication and a site link |

Explicitly excluded for now: e-invoice IRN verification (needs the GST portal, which needs internet), approval workflows, and payment tracking.


## Open questions

- GST document: which documents exactly (GSTR returns, GST payment challans, registration certificates) and which fields to extract. Until answered, a GST document is stored with full text plus GSTIN, period, date and amount, and goes to review.
- Department list: confirm the five departments (Accounts, Purchase, Sales, Stores and dispatch, Production) and whether more are needed.
- Logo files: copy the PouchWale logo PNGs into `docs/design/assets/` before building the UI.
