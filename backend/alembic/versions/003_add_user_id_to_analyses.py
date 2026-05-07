"""Add user_id to analyses table for IDOR prevention

FIX #36: Every analysis is now linked to its owner.
Existing anonymous rows receive user_id = NULL (preserved for audit purposes).
New analyses always store the authenticated user_id.

Revision ID: 003
Revises: 002
Create Date: 2026-06-01 00:00:00.000000
"""

import sqlalchemy as sa
from alembic import op

revision = "003"
down_revision = "002"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Add nullable user_id column with FK to users.id
    # ON DELETE SET NULL: if the user is deleted, their analyses are kept
    # but the link is nullified (preserving historical data).
    op.add_column(
        "analyses",
        sa.Column(
            "user_id",
            sa.Integer(),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
    )
    # Index for fast per-user analysis lookups
    op.create_index(
        "ix_analyses_user_id",
        "analyses",
        ["user_id"],
    )


def downgrade() -> None:
    op.drop_index("ix_analyses_user_id", table_name="analyses")
    op.drop_column("analyses", "user_id")
