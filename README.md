<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/hero-dark.svg">
  <img alt="Done: Remind me to wash my bike on Sunday at 3 becomes a task with a title, a group and a reminder" src="docs/images/hero-light.svg" width="100%">
</picture>

Done is a voice to-do app for Android. You speak in any language, Gemini writes the task, and you confirm it.

**I built the backend with Python and FastAPI**, as a modular monolith with PostgreSQL. The app is made with React Native.

<br>

[Architecture](#architecture) &nbsp;·&nbsp; [Why modular](#why-a-modular-monolith) &nbsp;·&nbsp; [How it works](#how-it-works) &nbsp;·&nbsp; [Tools and reasons](#tools-and-reasons) &nbsp;·&nbsp; [Use it](#use-it-in-this-order)

<br>

<p align="center">
  <img src="docs/images/app-tasks.png" width="28%" alt="Tasks for today">
  &nbsp;&nbsp;&nbsp;&nbsp;
  <img src="docs/images/app-create.png" width="28%" alt="Checking a new task before it is saved">
  &nbsp;&nbsp;&nbsp;&nbsp;
  <img src="docs/images/app-dashboard.png" width="28%" alt="Dashboard with the priority matrix">
</p>

<br>
<br>

## Architecture

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/architecture-dark.svg">
  <img alt="The phone app talks to one FastAPI server with the features users, tasks, ai and reminders. The server talks to PostgreSQL and the Gemini API." src="docs/images/architecture-light.svg" width="100%">
</picture>

Each feature has its own colour, here and in the next picture. An arrow inside the server means "uses".

The phone never talks to the database or to Gemini. Every request goes through the backend, which checks who is asking and what was sent.

<br>
<br>

## Why a modular monolith

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/modular-dark.svg">
  <img alt="Compared: a program without borders, a modular monolith and microservices" src="docs/images/modular-light.svg" width="100%">
</picture>

I wanted clear borders between the features without having to run many servers.

- **One program to run.** One developer can deploy, log and debug it.

- **One transaction.** A task and its reminder are saved together, or not at all.

- **Real borders.** A feature may use only the `service.py` and `schemas.py` of another, never its tables. [A test](backend/tests/test_app.py) fails if somebody breaks this rule.

- **Room to grow.** If one feature needs more power one day, it can move to a server of its own.

<br>

<details>
<summary>The folders</summary>

```
backend/app/
├── main.py            puts the features together
├── core/              settings, database, security, errors
└── features/
    ├── users/         accounts, sessions, API keys
    ├── tasks/         tasks and sync
    ├── reminders/     times of reminders
    └── ai/            speech and text to tasks (no tables)
```

</details>

<br>
<br>

## How it works

### 1. A request passes five stations

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/request-dark.svg">
  <img alt="Router, schema, service, repository, PostgreSQL" src="docs/images/request-light.svg" width="100%">
</picture>

Each file has one job, so a rule can change without touching the SQL, and the other way round. `ai` has no tables: it goes from the schema to Gemini.

<br>

### 2. Gemini fills in a form

Gemini has to answer with a fixed JSON schema, and the backend checks that answer again. If a model is busy or its answer can't be used, the next one is tried. Each key and model gets **at most one try**, so there are no endless retries.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/fallback-dark.svg">
  <img alt="Key 1: the first model is busy, the second one answers, the rest is not needed" src="docs/images/fallback-light.svg" width="100%">
</picture>

<br>

### 3. Phones stay in sync

The app works offline and sends its changes later. The backend gives every change a number, so a phone gets only what is new to it. If two phones change the same task, the newest change wins.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/sync-dark.svg">
  <img alt="Three steps: all are at 7, phone 1 and the server move to 8, phone 2 asks and moves to 8" src="docs/images/sync-light.svg" width="100%">
</picture>

<br>

### 4. Everything belongs to one user

```mermaid
erDiagram
    users ||--o{ tasks : has
    tasks ||--o| reminders : "rings with"
    users ||--o{ sessions : "is logged in on"
    users ||--o| api_keys : "keeps encrypted"
    users ||--o| sync_states : "counts changes in"
    users ||--o{ email_codes : "confirms with"
```

Deleting an account deletes all of its rows.

<br>
<br>

## Tools and reasons

| What | Tool | Why I chose it |
| :--- | :--- | :--- |
| Language | **Python 3.11** | The main language for AI work, and quick to read |
| API | **FastAPI**, REST with JSON | Waits for Gemini without blocking others, checks input by itself, and writes its own documentation |
| Database | **PostgreSQL** | Tasks, users and reminders are related. It has transactions, row locks for sync, and "insert or update if newer" in one step |
| AI | **Gemini API** with **httpx** | Understands speech and mixed languages in one call, and answers in a fixed form |
| App | **React Native**, Expo, TypeScript | The app part of the project, with a small Kotlin module for Android |

<br>

**Security**

| What | Tool | Why I chose it |
| :--- | :--- | :--- |
| Passwords | **Argon2** | Slow to guess, and can't be turned back |
| Login | **JWT** and refresh tokens | A short pass for one hour, and a long one that is replaced at every use |
| Saved API keys | **Fernet** encryption | The database alone can't reveal them |

<br>

<details>
<summary>More tools: data checks, database access, tests, Docker</summary>

| What | Tool | Why I chose it |
| :--- | :--- | :--- |
| Checking data | **Pydantic** | Wrong input is refused before it reaches a rule or a table |
| Database access | **SQLAlchemy 2** | Tables as typed Python classes, and values never become part of the SQL text |
| Database changes | **Alembic** | Every change of the tables is a file with a version |
| Tests | **pytest**, GitHub Actions | 72 backend and 43 app tests run on every push, against a real PostgreSQL |
| Packaging | **Docker Compose** | Server and database start with one command |

</details>

<details>
<summary>All API requests</summary>

| Request | What it does | Login |
| :--- | :--- | :---: |
| `POST /auth/signup` · `login` · `google` | Create an account or log in | |
| `POST /auth/code` · `confirm` · `reset` | Codes by email, new password | |
| `POST /auth/refresh` · `logout` | Renew or end a session | |
| `POST /tasks/sync` | Send changes and get what is new | yes |
| `GET /reminders` | The next reminders | yes |
| `POST /ai/tasks` | Speech or text to tasks, saves nothing | |
| `POST /ai/key` | Check a Gemini key | |
| `GET` `PUT /users/me/api-keys` | Load or save the encrypted keys | yes |
| `DELETE /users/me` | Delete the account | yes |
| `GET /health` | Is the server working? | |

</details>

<br>
<br>

## Use it, in this order

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/steps-dark.svg">
  <img alt="Start the server, build the app, add a Gemini key, speak, confirm" src="docs/images/steps-light.svg" width="100%">
</picture>

### 1. Start the server

In `backend/`, copy `.env.example` to `.env`, fill in the two secrets, and then:

    docker compose up --build

Every request can now be tried at `http://localhost:8000/docs`.

<details>
<summary>Without Docker, and running the tests</summary>

You need Python 3.11 and PostgreSQL. In `backend/`:

    python -m venv .venv
    .venv/Scripts/pip install -r requirements.txt
    .venv/Scripts/python -m alembic upgrade head
    .venv/Scripts/python -m uvicorn app.main:create_app --factory --port 8000

On Windows, `backend/start-backend.cmd` does this with a database of its own, for a phone connected with adb.

The tests need an empty database:

    TEST_DATABASE_URL=postgresql+psycopg://user:password@localhost/done_test .venv/Scripts/python -m pytest

</details>

<br>

### 2. Build the app

You need Node 24, Java 17 and the Android SDK. In `mobile/`, copy `.env.example` to `.env`, and then:

    npm install
    DONE_TEST=1 DONE_HTTP=1 npx expo prebuild --platform android --clean --no-install
    DONE_TEST=1 DONE_HTTP=1 android/gradlew -p android assembleRelease

<details>
<summary>Settings and tests of the app</summary>

- `EXPO_PUBLIC_API_URL` is the address of the server. `10.0.2.2` is this computer, seen from the emulator.
- `DONE_TEST=1` builds a separate test app, and `DONE_HTTP=1` allows a server without https. Leave both
  out for an app that others use, and put the server behind https.
- Google login appears only if `EXPO_PUBLIC_GOOGLE_CLIENT_ID` is set.
- Tests: `npm test` and `npm run typecheck`

</details>

<br>

### 3. Add a Gemini key

It is free at [Google AI Studio](https://aistudio.google.com/apikey). Enter it in the app under **Settings**.

<br>

### 4. Speak

Tap the microphone and say what you have to do: "Buy milk, call Dad, and remind me to pay the phone bill tomorrow at 9". One request can become several tasks.

<br>

### 5. Confirm

Check the task and save it. Slide it to the right when it's done, and pull the list down to search.

<br>

The pictures are drawn by [`docs/pictures.py`](docs/pictures.py).
