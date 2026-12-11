# Progress

Update at the end of every phase: status, what was built, checks run, open items.

| Phase | Name | Status | Notes |
| --- | --- | --- | --- |
| 0 | Machine setup and repo | Partly done (2026-12-11) | Repo skeleton, api/worker venvs, ruff + pytest passing. DB connection check pending (user creates `dam` DB). GPU test deferred: dev laptop has no NVIDIA GPU. |
| 1 | Backend foundation: database, auth, audit | Not started | |
| 2 | Storage locations and upload API | Not started | |
| 3 | OCR worker: image prep and reading | Not started | |
| 4 | Validation, flags, challan linking, scoring | Not started | Gate: 97% on printed fields |
| 5 | Search, document and review APIs | Not started | |
| 6 | Web dashboard: accounts screens | Not started | |
| 7 | Web dashboard: superadmin screens | Not started | |
| 8 | Android app (Expo) | Not started | |
| 9 | Deployment, services, backup, USB bundle | Not started | |
| 10 | Pilot hardening and go-live | Not started | Gate: go-live criteria in SPEC |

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
| Ollama / nvidia-smi | not installed | GPU test stays on the RTX 5070 PC |

Checks run: `ruff check .`, `ruff format --check .`, `pytest -q` pass in `api/` and `worker/`; `ruff check scripts` and `ruff format --check scripts` pass after adding a root `ruff.toml` (line length 100, same rules as api/worker).

## Open items

- Phase 0: create the `dam` database and `dam_app` user on PG 18, write `.env`, then run `api\.venv\Scripts\python scripts\check_db.py`.
- Phase 0: on the RTX 5070 PC, pull both models and run the GPU test (shikha-trading-940.jpg via qwen3-vl:8b-instruct); record the timing here.
- Dev uses PostgreSQL 18 and Node 24; the server spec is PostgreSQL 17 and Node 22. Don't move a dev `pg_dump` to the server (18 to 17 restore isn't supported).
- Put the PouchWale logo PNG files in `docs/design/assets/` before Phase 6.
