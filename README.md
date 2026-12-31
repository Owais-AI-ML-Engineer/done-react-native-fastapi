# Done: say it, and it becomes a task

Speak or type what you have to do. Gemini writes the task: a short title, points, a priority, a group,
how often it repeats and when to remind you. You only confirm it.

- **`mobile/`**: the Android app, in React Native (Expo) and TypeScript
- **`backend/`**: the server, in Python with FastAPI and PostgreSQL

## What it does

- One request can become several tasks, or be added to a task that you already have
- Routine (every day, every week, or on a weekday) and one-off tasks, never mixed
- Reminders with "Complete" and "In 1 hour"
- Slide a task to the right to complete it, with undo
- A search that appears when the list is pulled down
- Groups, a priority matrix, a dashboard, and a history calendar for every routine
- Works offline: changes are synced later, and recordings wait until there is internet
- Several accounts, each with its own tasks, API keys, name and photo
- Save all tasks in one file and bring them back

## How it is built

```mermaid
flowchart LR
    app["Android app<br/>React Native"] -- "HTTPS, JSON" --> core
    subgraph server["One FastAPI server"]
        core["core<br/>config, database, security, middleware"] --> users & tasks & reminders & ai
        tasks --> users
        tasks --> reminders
        ai --> tasks & reminders
    end
    users & tasks & reminders --> db[(PostgreSQL)]
    ai --> gemini["Gemini API"]
```

The backend is a **modular monolith**: one server and one database, but every feature keeps to itself.

```
backend/app/
├── main.py            puts the features together
├── core/              what all features share
└── features/
    ├── users/         accounts, sessions, API keys
    ├── tasks/         tasks and sync
    ├── reminders/     times of reminders
    └── ai/            speech and text to tasks (no tables)
```

In a feature, `router.py` handles requests, `schemas.py` checks data, `service.py` has the rules,
`repository.py` talks to the database and `models.py` describes its tables. Features use only the
`service.py` and `schemas.py` of each other, never the tables, so one of them could later become a server
of its own. A test checks this.

**Who does what:** `backend/` has accounts, the database, sync, encryption and every call to Gemini.
`mobile/` has the screens, and what must also work without internet: a copy of the tasks on the phone,
the microphone, and the ringing of reminders. It talks to the backend only through `src/logic/api.ts`.

**Sync:** the phone sends only what changed and gets only what is new since its last visit. Of two
changes to the same task, the newest wins. Deleted tasks are remembered, so that they don't come back.

**Security:** passwords are hashed with Argon2, saved API keys are encrypted, refresh tokens work once
and are stored only as hashes, and too many wrong passwords lock the login for a while.

## Run the server

With Docker, in `backend/`: copy `.env.example` to `.env`, fill it in, and then

    docker compose up --build

Without Docker you need Python 3.11 and PostgreSQL. In `backend/`:

    python -m venv .venv
    .venv/Scripts/pip install -r requirements.txt
    .venv/Scripts/python -m alembic upgrade head
    .venv/Scripts/python -m uvicorn app.main:create_app --factory --port 8000

On Windows, `backend/start-backend.cmd` does this with a database of its own, for a phone connected with adb.

All requests can be tried at `http://localhost:8000/docs`. The tests need an empty database:

    TEST_DATABASE_URL=postgresql+psycopg://user:password@localhost/done_test .venv/Scripts/python -m pytest

## Run the app

You need Node 24, Java 17 and the Android SDK. Copy `.env.example` to `.env`. Then, in `mobile/`:

    npm install
    npm test
    npm run typecheck
    DONE_TEST=1 DONE_HTTP=1 npx expo prebuild --platform android --clean --no-install
    DONE_TEST=1 DONE_HTTP=1 android/gradlew -p android assembleRelease

- `EXPO_PUBLIC_API_URL` is the address of the server. `10.0.2.2` is this computer, seen from the emulator.
- `DONE_TEST=1` builds a separate test app, and `DONE_HTTP=1` allows a server without https. Leave both
  out for an app that others use, and put the server behind https.
- The app needs a Gemini API key, which you enter in Settings. It is free at
  [Google AI Studio](https://aistudio.google.com/apikey).
- Google login appears only if `EXPO_PUBLIC_GOOGLE_CLIENT_ID` is set.
