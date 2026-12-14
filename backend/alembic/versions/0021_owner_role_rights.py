"""RBAC Phase 2: Business Owners manage their own business's custom roles.

Revision ID: 0021_owner_role_rights
Revises: 0020_rbac_permissions
Create Date: 2026-12-14

Grants the built-in Business Owner role roles.read, roles.create and roles.update.
The roles service keeps them inside their own business (see app/roles/service.py).
"""

import sqlalchemy as sa
from alembic import op

revision = "0021_owner_role_rights"
down_revision = "0020_rbac_permissions"
branch_labels = None
depends_on = None

ROLE_BUSINESS_OWNER = "b0000000-0000-4000-8000-000000000002"
OWNER_KEYS = ("roles.read", "roles.create", "roles.update")


def upgrade() -> None:
    for key in OWNER_KEYS:
        op.execute(
            sa.text(
                "INSERT INTO role_permissions (role_id, permission_id) "
                "SELECT CAST(:role_id AS uuid), p.id FROM permissions p WHERE p.key = :key "
                "AND NOT EXISTS (SELECT 1 FROM role_permissions rp "
                "WHERE rp.role_id = CAST(:role_id AS uuid) AND rp.permission_id = p.id)"
            ).bindparams(role_id=ROLE_BUSINESS_OWNER, key=key)
        )


def downgrade() -> None:
    for key in OWNER_KEYS:
        op.execute(
            sa.text(
                "DELETE FROM role_permissions WHERE role_id = CAST(:role_id AS uuid) "
                "AND permission_id = (SELECT id FROM permissions WHERE key = :key)"
            ).bindparams(role_id=ROLE_BUSINESS_OWNER, key=key)
        )
