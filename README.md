# TeamPulse

TeamPulse is a shared task board for small teams. You can create a project, assign
tasks and follow work from Backlog to Done. When a card moves, anyone else with the
same board open sees the change without reloading the page.

## Why I built this

I wanted to understand what really happens after a button in React sends a request.
A shared board gave me a reason to follow the whole path in one app, from signing in
and checking permissions to saving a change in Postgres and showing it in another
browser.

## Live demo

[Open the hosted demo](https://team-pulse-lilac.vercel.app/login) · [Demo login](#demo-login-credentials) · [Run locally](#how-to-run-locally) · [Screenshots](#screenshots)

The web app runs on Vercel and the two APIs run on Render. Render's free tier sleeps
after a quiet period, so the login page wakes it automatically and the first sign-in
can take up to a minute. You can check the backend with the
[API readiness check](https://teampulse-api-ep2v.onrender.com/health/ready), which
tests the database and Redis connections.

## Tech stack

| Area | What I used |
| --- | --- |
| Frontend | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS, PostCSS and Autoprefixer. Cards move using native drag events and a status menu. |
| Frontend libraries | Auth.js (NextAuth), TanStack Query, Axios, Zustand, React Hook Form, Zod, Recharts, Lucide React, Sonner, next-themes, date-fns, clsx and `tailwind-merge`. Gravatar is used as an avatar fallback. |
| Backend | Python 3.12, FastAPI, Starlette, Uvicorn, Pydantic and Pydantic Settings, PyJWT, passlib with bcrypt, python-slugify, HTTPX and WebSockets. The optional AI service is a separate FastAPI app with an HTTPX client for Groq. |
| Database | PostgreSQL 16 with async SQLAlchemy, asyncpg and Alembic migrations. Redis 7 (redis-py) handles pub/sub and rate limiting. |
| Deployment | Node.js 24 and npm for the web app, pip for the Python services, Docker Compose locally, and Vercel, Render, Neon and Upstash for the hosted setup. |
| Other tools | Git and GitHub, ESLint, Vite and Vitest, Testing Library with jsdom, Playwright, and pytest with pytest-asyncio and pytest-cov. Prettier, Ruff and mypy are part of the dev setup. |

## Key features

- Email and password sign-in. Refresh tokens are rotated and only their hashes are stored.
- Create a team, add existing users by email and assign roles like admin, member or viewer.
- Projects group tasks; each task can have an assignee, priority, due date and story points.
- Five-column board with search by title or priority. Cards move by drag and drop or the status menu.
- With the same board open in two sessions, task changes arrive over WebSockets.
- Task detail page with comments and activity history.
- Dashboard shows live counts of assigned tasks, including overdue and due soon. Project Analytics shows workload, status counts and delivered points.
- **Generate standup summary** from a project's Analytics page. If Groq is unavailable, it shows a labeled rule-based summary instead.
- Settings lets you update your profile and theme, or change your password while signed in.

A few things are intentionally left out of the demo: password reset, notification
delivery, and saving priority-score history. The priority-scoring API does return an
estimate on request. Google and GitHub sign-in need their own provider setup.

## Folder structure

```text
TeamPulse/
├── frontend/                    Next.js site
│   ├── src/                     Web app source
│   │   ├── app/                 Pages, layouts, styles, and the Auth.js route
│   │   ├── components/          Board, charts, forms, and shared UI
│   │   ├── hooks/               Auth and WebSocket hooks
│   │   ├── lib/                 API client, auth config, helpers, and unit tests
│   │   ├── store/               Sidebar and other UI state
│   │   └── types/               App and session types
│   └── e2e/                     Playwright browser tests
├── backend/                     Main FastAPI API
│   ├── app/                     API code and business rules
│   │   ├── api/                 Auth, team, project, task, comment, and WebSocket routes
│   │   ├── core/                Settings, database, Redis, and token helpers
│   │   ├── dependencies/        Per-request sessions, access checks, and rate limits
│   │   ├── middleware/          Request logging and response headers
│   │   ├── models/              SQLAlchemy table mappings
│   │   ├── schemas/             Pydantic request and response models
│   │   └── services/            Team, task, auth, summary, and event logic
│   ├── alembic/                 Database migration setup
│   │   └── versions/            Schema changes in order
│   ├── scripts/                 Seed script for local demo data
│   └── tests/                   Backend checks
│       └── integration/         API, permissions, and WebSocket tests
├── ai-service/                  Groq client, prompts, and summary endpoints
│   └── tests/                   Summary, fallback, and service-key tests
├── docs/                        Published demo images
│   └── screenshots/             Screenshots used in this README
├── docker-compose.yml           Local stack
├── docker-compose.prod.yml      API and AI service production containers
├── docker-compose.test.yml      Disposable test stack
└── .env.example                 Local environment template
```

Generated folders are not shown. Git ignores `node_modules/`, `.next/`, `__pycache__/`,
`.venv/` and `venv/`.

## How to run locally

Docker is the quickest way. Install Git and Docker Desktop with Docker Compose, then
start Docker. Compose installs the Python and Node dependencies while building the
images.

1. Clone the repo and open it.

   ```bash
   git clone https://github.com/laxtline/.teamwork.git
   cd .teamwork
   ```

2. Copy `.env.example` to `.env`. On Windows PowerShell use `Copy-Item .env.example .env`;
   on macOS or Linux use `cp .env.example .env`. Set `POSTGRES_PASSWORD` for the local
   database, and use two different random strings for `SECRET_KEY` and `NEXTAUTH_SECRET`.
   Leave `GROQ_API_KEY` empty to try the rule-based summary first. If you already have a
   `.env`, keep it and pass a separate file with `docker compose --env-file .env.local`.

3. Build and start the services. The backend runs Alembic migrations before it starts.

   ```bash
   docker compose up --build
   ```

4. Open [http://localhost:3000](http://localhost:3000) and register a test account.
   Check the API at [http://localhost:8000/health/ready](http://localhost:8000/health/ready)
   and the AI service at [http://localhost:8001/health](http://localhost:8001/health).

To start with sample data, run
`docker compose run --rm --no-deps backend python scripts/seed.py` after startup.
Use the seed script only with a disposable local database.

For a native setup you need Node.js 24, Python 3.12, PostgreSQL and Redis. Install web
dependencies with `npm ci` in `frontend/`. In a Python virtual environment install
`backend/requirements.txt` and, for the optional AI service, `ai-service/requirements.txt`.
The Python services read `.env` from their working directory, and the web app uses
`frontend/.env.local`. Run `python -m alembic upgrade head` and
`python -m uvicorn app.main:app --port 8000` from `backend/`, `npm run dev` from
`frontend/`, and `python -m uvicorn main:app --port 8001` from `ai-service/`. Set
`AI_SERVICE_URL` to the AI service address when running it separately.

## Environment variables

The root [`.env.example`](.env.example) is for Compose. Separate examples exist for the
[backend](backend/.env.example) and [AI service](ai-service/.env.example). For a normal
Compose run, keep the default host ports because the frontend and API origins in
`docker-compose.yml` are wired to those addresses.

| Variables | What I use them for |
| --- | --- |
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` | Create the local Compose database and login. Use your own `YOUR_LOCAL_DB_PASSWORD`. |
| `POSTGRES_PORT`, `REDIS_PORT` | Expose local PostgreSQL and Redis ports on the host. |
| `BACKEND_PORT`, `FRONTEND_PORT`, `AI_SERVICE_PORT` | Map the three app ports from containers to the host. |
| `DATABASE_URL`, `REDIS_URL` | Connect the backend to PostgreSQL and Redis. Use `YOUR_DB_URL_HERE` and `YOUR_REDIS_URL_HERE` for managed or native setups. PostgreSQL uses the `postgresql+asyncpg://` scheme. |
| `DB_POOL_SIZE`, `DB_MAX_OVERFLOW` | Base connection pool size and extra connections allowed by SQLAlchemy. |
| `SECRET_KEY`, `ALGORITHM` | Sign backend JWTs using a secret such as `YOUR_BACKEND_SIGNING_SECRET` and the configured algorithm. |
| `ACCESS_TOKEN_EXPIRE_MINUTES`, `REFRESH_TOKEN_EXPIRE_DAYS` | Token lifetimes for access and refresh tokens. |
| `NEXTAUTH_SECRET`, `NEXTAUTH_URL` | Auth.js session secret and frontend origin. Use a separate `YOUR_AUTH_SESSION_SECRET`. |
| `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_WS_URL` | Browser URLs for the HTTP API and WebSockets. Set before building the frontend. |
| `BACKEND_INTERNAL_URL`, `FRONTEND_URL` | API address for server-side Auth.js, and the frontend origin the backend should allow. |
| `CORS_ORIGINS`, `CORS_ALLOW_CREDENTIALS`, `CORS_ALLOW_METHODS`, `CORS_ALLOW_HEADERS` | CORS policy for the API. Origins, methods and headers use JSON arrays. |
| `APP_NAME`, `ENVIRONMENT`, `DEBUG` | API name and runtime mode. Production hides API docs by default; `DEBUG` can override. |
| `AI_SERVICE_URL`, `AI_SERVICE_SECRET` | Where the backend sends summary requests. Use the same `YOUR_AI_SERVICE_SECRET` on both services when provider calls are enabled. |
| `GROQ_API_KEY`, `GROQ_MODEL`, `GROQ_BASE_URL` | Optional Groq client config. Use `PASTE_YOUR_GROQ_API_KEY` or leave empty for the rule-based summary. |
| `OAUTH_BRIDGE_SECRET` | Same `YOUR_OAUTH_BRIDGE_SECRET` on backend and frontend when OAuth is enabled. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | Enable a provider by setting its client id and secret along with the bridge secret. |
| `PORT`, `HOSTNAME`, `NODE_ENV` | Service port, frontend container bind host, and Node runtime mode. Dockerfiles set defaults. |
| `SENTRY_DSN` | Reserved in backend settings. Sentry reporting is not wired up yet. |
| `TEST_DATABASE_URL`, `TEST_REDIS_URL` | Disposable local database and Redis for backend integration tests. |
| `CI`, `TEAMPULSE_CAPTURE_BOARD` | Playwright CI behaviour, and opt in to saving a board screenshot to `Page_Preview/`. |
| `PYTHONDONTWRITEBYTECODE`, `PYTHONUNBUFFERED`, `PIP_NO_CACHE_DIR`, `PIP_DISABLE_PIP_VERSION_CHECK`, `PATH` | Set by the Python images for logging, installer behaviour or executable lookup. |

## Demo login credentials

**For demo use only.** These are sample accounts for the live app, not real users.

| Role | Email | Password |
| --- | --- | --- |
| Owner (Acme Corp) | `arjun@teampulse.ac` | `Passcode@9938` |
| Admin (Acme Corp) | `admin@teampulse.ac` | `Passcode@9938` |
| Member (Acme Corp) | `priya@teampulse.ac` | `Passcode@9938` |
| Member (Acme Corp) | `rohan@teampulse.ac` | `Passcode@9938` |

The live workspace only has sample data. For a two-person walkthrough with your own
tasks, register two users locally, add the second one to the team, and open the same
project in two browser sessions. Move a card to Review in one session and watch the
other board update.

## Screenshots

![TeamPulse Kanban board with five columns](docs/screenshots/kanban-board.png)

<details>
<summary>More screenshots</summary>

![TeamPulse login page](docs/screenshots/login.png)

![TeamPulse dashboard](docs/screenshots/dashboard.png)

![TeamPulse team overview](docs/screenshots/team-overview.png)

![TeamPulse task details and activity log](docs/screenshots/task-detail.png)

![TeamPulse project analytics](docs/screenshots/analytics.png)

![TeamPulse settings](docs/screenshots/settings.png)

</details>

## Tests

The last local run passed the production frontend build, type check, 33 frontend tests,
16 backend integration tests, 6 AI-service tests and 6 Chromium browser tests. ESLint
reported two warnings. Integration and browser tests were run against disposable
PostgreSQL and Redis instances, and both Compose configs were validated.

- From `frontend/`: `npm exec vitest run`, `npm run type-check`, `npm run lint` and `npm run build`.
- Backend integration tests in [`backend/tests/integration`](backend/tests/integration/): start Postgres and Redis with `docker compose -f docker-compose.test.yml up -d postgres redis`. Set `TEST_DATABASE_URL` for the `teampulse_test` database on local port 5433 using the test Compose credentials, and `TEST_REDIS_URL` for port 6380. Install `requirements-dev.txt`, then run `python -m pytest -q` from `backend/`.
- AI service tests in [`ai-service/tests`](ai-service/tests/): install its `requirements.txt` plus pytest, then run `python -m pytest -q` from `ai-service/`.
- Browser tests in [`frontend/e2e`](frontend/e2e/): use a disposable backend on port 8000 with the Groq key unset. From `frontend/`, run `npx playwright install chromium` once, then `npm run test:e2e -- --project=chromium`. Playwright starts the frontend on port 3000 if needed.

## What I learned

The main thing I took away was to save the card move before telling other browsers
about it. The API commits the change in Postgres, publishes an event through Redis, and
the other board fetches the updated tasks. Testing with two sessions open made the
whole loop easy to follow. I also added an integration test for the case where someone
loses access to a team while the board is still open.

## Contact

I'm Suryakanta Pradhan, an MCA graduate looking for a fresher software development role.
[LinkedIn](https://www.linkedin.com/in/suryakanta-pradhan-b4179b27a/) · [GitHub](https://github.com/laxtline)
