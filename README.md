<div align="center">

# Done

**Less AI. More engineering.**

An AI-assisted Android task manager that turns everyday language into actionable tasks.

React Native · FastAPI · PostgreSQL · Gemini

[Download / releases](https://github.com/Owais-AI-ML-Engineer/done-react-native-fastapi/releases) · [Architecture](#architecture) · [Run locally](#run-locally)

</div>

## The application

Speak or type what you need to do, in English, Hindi or a mixture of both. Done extracts task details, suggests priorities and reminders, and lets you review everything before saving.

<div align="center">
<img src="docs/images/app-tasks.png" width="29%" alt="Task list">
<img src="docs/images/app-create.png" width="29%" alt="Task editor">
<img src="docs/images/app-dashboard.png" width="29%" alt="Dashboard">
</div>

Manage tasks, recurring schedules, reminders, groups and priorities. Search existing tasks, review productivity insights and synchronize across devices with an optional account. Local storage keeps ordinary task management available offline.

## The engineering problem

My original approach relied on the LLM for too many operations. That introduced unnecessary inference requests, latency and cost for actions that ordinary software could perform reliably.

The redesign separates language understanding from execution.

**The LLM interprets. The user confirms. The application executes.**

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/readme-inference-dark.svg">
  <img src="docs/images/readme-inference-light.svg" alt="Voice or text is interpreted, reviewed and saved by deterministic code" width="100%">
</picture>

## Minimum sufficient intelligence

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/readme-intelligence-dark.svg">
  <img src="docs/images/readme-intelligence-light.svg" alt="A conceptual hierarchy of rules, classical ML, language models and agents" width="100%">
</picture>

I use the simplest sufficient technique rather than defaulting to AI. Classical ML and agents are part of this decision framework, not features currently implemented in Done.

| Deterministic software | Language model |
| --- | --- |
| Create, edit, complete and delete tasks | Interpret natural language and audio |
| Validate and persist data | Extract titles and descriptions |
| Synchronize and manage reminders | Suggest categories, groups and reminder details |
| Route models and handle failures | Identify possible additions to existing tasks |

Manual task operations do not require an LLM call. AI-assisted capture normally needs one successful inference; eligible failures may require additional attempts.

## Architecture

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/readme-system-dark.svg">
  <img src="docs/images/readme-system-light.svg" alt="Mobile client, modular FastAPI backend, PostgreSQL and Gemini" width="100%">
</picture>

### Modular monolith

The backend is a single deployable application with four feature modules:

```text
backend/app/
├── core/          Configuration, database, security
├── features/
│   ├── users/     Accounts and sessions
│   ├── tasks/     Task persistence and synchronization
│   ├── reminders/ Reminder data and rules
│   └── ai/        Gemini integration and validation
└── main.py        Application composition
```

I chose a modular monolith to maintain clear feature boundaries without the deployment and networking overhead of microservices. Related database operations can share transactions. The AI module has no tables of its own and is a candidate for independent scaling if required.

The mobile client maintains local SQLite data. Account synchronization uses incremental cursors and newer-change-wins conflict handling. The [architecture tests](backend/tests/test_app.py) help enforce module boundaries.

## Inference efficiency

The Gemini integration combines audio understanding and task extraction in a single inference request rather than requiring a separate transcription service.

| Technique | Engineering benefit |
| --- | --- |
| Rule-based task operations | Avoid inference for ordinary CRUD |
| Structured JSON responses | Predictable output and validation |
| Compact few-shot prompt | Concise instructions and examples |
| Stateless inference | No growing conversation history |
| Numbered task references | Less context than complete task records |
| Conditional transcript | No transcript output for typed input |
| Minimal thinking by default | Reduce unnecessary reasoning overhead |
| Local text parser | Non-LLM fallback for simple input |

Provider-reported token usage is visible in the application. These are design optimizations, not measured percentage savings. A remaining optimization is to narrow the open-task context, which currently supports up to 5,000 titles.

### Model routing

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/readme-routing-dark.svg">
  <img src="docs/images/readme-routing-light.svg" alt="Configured automatic model fallback order" width="100%">
</picture>

Routing is deterministic, with no separate LLM call to choose a model. Users can select a preferred model and configure multiple API keys. Each key/model pair is attempted at most once per request, and eligible failures trigger a 60-second cooldown. Invalid credentials are skipped.

Users bring their own Gemini API keys and can use available free-tier quotas where eligible, subject to provider terms and limits. Model names reflect source configuration rather than guaranteed availability.

[AI implementation](backend/app/features/ai/gemini.py) · [Prompt engineering](backend/app/features/ai/prompt.py) · [Local parser](mobile/src/logic/speechParser.ts)

## Technology stack

| Layer | Technology |
| --- | --- |
| Mobile | React Native, Expo, TypeScript |
| Native integration | Kotlin |
| API | Python, FastAPI, REST, HTTPX |
| AI | Google Gemini API |
| Local persistence | SQLite, Expo SecureStore |
| Server persistence | PostgreSQL, SQLAlchemy, Alembic |
| Validation | Pydantic |
| Security | Argon2, JWT, rotating refresh tokens, Fernet, Google authentication |
| Testing | pytest, Node.js test runner, TypeScript |
| Delivery | Docker, Docker Compose, GitHub Actions |

## Two editions

| | Full-stack edition | Native edition |
| --- | --- | --- |
| Client | React Native | Kotlin |
| Application backend | FastAPI | No separately hosted application backend |
| Purpose | Full-stack and LLM engineering | Personal Android use |
| AI connectivity | Cloud Gemini | Cloud AI requires internet |

This repository contains the full-stack edition. The separate native edition link will be added when confirmed.

## Deployment

Docker and Docker Compose are implemented. Public deployment is planned, with Vercel and container-compatible hosting under consideration.

| Stage | Approach |
| --- | --- |
| Current | Local containerized backend and PostgreSQL |
| Next | Hosted API, managed database, HTTPS and monitoring |
| Growth | Measure concurrency, latency and resource utilization |
| If justified | Replicas, load balancing, service extraction or Kubernetes |

Kubernetes is a future option, not a current dependency or a requirement triggered by a fixed user count.

## Run locally

**Backend**

Copy `backend/.env.example` to `backend/.env` and configure the required secrets.

```bash
cd backend
docker compose up --build
```

API documentation: `http://localhost:8000/docs`.

**Android client**

Install Node.js, Java and Android SDK. Copy `mobile/.env.example` to `mobile/.env` and set `EXPO_PUBLIC_API_URL` to the backend address.

```bash
cd mobile
npm ci
npm run android
```

For an Android emulator, the host is usually reachable at `10.0.2.2`. Public builds should use HTTPS. Add a Gemini key from [Google AI Studio](https://aistudio.google.com/apikey) in Settings.

<details>
<summary>Testing and development</summary>

Backend tests require installed Python dependencies and a dedicated PostgreSQL test database configured via `TEST_DATABASE_URL`.

```bash
cd backend
python -m pytest
```

```bash
cd mobile
npm test
npm run typecheck
```

[CI workflow](.github/workflows/tests.yml)

</details>

## Project purpose

Done is a hands-on learning project exploring how to build practical LLM applications with controlled inference, deterministic execution, modular architecture and a reliable mobile experience.

