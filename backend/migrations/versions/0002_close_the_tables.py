"""Close the tables to everybody but this server

Supabase opens the tables of its databases through an API of its own. With row level security and no
rules, that API shows nothing. The server owns the tables, so nothing changes for it.
"""

from alembic import op

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None

TABLES = ["users", "sessions", "email_codes", "api_keys", "tasks", "sync_states", "reminders", "alembic_version"]


def upgrade() -> None:
    for table in TABLES:
        op.execute(f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY")


def downgrade() -> None:
    for table in TABLES:
        op.execute(f"ALTER TABLE {table} DISABLE ROW LEVEL SECURITY")
