"""Check that DATABASE_URL from the repo-root .env reaches the dam database with pg_trgm.

Run with the API venv:  api\\.venv\\Scripts\\python scripts\\check_db.py
Never prints the password.
"""

import sys
from pathlib import Path
from urllib.parse import urlsplit

import psycopg

ENV_FILE = Path(__file__).resolve().parent.parent / ".env"


def read_database_url(env_file: Path) -> str:
    for line in env_file.read_text(encoding="utf-8").splitlines():
        key, sep, value = line.strip().partition("=")
        if sep and key.strip() == "DATABASE_URL":
            return value.strip().strip('"').strip("'")
    raise SystemExit(f"DATABASE_URL not found in {env_file}")


EXPECTED_PORT = 5435  # PostgreSQL 17 for this project (see CLAUDE.md)

SPECIAL_CHARS_HINT = (
    "The password in DATABASE_URL has a character that breaks the URL (@ # : / ? % or space). "
    "Either change the dam_app password to letters and numbers only, or encode those "
    "characters in .env: @ -> %40, # -> %23, : -> %3A, / -> %2F, ? -> %3F, % -> %25."
)


def url_problem(url: str) -> str | None:
    """Return a plain-English problem with the URL, or None. Never includes the password."""
    try:
        parts = urlsplit(url)
        port = parts.port
    except ValueError:
        return SPECIAL_CHARS_HINT
    if parts.scheme != "postgresql":
        return "DATABASE_URL must start with postgresql+psycopg://"
    if parts.fragment or parts.query or parts.netloc.count("@") != 1:
        return SPECIAL_CHARS_HINT
    if parts.hostname != "127.0.0.1" and parts.hostname != "localhost":
        return f"DATABASE_URL host is '{parts.hostname}'; expected 127.0.0.1 on this PC."
    if port is None or not parts.username or parts.password is None:
        return (
            "DATABASE_URL needs user, password, host and port: "
            f"dam_app:PASSWORD@127.0.0.1:{EXPECTED_PORT}"
        )
    if port != EXPECTED_PORT:
        return (
            f"DATABASE_URL uses port {port}; this project's PostgreSQL 17 runs on "
            f"port {EXPECTED_PORT}. Change it in .env to @127.0.0.1:{EXPECTED_PORT}/dam"
        )
    if parts.path != "/dam":
        return "DATABASE_URL must end with /dam (the database name)."
    return None


def main() -> int:
    if not ENV_FILE.exists():
        print(f"Missing {ENV_FILE}. Copy .env.example to .env and fill it in.")
        return 1
    # SQLAlchemy URL form -> plain libpq URL for psycopg
    url = read_database_url(ENV_FILE).replace("postgresql+psycopg://", "postgresql://", 1)
    problem = url_problem(url)
    if problem:
        print(f"FAIL: {problem}")
        return 1
    try:
        conn = psycopg.connect(url, connect_timeout=5)
    except psycopg.OperationalError as exc:
        print(f"FAIL: could not connect to PostgreSQL: {str(exc).strip()}")
        print(
            "Check that the dam_app password in .env is the one you set with "
            "\\password dam_app, and that the postgresql-x64-18 service is running."
        )
        return 1
    with conn:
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
