"""Add profile and cosmetic bag models

Revision ID: 002
Revises: 001
Create Date: 2026-05-02 12:00:00.000000

"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision = '002'
down_revision = '001'
branch_labels = None
depends_on = None

def upgrade():
    # Update user_profiles
    op.add_column('user_profiles', sa.Column('first_name', sa.String(length=255), nullable=True))
    op.add_column('user_profiles', sa.Column('last_name', sa.String(length=255), nullable=True))
    op.add_column('user_profiles', sa.Column('age', sa.Integer(), nullable=True))
    op.add_column('user_profiles', sa.Column('gender', sa.String(length=50), nullable=True))
    op.add_column('user_profiles', sa.Column('allergies', postgresql.JSONB(astext_type=sa.Text()), nullable=True))
    op.add_column('user_profiles', sa.Column('hair_type', sa.String(length=100), nullable=True))
    op.add_column('user_profiles', sa.Column('hair_concerns', postgresql.JSONB(astext_type=sa.Text()), nullable=True))
    op.add_column('user_profiles', sa.Column('theme', sa.String(length=20), nullable=True, server_default='system'))
    op.add_column('user_profiles', sa.Column('notifications_enabled', sa.Boolean(), nullable=True, server_default='true'))

    # CosmeticProduct
    op.create_table('cosmetic_products',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('user_id', sa.Integer(), nullable=False),
        sa.Column('analysis_id', sa.Integer(), nullable=True),
        sa.Column('name', sa.String(length=255), nullable=False),
        sa.Column('brand', sa.String(length=255), nullable=True),
        sa.Column('category', sa.Enum('face_care', 'hair_care', 'body_care', name='productcategory'), nullable=True),
        sa.Column('inci_text', sa.Text(), nullable=True),
        sa.Column('notes', sa.Text(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(['analysis_id'], ['analyses.id'], ondelete='SET NULL'),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id')
    )
    op.create_index(op.f('ix_cosmetic_products_id'), 'cosmetic_products', ['id'], unique=False)
    op.create_index(op.f('ix_cosmetic_products_user_id'), 'cosmetic_products', ['user_id'], unique=False)

    # RoutineType enum
    routine_type = postgresql.ENUM('morning', 'evening', 'other', name='routinetype')
    routine_type.create(op.get_bind(), checkfirst=True)

    # Routine
    op.create_table('routines',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('user_id', sa.Integer(), nullable=False),
        sa.Column('name', sa.String(length=255), nullable=False),
        sa.Column('routine_type', routine_type, nullable=True),
        sa.Column('notes', sa.Text(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id')
    )
    op.create_index(op.f('ix_routines_id'), 'routines', ['id'], unique=False)
    op.create_index(op.f('ix_routines_user_id'), 'routines', ['user_id'], unique=False)

    # RoutineProduct
    op.create_table('routine_products',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('routine_id', sa.Integer(), nullable=False),
        sa.Column('cosmetic_product_id', sa.Integer(), nullable=False),
        sa.Column('step_order', sa.Integer(), nullable=False),
        sa.ForeignKeyConstraint(['cosmetic_product_id'], ['cosmetic_products.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['routine_id'], ['routines.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id')
    )
    op.create_index(op.f('ix_routine_products_id'), 'routine_products', ['id'], unique=False)
    op.create_index(op.f('ix_routine_products_routine_id'), 'routine_products', ['routine_id'], unique=False)

    # RoutineTemplate
    op.create_table('routine_templates',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('name', sa.String(length=255), nullable=False),
        sa.Column('description', sa.Text(), nullable=True),
        sa.Column('target_skin_type', sa.Enum('oily', 'dry', 'sensitive', 'combination', 'normal', 'hair_dry', 'hair_oily', 'hair_damaged', 'hair_normal', name='skintype'), nullable=True),
        sa.Column('target_concerns', postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column('steps', postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('is_active', sa.Boolean(), nullable=True),
        sa.PrimaryKeyConstraint('id')
    )
    op.create_index(op.f('ix_routine_templates_id'), 'routine_templates', ['id'], unique=False)

def downgrade():
    op.drop_index(op.f('ix_routine_templates_id'), table_name='routine_templates')
    op.drop_table('routine_templates')
    
    op.drop_index(op.f('ix_routine_products_routine_id'), table_name='routine_products')
    op.drop_index(op.f('ix_routine_products_id'), table_name='routine_products')
    op.drop_table('routine_products')
    
    op.drop_index(op.f('ix_routines_user_id'), table_name='routines')
    op.drop_index(op.f('ix_routines_id'), table_name='routines')
    op.drop_table('routines')
    
    op.execute("DROP TYPE IF EXISTS routinetype")
    
    op.drop_index(op.f('ix_cosmetic_products_user_id'), table_name='cosmetic_products')
    op.drop_index(op.f('ix_cosmetic_products_id'), table_name='cosmetic_products')
    op.drop_table('cosmetic_products')
    
    op.drop_column('user_profiles', 'notifications_enabled')
    op.drop_column('user_profiles', 'theme')
    op.drop_column('user_profiles', 'hair_concerns')
    op.drop_column('user_profiles', 'hair_type')
    op.drop_column('user_profiles', 'allergies')
    op.drop_column('user_profiles', 'gender')
    op.add_column('user_profiles', sa.Column('age', sa.Integer(), nullable=True))
    op.drop_column('user_profiles', 'last_name')
    op.drop_column('user_profiles', 'first_name')