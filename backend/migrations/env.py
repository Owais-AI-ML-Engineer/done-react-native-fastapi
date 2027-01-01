from alembic import context

from app.core.config import Settings
from app.core.database import Base, make_sessions
from app.features.reminders import models as reminders  # noqa: F401
from app.features.tasks import models as tasks  # noqa: F401
from app.features.users import models as users  # noqa: F401

# The tests give their own database.
url = context.config.attributes.get("url")
if not url:
    settings = Settings()
    url = settings.database_url_unpooled or settings.database_url
engine = make_sessions(url).kw["bind"]
with engine.connect() as connection:
    context.configure(connection=connection, target_metadata=Base.metadata)
    with context.begin_transaction():
        context.run_migrations()
engine.dispose()
