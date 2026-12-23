"""Wipe all CRM data so the app starts from zero.

Run from the backend folder:

    python -m app.cli.clean_database            # shows counts, asks you to type WIPE
    python -m app.cli.clean_database --dry-run  # only shows counts

Deleted: every business, user, team, project, lead, call log, pipeline stage, lead field,
message template (and its image file), login token and audit log.

Custom roles are deleted too. Kept: the tables themselves, the four system roles, permissions
and the Alembic version, so the app still works. No user is left, so create the first admin again afterwards:

    python -m app.cli.create_admin --email you@example.com --full-name "Your Name"

This cannot be undone. Take a backup first (pg_dump).
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

from sqlalchemy import delete, func, select, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session

import app.models  # noqa: F401 - registers every table on Base.metadata
from app.core.config import get_settings
from app.core.database import Base, SessionLocal
from app.roles.models import Role
from app.roles.service import RoleName

# Reference data the app needs to run. Everything else is wiped.
KEEP_TABLES = frozenset({"roles", "permissions", "role_permissions"})
SYSTEM_ROLES = (RoleName.SUPER_ADMIN, RoleName.BUSINESS_OWNER, RoleName.MARKETING, RoleName.SALESPERSON)
CONFIRM_WORD = "WIPE"


def tables_to_wipe() -> list[str]:
    return sorted(name for name in Base.metadata.tables if name not in KEEP_TABLES)


def row_counts(db: Session, tables: list[str]) -> dict[str, int]:
    counts: dict[str, int] = {}
    for name in tables:
        table = Base.metadata.tables[name]
        counts[name] = int(db.scalar(select(func.count()).select_from(table)) or 0)
    return counts


def custom_role_count(db: Session) -> int:
    return int(db.scalar(select(func.count()).select_from(Role).where(Role.name.not_in(SYSTEM_ROLES))) or 0)


def _template_image_files() -> list[Path]:
    directory = Path(get_settings().template_image_dir)
    if not directory.is_dir():
        return []
    return [path for path in directory.iterdir() if path.is_file() and not path.name.startswith(".")]


def wipe(db: Session) -> None:
    """Empty every data table in one statement, then remove uploaded template images."""

    names = ", ".join(f'"{name}"' for name in tables_to_wipe())
    db.execute(text(f"TRUNCATE TABLE {names} RESTART IDENTITY CASCADE"))
    db.execute(delete(Role).where(Role.name.not_in(SYSTEM_ROLES)))
    db.commit()
    for path in _template_image_files():
        path.unlink(missing_ok=True)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Delete all CRM data and start fresh.")
    parser.add_argument("--dry-run", action="store_true", help="Show what would be deleted, delete nothing.")
    parser.add_argument("--yes", action="store_true", help=f"Skip typing {CONFIRM_WORD} (for scripts).")
    parser.add_argument(
        "--allow-production",
        action="store_true",
        help="Required when APP_ENV=production.",
    )
    args = parser.parse_args(argv)

    settings = get_settings()
    url = make_url(settings.database_url)
    print(f"Database : {url.database} on {url.host}:{url.port or 5432}  (APP_ENV={settings.app_env})")

    if settings.app_env == "production" and not args.allow_production and not args.dry_run:
        print("Refusing to wipe a production database without --allow-production.", file=sys.stderr)
        return 2

    tables = tables_to_wipe()
    db = SessionLocal()
    try:
        counts = row_counts(db, tables)
        images = _template_image_files()
        print()
        print("Will delete:")
        for name in tables:
            print(f"  {name:<22} {counts[name]:>8}")
        print(f"  {'custom roles':<22} {custom_role_count(db):>8}")
        print(f"  {'template image files':<22} {len(images):>8}")
        print("Kept: system roles, permissions, role_permissions")
        print()

        if args.dry_run:
            print("Dry run: nothing deleted.")
            return 0

        if not args.yes:
            answer = input(f"This cannot be undone. Type {CONFIRM_WORD} to continue: ").strip()
            if answer != CONFIRM_WORD:
                print("Cancelled. Nothing deleted.")
                return 1

        wipe(db)
    finally:
        db.close()

    print("Done. All CRM data deleted.")
    print("Create the first admin next:")
    print('  python -m app.cli.create_admin --email you@example.com --full-name "Your Name"')
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
