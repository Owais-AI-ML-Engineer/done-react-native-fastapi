# Done

**An AI-assisted Android task manager built around Minimum Sufficient Intelligence.**

Capture tasks in natural language, organize priorities, set reminders and manage your day. Speak or type in English, Hindi or a mixture of both, review the suggested tasks, and confirm before saving.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/hero-dark.svg">
  <img src="docs/images/hero-light.svg" alt="Natural language becomes a structured task" width="100%">
</picture>

[Download / releases](https://github.com/Owais-AI-ML-Engineer/done-react-native-fastapi/releases) · [Architecture](#architecture) · [Engineering decisions](#minimum-sufficient-intelligence) · [Getting started](#getting-started)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/screens-dark.svg">
  <img src="docs/images/screens-light.svg" alt="Task list, task confirmation and dashboard" width="100%">
</picture>

## What Done does

- Voice and text capture, including multiple tasks in one request.
- Suggested titles, descriptions, categories, groups, priorities and reminders.
- Recurring tasks, task completion, search and productivity insights.
- Suggestions to extend existing tasks instead of creating unnecessary duplicates.
- Local task storage, offline workflows and optional account synchronization.
- Configurable Gemini models and user-provided API keys.

## Minimum Sufficient Intelligence

**The LLM interprets. The application executes. The user remains in control.**

My initial approach relied heavily on LLM calls for task operations. I redesigned the application to keep predictable operations in deterministic code and reserve model inference for natural-language understanding.

```mermaid
flowchart LR
    A["Rules & logic"] --> B["Classical ML"]
    B --> C["Smaller LLMs"]
    C --> D["Larger LLMs"]
    D --> E["AI agents"]
```

*Conceptual decision ladder: start with the simplest sufficient approach and increase complexity only when justified. Done currently uses rules and LLMs; classical ML and autonomous agents are not claimed as implemented.*

| Responsibility | Implementation |
| --- | --- |
| Interpret ambiguous language and extract task details | Gemini |
| Parse simple structured text when AI is unavailable | Local rule-based parser |
| Validate suggestions and resolve task references | Application logic |
| Confirm, create, edit, delete and complete tasks | User interface and deterministic logic |
| Persist data, synchronize and schedule reminders | Application and database logic |
| Choose models and handle eligible failures | Rule-based routing |

```mermaid
flowchart TD
    A["User input"] --> B{"Capture method"}
    B -->|Manual entry| D["Task editor"]
    B -->|AI-assisted text or audio| C["Gemini: structured suggestions"]
    C --> D
    B -->|Local text fallback| F["Rule-based parser"]
    F --> D
    D --> E{"User confirms?"}
    E -->|Yes| G["Save using application logic"]
    E -->|No| H["Edit or discard"]
```

## Architecture

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/architecture-dark.svg">
  <img src="docs/images/architecture-light.svg" alt="React Native client, FastAPI modules, PostgreSQL and Gemini" width="100%">
</picture>

The Android client uses React Native, TypeScript and Expo, with a small native Kotlin integration. FastAPI exposes REST endpoints and integrates with PostgreSQL and Gemini. The client maintains local SQLite data.

### Why a modular monolith?

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/modular-dark.svg">
  <img src="docs/images/modular-light.svg" alt="Comparison of monolithic, modular monolithic and microservice architectures" width="100%">
</picture>

A single deployable backend keeps operations simple for a solo developer, while feature boundaries separate responsibilities. Related task and reminder changes can share a database transaction without distributed coordination.

| Module | Responsibility |
| --- | --- |
| Users | Accounts, sessions and encrypted API-key synchronization |
| Tasks | Task persistence and synchronization |
| Reminders | Reminder data and scheduling rules |
| AI | Natural-language interpretation and model integration |

The [architecture tests](backend/tests/test_app.py) help enforce module boundaries. If independent scaling becomes necessary, the stateless AI integration is a candidate for extraction.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/request-dark.svg">
  <img src="docs/images/request-light.svg" alt="Router, schema, service, repository and database request flow" width="100%">
</picture>

## LLM engineering

### One inference request, multiple outputs

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/ways-dark.svg">
  <img src="docs/images/ways-light.svg" alt="Audio or text becomes structured task suggestions" width="100%">
</picture>

Gemini can interpret audio directly, avoiding a separate transcription API call in the Gemini capture path. It returns structured task suggestions rather than executing database operations. The backend validates the response, and the user reviews the result before saving.

### Model routing and fallback

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/routing-dark.svg">
  <img src="docs/images/routing-light.svg" alt="Rule-based model selection and thinking settings" width="100%">
</picture>

The default model order configured in the code is:

```mermaid
flowchart LR
    A["Gemini 3.5 Flash-Lite"] -->|Eligible failure| B["Gemini 3.6 Flash"]
    B -->|Eligible failure| C["Gemini 3.1 Flash-Lite"]
```

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/fallback-dark.svg">
  <img src="docs/images/fallback-light.svg" alt="Bounded model and API key fallback" width="100%">
</picture>

Users can select a model or use automatic routing. Each key/model pair is attempted at most once per request; eligible transient failures trigger a 60-second cooldown for that pair. Invalid credentials are skipped, and successful responses stop the fallback sequence. Model identifiers reflect the source configuration, not a guarantee of provider availability.

### Token and cost optimization

| Technique | Benefit |
| --- | --- |
| Deterministic task operations | No inference needed for ordinary CRUD |
| Combined audio interpretation and extraction | Avoids a separate transcription request |
| Structured JSON output | Predictable, machine-readable responses |
| Compact few-shot instructions | Communicates behavior with examples |
| Stateless requests | Avoids sending a growing chat history |
| Numbered task references | Avoids sending full task records |
| Conditional transcript output | Omits transcription for typed input |
| Minimal thinking by default | Limits reasoning overhead where supported |
| Local parser | Provides a non-LLM fallback for simple text |

```mermaid
flowchart LR
    A["Manual create / edit / delete"] --> B["0 LLM calls"]
    C["AI-assisted capture"] --> D["1 successful inference in the normal path"]
    D --> E["Additional attempts only when needed"]
```

*Call counts describe the design, not measured cost savings. Fallbacks can increase usage.*

The application displays provider-reported token usage and successful response counts. Users bring their own Gemini API keys and may use available free-tier quotas, subject to provider eligibility, limits and terms. Multiple keys support legitimate credential management and resilience, not quota circumvention.

**Further optimization:** narrow the open-task context before inference as task collections grow. Current code sends compact titles but can include up to 5,000 open tasks.

Source: [Gemini integration](backend/app/features/ai/gemini.py) · [Prompt](backend/app/features/ai/prompt.py) · [Local parser](mobile/src/logic/speechParser.ts)

## Data and reliability

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/sync-dark.svg">
  <img src="docs/images/sync-light.svg" alt="Incremental synchronization between devices and server" width="100%">
</picture>

Local storage supports offline task workflows. The server uses a synchronization cursor to return incremental changes, with newer task changes winning conflicts.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/tables-dark.svg">
  <img src="docs/images/tables-light.svg" alt="Relationships between users, tasks, reminders and account data" width="100%">
</picture>

Security mechanisms include Argon2 password hashing, JWT access tokens, rotating refresh tokens, Fernet encryption for synchronized API keys and schema validation. These are implemented safeguards, not a claim of a completed security audit.

## Technology stack

| Layer | Technologies | Why |
| --- | --- | --- |
| Mobile | React Native, Expo, TypeScript | Cross-platform application development |
| Android integration | Kotlin | Native device capabilities |
| Backend | Python, FastAPI, Uvicorn | Typed REST APIs and asynchronous AI requests |
| AI | Gemini API, HTTPX | Multimodal interpretation and structured output |
| Local data | SQLite, Expo SecureStore | Local persistence and protected credentials |
| Server data | PostgreSQL, SQLAlchemy, Alembic | Relational data, transactions and migrations |
| Validation | Pydantic | Explicit request and response contracts |
| Security | Argon2, JWT, Fernet, Google authentication | Account and credential protection |
| Testing | pytest, Node.js test runner, TypeScript | Automated checks |
| Delivery | Docker, Docker Compose, GitHub Actions | Reproducible development and CI |

## Two editions

| | This repository | Native Kotlin edition |
| --- | --- | --- |
| Client | React Native / Expo | Native Android |
| Application backend | Python / FastAPI | No separately hosted application backend |
| Primary goal | Full-stack LLM engineering and learning | Personal on-device task management |
| AI | Cloud Gemini | Cloud AI requires connectivity |

The native edition is a separate implementation intended for personal use. Its repository link and release details will be added once confirmed.

## Deployment and scalability

Docker and Docker Compose are already included. Public backend deployment is planned; Vercel is being considered alongside container-compatible hosting.

```mermaid
flowchart LR
    A["Local Docker"] --> B["Hosted API + PostgreSQL"]
    B --> C["Measure traffic and latency"]
    C --> D["Replicas / load balancing if needed"]
    D --> E["Evaluate Kubernetes or service extraction"]
```

Scaling decisions will be based on measured concurrency, latency, resource utilization and reliability requirements, not an arbitrary registered-user threshold. Kubernetes is a future option, not a current dependency.

## Getting started

### 1. Start the backend

Copy `backend/.env.example` to `backend/.env` and configure the required secrets.

```bash
cd backend
docker compose up --build
```

API documentation: `http://localhost:8000/docs`.

### 2. Run the Android app

Install Node.js, Java and the Android SDK. Copy `mobile/.env.example` to `mobile/.env` and configure `EXPO_PUBLIC_API_URL` to point to your backend.

```bash
cd mobile
npm ci
npm run android
```

For the Android emulator, the host machine is usually reachable at `10.0.2.2`. For public builds, use HTTPS.

### 3. Configure AI

Create an eligible Gemini API key in [Google AI Studio](https://aistudio.google.com/apikey) and enter it in Settings. Try a voice or text request, review the suggestions and confirm.

### 4. Download

Check [GitHub Releases](https://github.com/Owais-AI-ML-Engineer/done-react-native-fastapi/releases) for published APKs when available. A compatible backend is required for server-dependent features.

<details>
<summary>Development and testing</summary>

```text
backend/
  app/
    core/
    features/
      ai/
      reminders/
      tasks/
      users/
  migrations/
  tests/
mobile/
  src/
    logic/
    ui/
  modules/done-phone/
  tests/
docs/images/
```

Backend tests require a dedicated PostgreSQL test database configured through `TEST_DATABASE_URL`.

```bash
cd backend
python -m pytest
```

```bash
cd mobile
npm test
npm run typecheck
```

See the [CI workflow](.github/workflows/tests.yml) and [diagram generator](docs/pictures.py).

</details>

---

**Project purpose:** a hands-on learning project exploring practical LLM application engineering, deterministic business logic, modular backend architecture, inference efficiency and reliable mobile experiences.
