"""RBAC Phase 1: business-owned roles, data scope, full permission catalogue.

Revision ID: 0020_rbac_permissions
Revises: 0019_template_type
Create Date: 2026-12-13

- roles.company_id: empty = system role shared by every business; set = a custom
  role that belongs to one business. Name is unique per business.
- roles.data_scope: which records a role sees (all / team / own).
- Adds permissions for every module and grants them so each built-in role keeps
  exactly the access it had before (checked by tests/test_rbac_parity.py).
- Removes the unused MARKETING role and the unused features.read permission.
"""

import sqlalchemy as sa
from alembic import op

revision = "0020_rbac_permissions"
down_revision = "0019_template_type"
branch_labels = None
depends_on = None

ROLE_SUPER_ADMIN = "b0000000-0000-4000-8000-000000000001"
ROLE_BUSINESS_OWNER = "b0000000-0000-4000-8000-000000000002"
ROLE_SALESPERSON = "b0000000-0000-4000-8000-000000000003"
ROLE_MARKETING = "b0000000-0000-4000-8000-000000000004"
PERM_FEATURES_READ = "a0000000-0000-4000-8000-000000000007"

# key, id, description
NEW_PERMISSIONS = [
    ("businesses.read", "a0000000-0000-4000-8000-000000000030", "See every business (platform only)"),
    ("businesses.manage", "a0000000-0000-4000-8000-000000000031", "Create, edit and suspend businesses (platform only)"),
    ("projects.read", "a0000000-0000-4000-8000-000000000032", "See projects"),
    ("projects.create", "a0000000-0000-4000-8000-000000000033", "Create projects"),
    ("projects.update", "a0000000-0000-4000-8000-000000000034", "Edit projects"),
    ("projects.delete", "a0000000-0000-4000-8000-000000000035", "Delete projects"),
    ("team.manage", "a0000000-0000-4000-8000-000000000036", "Assign people to projects and manage the team"),
    ("leads.work", "a0000000-0000-4000-8000-000000000037", "Can own leads and be picked as a salesperson"),
    ("pipeline.read", "a0000000-0000-4000-8000-000000000038", "See pipeline stages"),
    ("pipeline.manage", "a0000000-0000-4000-8000-000000000039", "Add, edit, reorder and remove pipeline stages"),
    ("lead_fields.manage", "a0000000-0000-4000-8000-000000000040", "Add, edit and remove custom lead fields"),
    ("reminders.read", "a0000000-0000-4000-8000-000000000041", "Open the Reminders page"),
    ("followups.read", "a0000000-0000-4000-8000-000000000042", "Open the Follow-ups page"),
    ("templates.read", "a0000000-0000-4000-8000-000000000043", "See WhatsApp templates"),
    ("templates.manage", "a0000000-0000-4000-8000-000000000044", "Create, edit and delete WhatsApp templates"),
    ("dashboard.read", "a0000000-0000-4000-8000-000000000045", "Open the dashboard"),
    ("reports.read", "a0000000-0000-4000-8000-000000000046", "Open business reports"),
    ("assistant.use", "a0000000-0000-4000-8000-000000000047", "Ask NEXUS AI"),
]

GRANTS = {
    ROLE_SUPER_ADMIN: [
        "businesses.read", "businesses.manage",
        "projects.read", "projects.create", "projects.update", "projects.delete",
        "team.manage", "pipeline.read", "pipeline.manage", "lead_fields.manage",
        "dashboard.read", "reports.read", "assistant.use",
    ],
    ROLE_BUSINESS_OWNER: [
        "projects.read", "team.manage", "pipeline.read", "pipeline.manage", "lead_fields.manage",
        "followups.read", "templates.read", "templates.manage",
        "dashboard.read", "reports.read", "assistant.use",
    ],
    ROLE_SALESPERSON: [
        "leads.work", "projects.read", "pipeline.read", "lead_fields.manage",
        "reminders.read", "followups.read", "templates.read", "templates.manage",
        "dashboard.read", "assistant.use",
    ],
}

DATA_SCOPE = {ROLE_SUPER_ADMIN: "all", ROLE_BUSINESS_OWNER: "all", ROLE_SALESPERSON: "own"}


