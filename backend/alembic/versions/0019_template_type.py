"""Template type such as General, Diwali, or Independence Day.

Revision ID: 0019_template_type
Revises: 0018_template_color
Create Date: 2026-11-30
"""

import sqlalchemy as sa
from alembic import op

revision = "0019_template_type"
down_revision = "0018_template_color"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "message_templates",
        sa.Column("template_type", sa.String(length=40), nullable=False, server_default="General"),
    )


def downgrade() -> None:
    op.drop_column("message_templates", "template_type")
