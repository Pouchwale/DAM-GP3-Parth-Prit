"""Check that DATABASE_URL from the repo-root .env reaches the dam database with pg_trgm.

Run with the API venv:  api\\.venv\\Scripts\\python scripts\\check_db.py
Never prints the password.
"""

import sys
from pathlib import Path

import psycopg

ENV_FILE = Path(__file__).resolve().parent.parent / ".env"


def read_database_url(env_file: Path) -> str:
    for line in env_file.read_text(encoding="utf-8").splitlines():
        key, sep, value = line.strip().partition("=")
        if sep and key.strip() == "DATABASE_URL":
            return value.strip().strip('"').strip("'")
    raise SystemExit(f"DATABASE_URL not found in {env_file}")


def main() -> int:
    if not ENV_FILE.exists():
        print(f"Missing {ENV_FILE}. Copy .env.example to .env and fill it in.")
        return 1
    # SQLAlchemy URL form -> plain libpq URL for psycopg
    url = read_database_url(ENV_FILE).replace("postgresql+psycopg://", "postgresql://", 1)
    with psycopg.connect(url, connect_timeout=5) as conn:
        info = conn.info
        print(f"Connected: user={info.user} host={info.host} port={info.port} db={info.dbname}")
        version = conn.execute("SHOW server_version").fetchone()[0]
        encoding = conn.execute("SHOW server_encoding").fetchone()[0]
        print(f"Server version: {version}, encoding: {encoding}")
        row = conn.execute(
            "SELECT extversion FROM pg_extension WHERE extname = 'pg_trgm'"
        ).fetchone()
        if row is None:
            print("FAIL: pg_trgm is not enabled in this database")
            return 1
        sim = conn.execute("SELECT similarity('Flexo Art', 'FletoArt')").fetchone()[0]
        print(f"pg_trgm {row[0]} enabled; similarity('Flexo Art','FletoArt') = {sim:.3f}")
        can_create = conn.execute(
            "SELECT has_schema_privilege(current_user, 'public', 'CREATE')"
        ).fetchone()[0]
        print(f"Can create tables in schema public: {can_create}")
        return 0 if can_create else 1


if __name__ == "__main__":
    sys.exit(main())
