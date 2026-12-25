# Done (React Native + FastAPI)

Speak or type a task, and Gemini turns it into a title, a description and a priority. This is the
rewrite of the Kotlin app. It has one server for login, sync and AI, and uses Supabase as the database.

- `mobile/`: the Android app (React Native with Expo)
- `backend/`: the server (FastAPI). It stores no API keys and needs no secret key.

**Status:** paused on 2026-12-26 at version 2.0.0. The phone uses the Kotlin app 1.5.0. This app needs
its server online before anyone can use it away from the developer's computer.

## Server

Copy `.env.example` to `.env` and fill it in. Then, in `backend/`:

    python -m venv .venv
    .venv/Scripts/pip install -r requirements-dev.txt
    .venv/Scripts/python -m pytest
    .venv/Scripts/python -m uvicorn app.main:create_app --factory --port 8000

The database table and rules are the same as in the Kotlin app (`supabase.sql` there).

## App

Copy `.env.example` to `.env` and fill it in. Then, in `mobile/`:

    npm install
    npm test
    npm run typecheck
    npx expo prebuild --platform android --clean --no-install
    android/gradlew -p android assembleRelease -PreactNativeArchitectures=arm64-v8a

- `DONE_TEST=1` builds a separate "Done Test" app. Google login doesn't work in it.
- `DONE_HTTP=1` allows a server without https, for testing only.
- The release key stays outside the project, in `Done-signing-key` in the user's home folder.
- Still to test: voice, Google login, profile photo, and the update notice.
