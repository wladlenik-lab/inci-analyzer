"""Add admin audit logs and premium/moderation fields to users

Revision ID: 004
Revises: 003
Create Date: 2025-01-05 00:00:00.000000
"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

revision = "004"
down_revision = "003"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # --- Add fields to users ---
    op.add_column(
        "users",
        sa.Column("premium_starts_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "users", sa.Column("premium_ends_at", sa.DateTime(timezone=True), nullable=True)
    )
    op.add_column("users", sa.Column("premium_source", sa.String(50), nullable=True))
    op.add_column(
        "users", sa.Column("premium_granted_by", sa.String(64), nullable=True)
    )
    op.add_column(
        "users",
        sa.Column("is_blocked", sa.Boolean(), server_default="false", nullable=False),
    )
    op.add_column(
        "users", sa.Column("blocked_at", sa.DateTime(timezone=True), nullable=True)
    )
    op.add_column("users", sa.Column("blocked_reason", sa.Text(), nullable=True))
    op.add_column(
        "users", sa.Column("last_active", sa.DateTime(timezone=True), nullable=True)
    )
    op.create_index("ix_users_last_active", "users", ["last_active"])

    # --- Create admin_audit_logs table ---
    op.create_table(
        "admin_audit_logs",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("admin_jti", sa.String(64), nullable=False),
        sa.Column("action", sa.String(100), nullable=False),
        sa.Column(
            "target_user_id",
            sa.Integer(),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("old_value", JSONB(), nullable=True),
        sa.Column("new_value", JSONB(), nullable=True),
        sa.Column("reason", sa.Text(), nullable=True),
        sa.Column("ip_address", sa.String(45), nullable=True),
        sa.Column("user_agent", sa.String(500), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
        ),
    )
    op.create_index("ix_admin_audit_logs_admin_jti", "admin_audit_logs", ["admin_jti"])
    op.create_index("ix_admin_audit_logs_action", "admin_audit_logs", ["action"])
    op.create_index(
        "ix_admin_audit_logs_created_at", "admin_audit_logs", ["created_at"]
    )
    op.create_index(
        "ix_admin_audit_logs_target_user_id", "admin_audit_logs", ["target_user_id"]
    )


def downgrade() -> None:
    op.drop_index("ix_admin_audit_logs_target_user_id", table_name="admin_audit_logs")
    op.drop_index("ix_admin_audit_logs_created_at", table_name="admin_audit_logs")
    op.drop_index("ix_admin_audit_logs_action", table_name="admin_audit_logs")
    op.drop_index("ix_admin_audit_logs_admin_jti", table_name="admin_audit_logs")
    op.drop_table("admin_audit_logs")
    op.drop_index("ix_users_last_active", table_name="users")
    op.drop_column("users", "last_active")
    op.drop_column("users", "blocked_reason")
    op.drop_column("users", "blocked_at")
    op.drop_column("users", "is_blocked")
    op.drop_column("users", "premium_granted_by")
    op.drop_column("users", "premium_source")
    op.drop_column("users", "premium_ends_at")
    op.drop_column("users", "premium_starts_at")
