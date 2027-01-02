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
  <img alt="One request instead of four, and six ways to save tokens" src="docs/images/tokens-light.svg" width="100%">
</picture>

**Free to start.** Everybody uses their own Gemini key from the free tier, so there is no shared LLM bill.

**Works without AI too.** Without a key, a small parser on the phone makes the task.

<details>
<summary>All techniques, and where they are in the code</summary>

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

**Fallback** decides what happens if a model can't answer. Every key and model gets at most one try for each request, so there are no endless retries.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/fallback-dark.svg">
  <img alt="Key 1: the first model is busy, the second one answers, the rest is not needed. Below: what happens after each kind of problem" src="docs/images/fallback-light.svg" width="100%">
</picture>

**When a limit is reached**, Done tries the next model with the same key. If all models of that key are used up, it goes on with the next key. A model that is used up is left out for 60 seconds, so the next request loses no time.

**To add several keys**, open **Settings → Gemini API keys → Add API key**, and repeat it for each key. Done uses them from top to bottom. They are hidden on the screen and encrypted on the phone and on the server.

Google counts the limit for each project, not for each key. So a second key from the same Google project is a spare if the first one stops working, but it adds no extra requests.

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
  <img alt="The phone app talks to one FastAPI server with the features users, tasks, ai and reminders. The server talks to PostgreSQL and the Gemini API." src="docs/images/architecture-light.svg" width="100%">
</picture>

The phone never talks to the database or to Gemini. Everything goes through the backend, as JSON over a REST API.

Each part of the picture in detail:

<details>
<summary>Phone app: what its 27 MB consist of</summary>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/size-dark.svg">
  <img alt="What the 27 MB of the app consist of, and four ways to keep it small" src="docs/images/size-light.svg" width="100%">
</picture>

</details>

<details>
<summary>ai: from voice or text to a task</summary>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/ways-dark.svg">
  <img alt="Speech or text goes to the ai feature of the server, which asks Gemini once, and comes back as tasks to check" src="docs/images/ways-light.svg" width="100%">
</picture>

Gemini listens to the recording itself, so no separate speech-to-text service is needed.

</details>

<details>
<summary>tasks: from the phone into the database</summary>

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
<summary>PostgreSQL: the tables</summary>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/tables-dark.svg">
  <img alt="Tasks, sessions, API keys, sync states and email codes belong to one user, and reminders belong to a task" src="docs/images/tables-light.svg" width="100%">
</picture>

</details>

<details>
<summary>JSON: all requests of the API</summary>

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
  <img alt="Supabase offers login, API and database. In Done, login and API are my own FastAPI code, and the database is Supabase" src="docs/images/supabase-light.svg" width="100%">
</picture>

I built the login and the API myself, so that I control every rule. Online, Supabase hosts the PostgreSQL database, which is free to start with and needs no server of my own.

It is normal PostgreSQL, so Done can move to another host at any time. All tables are closed to the public API of Supabase, and only the backend can read them.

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

You need Docker. In `backend/`, copy `.env.example` to `.env`, fill in the two secrets, and then:

    docker compose up --build

Try every request at `http://localhost:8000/docs`.

<details>
<summary>Build the app</summary>

You need Node 24, Java 17 and the Android SDK. In `mobile/`, copy `.env.example` to `.env`, and then:

    npm install
    DONE_TEST=1 DONE_HTTP=1 npx expo prebuild --platform android --clean --no-install
    DONE_TEST=1 DONE_HTTP=1 android/gradlew -p android assembleRelease -PreactNativeArchitectures=arm64-v8a

- `EXPO_PUBLIC_API_URL` is the address of the server. `10.0.2.2` is this computer, seen from the emulator.
- `arm64-v8a` is for phones. The emulator needs `x86_64`.
- `DONE_TEST=1` builds a separate test app, and `DONE_HTTP=1` allows a server without https. Leave both out for an app that others use.
- Google login appears only if `EXPO_PUBLIC_GOOGLE_CLIENT_ID` is set.

Then add a free key from [Google AI Studio](https://aistudio.google.com/apikey) under **Settings**, tap the microphone and speak.

</details>

<details>
<summary>Run the tests, or the server without Docker</summary>

You need Python 3.11 and PostgreSQL. In `backend/`:

    python -m venv .venv
    .venv/Scripts/pip install -r requirements.txt
    .venv/Scripts/python -m alembic upgrade head
    .venv/Scripts/python -m uvicorn app.main:create_app --factory --port 8000

The backend tests need an empty database:

    TEST_DATABASE_URL=postgresql+psycopg://user:password@localhost/done_test .venv/Scripts/python -m pytest

The app tests, in `mobile/`: `npm test` and `npm run typecheck`

</details>
