<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/hero-dark.svg">
  <img alt="Done: Remind me to wash my bike on Sunday at 3 becomes a task with a title, a group and a reminder" src="docs/images/hero-light.svg" width="100%">
</picture>

**Done is an AI to-do app for Android.** Say or type what you have to do, in English, Hindi or a mix of both. Done turns it into a clear task, and you only confirm.

I made it for my own everyday use, with the help of a friend.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/screens-dark.svg">
  <img alt="Three pages of the app: the tasks of today, checking a new task before it is saved, and the dashboard" src="docs/images/screens-light.svg" width="100%">
</picture>

<br>
<br>

## Download

<a href="https://github.com/Owais-AI-ML-Engineer/done-react-native-fastapi/releases/latest/download/Done.apk">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/download-dark.svg">
    <img alt="Download Done for Android, 27 MB, for Android 8 or newer" src="docs/images/download-light.svg" width="100%">
  </picture>
</a>

Open the file on your phone to install it. The app tells you when there is a new version, and updates itself when you tap Update.

To turn your words into tasks, the AI needs your own Gemini key, which is free at [Google AI Studio](https://aistudio.google.com/apikey). Adding tasks by hand works without it.

<br>
<br>

## Tech stack

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/stack-dark.svg">
  <img alt="Front end: React Native, Expo, TypeScript. Back end: Python, FastAPI, Pydantic. Database: PostgreSQL. AI: Gemini API. Security: Argon2, JWT, Fernet. Quality: 120 tests, GitHub Actions, Docker" src="docs/images/stack-light.svg" width="100%">
</picture>

<br>
<br>

## Minimum sufficient intelligence

**Use the simplest thing that solves the problem, and an LLM only where nothing simpler works.**

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/ladder-dark.svg">
  <img alt="Rules and logic, classical ML, small LLM, AI agents. Done uses rules and a small LLM" src="docs/images/ladder-light.svg" width="100%">
</picture>

My first idea was to let the LLM handle everything, such as creating, changing and deleting tasks. That costs tokens for jobs that a few lines of code do better.

So the LLM has one job now: **understand what the user means.** It fills in a form, the user confirms it, and code does the rest.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/intent-dark.svg">
  <img alt="First idea: the LLM does all jobs. Now it only understands, and code saves, changes, deletes, reminds and searches" src="docs/images/intent-light.svg" width="100%">
</picture>

Saving, changing, deleting, reminding and searching use **no tokens**.

<br>
<br>

## Lower LLM cost

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/tokens-dark.svg">
  <img alt="One request instead of four, and six ways to save tokens. It is free to start and works without AI too" src="docs/images/tokens-light.svg" width="100%">
</picture>

<details>
<summary><picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/bar-code-dark.svg"><img alt="In the code: all techniques, and where they are" src="docs/images/bar-code-light.svg" width="94%" align="middle"></picture></summary>

| Technique | What it does | Where |
| :--- | :--- | :--- |
| Structured output | Gemini fills in a JSON schema, and the backend checks it again | [`gemini.py`](backend/app/features/ai/gemini.py) |
| Minimal thinking | `thinking_level` is `minimal`, and `medium` only for best accuracy | [`gemini.py`](backend/app/features/ai/gemini.py) |
| Short references | Open tasks are sent as "1. Wash Bike", and Gemini answers with the number | [`gemini.py`](backend/app/features/ai/gemini.py) |
| No history | Every request stands alone, and `store` is off | [`gemini.py`](backend/app/features/ai/gemini.py) |
| Few-shot examples | Short examples in the instruction, also in Hindi | [`prompt.py`](backend/app/features/ai/prompt.py) |
| Parser without AI | Typed text still becomes a task without a key, or if Gemini fails | [`speechParser.ts`](mobile/src/logic/speechParser.ts) |
| Small recordings | AAC, 16 kHz, one channel, 32 kbit/s: a quick upload, but not fewer tokens | [`voice.ts`](mobile/src/voice.ts) |

</details>

<br>
<br>

## Model routing and fallback

**Routing** decides which model is asked first, with simple rules instead of another AI request.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/routing-dark.svg">
  <img alt="Automatic starts with the fastest model, and low latency means minimal thinking" src="docs/images/routing-light.svg" width="100%">
</picture>

<br>

**Fallback** decides what happens if a model can't answer or its limit is reached. Done switches by itself, first to the next model, then to the next key.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/fallback-dark.svg">
  <img alt="Key 1 has reached the limit of all three models, so Key 2 answers. Below: what happens after each kind of problem" src="docs/images/fallback-light.svg" width="100%">
</picture>

<br>

**Several keys** are added in the app, in four steps.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/keys-dark.svg">
  <img alt="Open Settings, tap Gemini API keys, tap Add API key, then paste and save, once for each key. Done uses the keys from top to bottom. They are hidden and encrypted. Google counts one limit for each project, so a second key of the same project is only a spare." src="docs/images/keys-light.svg" width="100%">
</picture>

<br>
<br>

## Why a modular monolith

**It keeps the features apart like microservices, and stays as easy to run as one program.**

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/modular-dark.svg">
  <img alt="A simple monolith has no clear borders, microservices are harder to run, and a modular monolith gives Done all four things it needs" src="docs/images/modular-light.svg" width="100%">
</picture>

A task and its reminder are saved together, or not at all. A feature never touches the tables of another one, and [a test](backend/tests/test_app.py) fails if somebody breaks this rule.

<br>
<br>

## Architecture

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/architecture-dark.svg">
  <img alt="The phone app talks to one FastAPI server with the features users, tasks, ai and reminders. The server talks to PostgreSQL and the Gemini API. The phone never does, it only talks to the server." src="docs/images/architecture-light.svg" width="100%">
</picture>

<details>
<summary><picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/bar-phone-dark.svg"><img alt="Phone app: what its 27 MB consist of" src="docs/images/bar-phone-light.svg" width="94%" align="middle"></picture></summary>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/size-dark.svg">
  <img alt="What the 27 MB of the app consist of, and four ways to keep it small" src="docs/images/size-light.svg" width="100%">
</picture>

</details>

<details>
<summary><picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/bar-ai-dark.svg"><img alt="ai: from voice or text to a task" src="docs/images/bar-ai-light.svg" width="94%" align="middle"></picture></summary>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/ways-dark.svg">
  <img alt="Speech or text goes to the ai feature of the server, which asks Gemini once, and comes back as tasks to check" src="docs/images/ways-light.svg" width="100%">
</picture>

Gemini listens to the recording itself, so no separate speech-to-text service is needed.

</details>

<details>
<summary><picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/bar-tasks-dark.svg"><img alt="tasks: from the phone into the database" src="docs/images/bar-tasks-light.svg" width="94%" align="middle"></picture></summary>

When you save a task, it goes through four layers. Every feature is built like this.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/request-dark.svg">
  <img alt="One task on its way through router, schema, service and repository to PostgreSQL" src="docs/images/request-light.svg" width="100%">
</picture>

**Several phones in sync**

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/sync-dark.svg">
  <img alt="Three steps: all are at 7, phone 1 and the server move to 8, phone 2 asks and moves to 8" src="docs/images/sync-light.svg" width="100%">
</picture>

The app works offline and sends its changes later. If two phones change the same task, the newest change wins.

</details>

<details>
<summary><picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/bar-postgres-dark.svg"><img alt="PostgreSQL: the tables" src="docs/images/bar-postgres-light.svg" width="94%" align="middle"></picture></summary>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/tables-dark.svg">
  <img alt="Tasks, sessions, API keys, sync states and email codes belong to one user, and reminders belong to a task" src="docs/images/tables-light.svg" width="100%">
</picture>

</details>

<details>
<summary><picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/bar-json-dark.svg"><img alt="JSON: all requests of the API" src="docs/images/bar-json-light.svg" width="94%" align="middle"></picture></summary>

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

## Why Supabase

**Supabase can handle login, API and database. Done uses it only for the database.**

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/supabase-dark.svg">
  <img alt="Supabase offers login, API and database. In Done, login and API are my own FastAPI code, and the database is Supabase. The reasons: my own rules, free to start, easy to move, closed tables" src="docs/images/supabase-light.svg" width="100%">
</picture>

<br>
<br>

## Deployment

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/roadmap-dark.svg">
  <img alt="The server is online on Vercel, Docker runs it on any computer, and Kubernetes follows from about 10,000 users a day" src="docs/images/roadmap-light.svg" width="100%">
</picture>

The server runs on Vercel, in Mumbai, close to its database. That should be enough for the first few thousand users. Kubernetes only makes sense when this is no longer enough. The 10,000 is an estimate, and measurements will decide.

<br>
<br>

## Run it

<p>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/bar-need-dark.svg">
  <img alt="You need Docker, and your two secrets in backend/.env, a copy of .env.example" src="docs/images/bar-need-light.svg" width="100%">
</picture>
</p>

    docker compose up --build

<p>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/bar-try-dark.svg">
  <img alt="Try every request at http://localhost:8000/docs" src="docs/images/bar-try-light.svg" width="100%">
</picture>
</p>

<details>
<summary><picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/bar-build-dark.svg"><img alt="Build the app: for a phone or the emulator" src="docs/images/bar-build-light.svg" width="94%" align="middle"></picture></summary>

You need Node 24, Java 17 and the Android SDK. In `mobile/`, copy `.env.example` to `.env`, and then:

    npm install
    DONE_TEST=1 DONE_HTTP=1 npx expo prebuild --platform android --clean --no-install
    DONE_TEST=1 DONE_HTTP=1 android/gradlew -p android assembleRelease -PreactNativeArchitectures=arm64-v8a

| Setting | What it does |
| :--- | :--- |
| `EXPO_PUBLIC_API_URL` | The address of the server. `10.0.2.2` is this computer, seen from the emulator |
| `arm64-v8a` | For phones. The emulator needs `x86_64` |
| `DONE_TEST=1` | Builds a separate test app. Leave it out for an app that others use |
| `DONE_HTTP=1` | Allows a server without https. Leave it out for an app that others use |
| `EXPO_PUBLIC_GOOGLE_CLIENT_ID` | Shows the Google login |

Then add a free key from [Google AI Studio](https://aistudio.google.com/apikey) under **Settings**, tap the microphone and speak.

</details>

<details>
<summary><picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/bar-tests-dark.svg"><img alt="Without Docker: run the tests or the server" src="docs/images/bar-tests-light.svg" width="94%" align="middle"></picture></summary>

You need Python 3.11 and PostgreSQL. In `backend/`:

    python -m venv .venv
    .venv/Scripts/pip install -r requirements.txt
    .venv/Scripts/python -m alembic upgrade head
    .venv/Scripts/python -m uvicorn app.main:create_app --factory --port 8000

The backend tests need an empty database:

    TEST_DATABASE_URL=postgresql+psycopg://user:password@localhost/done_test .venv/Scripts/python -m pytest

The app tests, in `mobile/`: `npm test` and `npm run typecheck`

</details>
