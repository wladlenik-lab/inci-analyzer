"""Add email verification fields to users and create user_audit_logs table

Revision ID: 005
Revises: 004
Create Date: 2025-01-20 00:00:00.000000

Changes
-------
users table:
  + is_email_verified          BOOLEAN NOT NULL DEFAULT false
  + email_verification_token   VARCHAR(255) NULLABLE  (indexed)
  + email_verification_sent_at TIMESTAMPTZ NULLABLE

New table:
  + user_audit_logs — persistent audit trail for user-facing security events
    (complements the file-based AuditService logger for compliance / GDPR)
"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

revision = "005"
down_revision = "004"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # ── 1. Add email-verification columns to users ────────────────────────────
    op.add_column(
        "users",
        sa.Column(
            "is_email_verified",
            sa.Boolean(),
            server_default="false",
            nullable=False,
        ),
    )
    op.add_column(
        "users",
        sa.Column("email_verification_token", sa.String(255), nullable=True),
    )
    op.add_column(
        "users",
        sa.Column(
            "email_verification_sent_at", sa.DateTime(timezone=True), nullable=True
        ),
    )

    # Index for fast token look-ups on the verify-email endpoint
    op.create_index(
        "ix_users_email_verification_token",
        "users",
        ["email_verification_token"],
    )

    # ── 2. Create user_audit_logs table ───────────────────────────────────────
    op.create_table(
        "user_audit_logs",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("event_type", sa.String(100), nullable=False),
        sa.Column(
            "user_id",
            sa.Integer(),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("ip_address", sa.String(45), nullable=True),
        sa.Column("user_agent", sa.String(500), nullable=True),
        sa.Column("request_id", sa.String(36), nullable=True),
        sa.Column("details", JSONB(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
    )

    # Indexes for common queries (by event type, user, date)
    op.create_index("ix_user_audit_logs_event_type", "user_audit_logs", ["event_type"])
    op.create_index("ix_user_audit_logs_user_id", "user_audit_logs", ["user_id"])
    op.create_index("ix_user_audit_logs_created_at", "user_audit_logs", ["created_at"])


def downgrade() -> None:
    # ── 2. Drop user_audit_logs ───────────────────────────────────────────────
    op.drop_index("ix_user_audit_logs_created_at", table_name="user_audit_logs")
    op.drop_index("ix_user_audit_logs_user_id", table_name="user_audit_logs")
    op.drop_index("ix_user_audit_logs_event_type", table_name="user_audit_logs")
    op.drop_table("user_audit_logs")

    # ── 1. Remove email-verification columns from users ───────────────────────
    op.drop_index("ix_users_email_verification_token", table_name="users")
    op.drop_column("users", "email_verification_sent_at")
    op.drop_column("users", "email_verification_token")
    op.drop_column("users", "is_email_verified")
