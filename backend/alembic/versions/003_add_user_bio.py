"""Add users.bio

Revision ID: 003
Revises: 002
Create Date: 2026-11-19 14:05:00.000000

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = '003'
down_revision: Union[str, None] = '002'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('users', sa.Column('bio', sa.String(1000), nullable=True))


def downgrade() -> None:
    op.drop_column('users', 'bio')
