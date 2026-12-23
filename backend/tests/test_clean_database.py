"""The clean_database command empties every data table but keeps the role/permission setup."""

from app.cli.clean_database import SYSTEM_ROLES, custom_role_count, row_counts, tables_to_wipe, wipe
from app.core.database import SessionLocal
from app.permissions.models import Permission
from app.roles.models import Role
from sqlalchemy import func, select

from tests.helpers import register_student


async def test_wipe_empties_data_and_keeps_system_roles(client) -> None:
    response = await register_student(client)
    assert response.status_code == 201, response.text

    db = SessionLocal()
    try:
        db.add(Role(name="CUSTOM_TEST_ROLE", description="temp"))
        db.commit()
        permissions_before = db.scalar(select(func.count()).select_from(Permission))
        assert row_counts(db, tables_to_wipe())["users"] == 1
        assert custom_role_count(db) == 1

        wipe(db)

        assert all(count == 0 for count in row_counts(db, tables_to_wipe()).values())
        assert custom_role_count(db) == 0
        assert sorted(db.scalars(select(Role.name)).all()) == sorted(SYSTEM_ROLES)
        assert db.scalar(select(func.count()).select_from(Permission)) == permissions_before
        assert permissions_before > 0
    finally:
        db.close()
