"""add_pgvector_embedding

Revision ID: 006
Revises: 005
Create Date: 2026-05-08 10:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
import pgvector.sqlalchemy


# revision identifiers, used by Alembic.
revision: str = '006'
down_revision: Union[str, None] = '005'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Create the pgvector extension if it doesn't exist
    op.execute('CREATE EXTENSION IF NOT EXISTS vector')
    
    # Add the embedding column
    op.add_column('ingredients', sa.Column('embedding', pgvector.sqlalchemy.Vector(dim=384), nullable=True))


def downgrade() -> None:
    op.drop_column('ingredients', 'embedding')
