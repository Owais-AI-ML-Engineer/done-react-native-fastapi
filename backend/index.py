"""Where Vercel finds the app. Docker and the tests use create_app directly."""

from app.main import create_app

app = create_app()
