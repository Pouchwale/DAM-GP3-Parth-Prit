# Invoice DAM — offline invoice and challan scanning, OCR and search

Accounts team scans or uploads sales invoices, purchase invoices, delivery challans and GST documents; a local AI reads printed and handwritten fields; documents are searchable in under a second. Runs fully offline on one Windows 11 PC (RTX 5070, 12 GB) on an office LAN with no internet.

- Full requirements: `docs/SPEC.md` (source of truth). Read the sections a task touches before planning it.
- UI mockups: `docs/design/` (HTML screens + PouchWale tokens). Match them.
- Build order and progress: `docs/PROGRESS.md`. Update it at the end of every phase.

## Stack (do not swap without asking)

| Part | Stack |
| --- | --- |
| Server | Windows 11 native (no Docker), NSSM services, optional Caddy `tls internal` |
| Database | PostgreSQL 17 + `pg_trgm`; fixed fields as columns, flexible data as JSONB; GIN trigram + `tsvector` |
| API | Python 3.12, FastAPI, Uvicorn, Pydantic v2, pydantic-settings (`.env`), SQLAlchemy 2.0, Alembic, psycopg 3, python-multipart, PyJWT, pwdlib[bcrypt] |
| Worker / AI | Ollama on `127.0.0.1:11434`: `qwen3-vl:8b-instruct` (primary), `glm-ocr` (optional fast lane); OpenCV headless, NumPy, Pillow, PyMuPDF; python-stdnum, rapidfuzz, word2number, python-dateutil; job queue = `jobs` table with `FOR UPDATE SKIP LOCKED` (no Redis/Celery) |
| Web | React 19, Vite, TypeScript, Tailwind CSS, shadcn/ui, TanStack Query + Table, React Router, react-hook-form + zod, react-zoom-pan-pinch, lucide-react |
| App | Expo (React Native), TypeScript, expo-router, expo-camera, expo-image-picker, expo-image-manipulator, expo-document-picker, expo-secure-store, AsyncStorage, react-native-document-scanner-plugin, TanStack Query + zod |
| Tests | pytest, ruff; vitest for web; Playwright smoke tests |

## Repo layout

```
api/        FastAPI app, Alembic migrations, tests
worker/     OCR worker (image prep, Ollama calls, validation)
web/        React dashboard (built into web/dist, served by the API)
app/        Expo Android app
shared/     zod schemas and TypeScript types shared by web and app
scripts/    Windows install, NSSM services, backup, USB bundle, scoring
docs/       SPEC, design, PROGRESS, test set notes
```

## Commands

- API dev: `cd api && .venv\Scripts\activate && uvicorn app.main:app --reload --host 0.0.0.0 --port 8000`
- Worker dev: `cd worker && .venv\Scripts\activate && python -m worker`
- Migrations: `cd api && alembic upgrade head` · new: `alembic revision --autogenerate -m "<name>"`
- Python checks: `ruff check . && ruff format --check . && pytest -q`
- JS install (once, at the repo root; npm workspaces `shared`, `web`, `app`): `npm install`
- Web: `cd web && npm run dev` (proxies `/api` to `VITE_API_PROXY`, default `http://127.0.0.1:8000`) · checks: `npm run lint && npm run typecheck && npm test && npm run build` (build also runs the offline check)
- Shared: `cd shared && npm run lint && npm run typecheck` · API contract for the backend: `shared/API.md`
- App: `cd app && npx expo start` · release APK: `npx expo prebuild -p android && cd android && gradlew assembleRelease`
- OCR scoring: `python scripts/score_testset.py --set docs/testset` (needs Ollama running)
- DB connection check: `api\.venv\Scripts\python scripts\check_db.py` (reads `DATABASE_URL` from `.env`)
- Dev PC note: no NVIDIA GPU, so `.env` uses `PRIMARY_MODEL=qwen3-vl:4b-instruct` for testing; the server uses `qwen3-vl:8b-instruct`. Always send `num_ctx` 16384 to Ollama (the 4,096 default is too small for an invoice photo).
- Dev PC note: PostgreSQL 17 on port **5435**, installed in `D:\DATABASE POSTGRES\17` (data in `...\17\data`); `psql` is at `D:\DATABASE POSTGRES\17\bin\psql.exe` (not on PATH): `& "D:\DATABASE POSTGRES\17\bin\psql.exe" -U postgres -h 127.0.0.1 -p 5435`

Keep these commands correct; update this list when a command changes.

## Rules that matter here

- **Offline at runtime.** No CDN, no Google Fonts, no external API, no telemetry. Fonts (Mada, Mulish), icons and libraries are bundled. A feature that needs the internet at runtime is a bug.
- **Never store a full file path.** Files are `storage_locations.root_path` + `documents.relative_path`. Drives (C:, D:, B:) must be switchable from the admin screen.
- **Windows paths.** Use `pathlib.Path`; never hard-code `/` or `\`. Test any path code on Windows.
- **Ollama only from the worker**, always `127.0.0.1`. Use the `-instruct` model tag; the plain `qwen3-vl:8b` tag is the Thinking variant.
- **Model output is untrusted.** Validate every field with Pydantic and the rules in SPEC "Validation rules"; never guess a value — flag it yellow or red.
- **Roles are enforced in the API** (superadmin, accounts, viewer), never only in the UI.
- **Every mutating endpoint writes `audit_log`.** Deletes are soft deletes.
- **Secrets** live in `.env` (gitignored). Commit `.env.example` only.
- **Money** is `Decimal`/`NUMERIC(14,2)`, never float. Dates are stored as `DATE`, shown as dd/mm/yyyy.
- **Design:** PouchWale tokens from `docs/design/pouchwale-tokens.json`; four brand colours, ink borders, hard offset shadows, Mada headings uppercase, Mulish body; body text only ink on white/yellow (contrast).
- Do not add a dependency, change the stack, or change the database schema outside a migration without saying so in the plan.

## How to work in this repo

1. Plan first for anything touching more than one file: read the SPEC sections, list files to change, acceptance criteria, and how you will verify. Ask when a requirement is unclear instead of guessing.
2. Build the smallest complete slice; no mock data or placeholder UI where real data exists.
3. Verify with evidence: run the checks above and show the command output. For UI, open the page and check desktop and 390 px phone width.
4. Commit at the end of each working step with a clear message; update `docs/PROGRESS.md`.
5. Report: what changed, files touched, checks run with results, anything left open.
