"""Count new accounts, so that nobody can fill the database with them"""

import sqlalchemy as sa
from alembic import op

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "sign_ups",
        sa.Column("network", sa.String(64), primary_key=True),
        sa.Column("hour", sa.DateTime(timezone=True), primary_key=True),
        sa.Column("count", sa.Integer, nullable=False),
    )
    op.execute("ALTER TABLE sign_ups ENABLE ROW LEVEL SECURITY")


def downgrade() -> None:
    op.drop_table("sign_ups")
