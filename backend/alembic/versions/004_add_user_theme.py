"""Add users.theme

Revision ID: 004
Revises: 003
Create Date: 2026-11-19 14:30:00.000000

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = '004'
down_revision: Union[str, None] = '003'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        'users',
        sa.Column('theme', sa.String(10), nullable=False, server_default='system'),
    )


def downgrade() -> None:
    op.drop_column('users', 'theme')