def upgrade() -> None:
    op.add_column(
        "roles",
        sa.Column("company_id", sa.Uuid(), sa.ForeignKey("companies.id", ondelete="CASCADE"), nullable=True),
    )
    op.add_column("roles", sa.Column("data_scope", sa.String(length=10), nullable=False, server_default="own"))
    op.create_check_constraint("ck_roles_data_scope", "roles", "data_scope IN ('all', 'team', 'own')")
    op.create_index("ix_roles_company_id", "roles", ["company_id"])
    op.drop_constraint("uq_roles_name", "roles", type_="unique")
    op.create_index("uq_roles_system_name", "roles", ["name"], unique=True, postgresql_where=sa.text("company_id IS NULL"))
    op.create_index("uq_roles_company_name", "roles", ["company_id", "name"], unique=True, postgresql_where=sa.text("company_id IS NOT NULL"))

    for role_id, scope in DATA_SCOPE.items():
        op.execute(f"UPDATE roles SET data_scope = '{scope}' WHERE id = '{role_id}'::uuid")

    for key, permission_id, description in NEW_PERMISSIONS:
        op.execute(
            sa.text(
                "INSERT INTO permissions (id, key, description) VALUES (CAST(:id AS uuid), :key, :description) "
                "ON CONFLICT (key) DO NOTHING"
            ).bindparams(id=permission_id, key=key, description=description)
        )
    for role_id, keys in GRANTS.items():
        for key in keys:
            op.execute(
                sa.text(
                    "INSERT INTO role_permissions (role_id, permission_id) "
                    "SELECT CAST(:role_id AS uuid), p.id FROM permissions p WHERE p.key = :key "
                    "AND NOT EXISTS (SELECT 1 FROM role_permissions rp WHERE rp.role_id = CAST(:role_id AS uuid) AND rp.permission_id = p.id)"
                ).bindparams(role_id=role_id, key=key)
            )

    # MARKETING had no users and its Campaigns page was never built.
    op.execute(f"DELETE FROM user_roles WHERE role_id = '{ROLE_MARKETING}'::uuid")
    op.execute(f"DELETE FROM role_permissions WHERE role_id = '{ROLE_MARKETING}'::uuid")
    op.execute(f"DELETE FROM roles WHERE id = '{ROLE_MARKETING}'::uuid")
    op.execute(f"DELETE FROM role_permissions WHERE permission_id = '{PERM_FEATURES_READ}'::uuid")
    op.execute(f"DELETE FROM permissions WHERE id = '{PERM_FEATURES_READ}'::uuid")


def downgrade() -> None:
    op.execute(
        f"INSERT INTO permissions (id, key, description) VALUES ('{PERM_FEATURES_READ}'::uuid, 'features.read', 'Read features') "
        "ON CONFLICT (key) DO NOTHING"
    )
    op.execute(
        f"INSERT INTO roles (id, name, description) VALUES ('{ROLE_MARKETING}'::uuid, 'MARKETING', 'Marketing') "
        "ON CONFLICT DO NOTHING"
    )
    for role_id in (ROLE_SUPER_ADMIN, ROLE_BUSINESS_OWNER, ROLE_SALESPERSON, ROLE_MARKETING):
        op.execute(
            f"INSERT INTO role_permissions (role_id, permission_id) VALUES ('{role_id}'::uuid, '{PERM_FEATURES_READ}'::uuid) "
            "ON CONFLICT DO NOTHING"
        )
    ids = ", ".join(f"'{permission_id}'::uuid" for _key, permission_id, _description in NEW_PERMISSIONS)
    op.execute(f"DELETE FROM role_permissions WHERE permission_id IN ({ids})")
    op.execute(f"DELETE FROM permissions WHERE id IN ({ids})")
    # Custom roles of a business cannot exist without company_id.
    op.execute("DELETE FROM roles WHERE company_id IS NOT NULL")
    op.drop_index("uq_roles_company_name", table_name="roles")
    op.drop_index("uq_roles_system_name", table_name="roles")
    op.create_unique_constraint("uq_roles_name", "roles", ["name"])
    op.drop_index("ix_roles_company_id", table_name="roles")
    op.drop_constraint("ck_roles_data_scope", "roles", type_="check")
    op.drop_column("roles", "data_scope")
    op.drop_column("roles", "company_id")
