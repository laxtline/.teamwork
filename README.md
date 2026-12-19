# TeamPulse

I built TeamPulse as a shared task board for small teams. I can create a project, assign tasks, and follow the work from Backlog to Done. When I move a card, anyone with the same board open can see the change without reloading.

## Why I built this

I wanted to understand what happens after a button in React sends a request. A shared board gave me a reason to work through the whole path in one app, from signing in and checking permissions to saving a change in Postgres and showing it in another browser.

## Live demo

[Open the hosted demo](https://team-pulse-lilac.vercel.app/login) · [Demo login](#demo-login-credentials) · [Run locally](#how-to-run-locally) · [Screenshots](#screenshots)

I host the web app on Vercel and the two APIs on Render. The free-tier API sleeps after a quiet spell, so the login page wakes it automatically and the first sign-in can take up to a minute. My [API readiness check](https://teampulse-api-ep2v.onrender.com/health/ready) checks the database and Redis. I've linked the published screenshots below so you can look around before signing in.

## Tech stack

| Area | What I used |
| --- | --- |
| Frontend | Next.js 16 App Router, React 19, TypeScript, CSS, Tailwind CSS, PostCSS, and Autoprefixer. I use native drag events and a status menu for moving cards. |
| Frontend libraries | Auth.js (NextAuth), TanStack Query, Axios, Zustand, React Hook Form, Zod and its Hook Form resolver, Recharts, Lucide React, Sonner, next-themes, date-fns, clsx, and `tailwind-merge`. I use Gravatar as an avatar fallback. |
| Backend | Python 3.12, FastAPI, Starlette, Uvicorn, Pydantic and Pydantic Settings, PyJWT, passlib with bcrypt, python-slugify, HTTPX, and WebSockets. The optional AI service is a separate FastAPI app with an HTTPX client for Groq. |
| Database | PostgreSQL 16, async SQLAlchemy, asyncpg, and Alembic migrations. I use Redis 7 through redis-py for pub/sub and rate limiting. |
| Deployment | Node.js 24 and npm for the web app, pip for the Python services, and Docker and Docker Compose for local setup. I use Vercel, Render, Neon, and Upstash for the hosted setup. |
| Other tools | Git and GitHub, ESLint and its Next.js preset, Vite and Vitest, Testing Library with jsdom, Playwright, and pytest with pytest-asyncio and pytest-cov. I keep Prettier, Ruff, and mypy in the development tools. |

## Key features

- I sign in with email and password. The backend rotates refresh tokens and stores their hashes.
- When I create a team, I can add existing users by email and assign roles such as admin, member, or viewer.
- I use projects to group tasks, assign them to teammates, and set priorities, due dates, and story points.
- On the five-column board, I can find tasks by title or priority and move them by dragging or using the status menu.
- With the same board open in two sessions, I see task changes arrive through WebSockets.
- On a task's detail page, I can leave comments and see its activity history.
- My dashboard shows live counts for my assigned tasks, including what's overdue and due soon. Project Analytics uses the project's tasks to show workload, status counts, and delivered points.
- I open a project, choose **Analytics**, and select **Generate standup summary**. If Groq is unavailable, the page shows a labeled rule-based summary.
- In Settings, I can update my profile and theme or change my password while signed in.

I left password reset and notification delivery out of the demo. The Google and GitHub sign-in options require their own provider setup.

The priority-scoring API returns an estimate on request. Saving score history is still open.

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
├── Page_Preview/                My local screenshots, kept outside Git tracking
├── docker-compose.yml           Local stack
├── docker-compose.prod.yml      API and AI service production containers
├── docker-compose.test.yml      Disposable test stack
└── .env.example                 Local environment template
```

I left generated folders out of the tree. Git ignores `node_modules/`, `.next/`, `__pycache__/`, `.venv/`, and `venv/`. The local `.git/` directory is Git's own metadata.

## How to run locally

I use Docker for the quickest setup. Install Git and Docker Desktop with Docker Compose, then start Docker. Compose installs the Python and Node dependencies when it builds the images.

1. Clone the repo and open it.

   ```bash
   git clone https://github.com/laxtline/TeamPulse.git
   cd TeamPulse
   ```

2. Copy `.env.example` to `.env`. On Windows PowerShell, use `Copy-Item .env.example .env`. On macOS or Linux, use `cp .env.example .env`. Set `POSTGRES_PASSWORD` for the local database and use two different random strings for `SECRET_KEY` and `NEXTAUTH_SECRET`. Leave `GROQ_API_KEY` empty to try the rule-based summary first. If you already have a `.env`, keep it and use a separate file with `docker compose --env-file .env.local` instead.

3. Build and start the services. The backend runs the Alembic migrations before it starts.

   ```bash
   docker compose up --build
   ```

4. Open [http://localhost:3000](http://localhost:3000) and register a test account. I use [http://localhost:8000/health/ready](http://localhost:8000/health/ready) to check the API and [http://localhost:8001/health](http://localhost:8001/health) to check the AI service.

If I want a board with sample data, I run `docker compose run --rm --no-deps backend python scripts/seed.py` after startup. I only use the seed script with a disposable local database.

I use Node.js 24, Python 3.12, PostgreSQL, and Redis for a native setup. I install the web dependencies with `npm ci` in `frontend/`. In a Python virtual environment I install `backend/requirements.txt` and, if I want the optional AI service, `ai-service/requirements.txt`. The Python services load `.env` from their working directory, and I use `frontend/.env.local` for the web app. I run `python -m alembic upgrade head` and `python -m uvicorn app.main:app --port 8000` from `backend/`, `npm run dev` from `frontend/`, and `python -m uvicorn main:app --port 8001` from `ai-service/`. I set `AI_SERVICE_URL` to the AI service address when I start it separately.

## Environment variables

I use the root [`.env.example`](.env.example) for Compose. There are separate examples for the [backend](backend/.env.example) and [AI service](ai-service/.env.example). For a normal Compose run, I leave the default host ports in place because the frontend and API origins are wired to those addresses in `docker-compose.yml`.

| Variables | What I use them for |
| --- | --- |
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` | Create the local Compose database and its login. Use your own `YOUR_LOCAL_DB_PASSWORD`. |
| `POSTGRES_PORT`, `REDIS_PORT` | Expose the local PostgreSQL and Redis ports on the host. |
| `BACKEND_PORT`, `FRONTEND_PORT`, `AI_SERVICE_PORT` | Map the three app ports from their containers to the host. |
| `DATABASE_URL`, `REDIS_URL` | Connect the backend to PostgreSQL and Redis. Use `YOUR_DB_URL_HERE` and `YOUR_REDIS_URL_HERE` for a managed or native setup. PostgreSQL uses the `postgresql+asyncpg://` scheme. |
| `DB_POOL_SIZE`, `DB_MAX_OVERFLOW` | Set the base connection pool size and additional connections allowed by SQLAlchemy. |
| `SECRET_KEY`, `ALGORITHM` | Sign backend JWTs using a secret such as `YOUR_BACKEND_SIGNING_SECRET` and the configured algorithm. |
| `ACCESS_TOKEN_EXPIRE_MINUTES`, `REFRESH_TOKEN_EXPIRE_DAYS` | Set the two token lifetimes. |
| `NEXTAUTH_SECRET`, `NEXTAUTH_URL` | Set the Auth.js session secret and the frontend origin. Use a separate `YOUR_AUTH_SESSION_SECRET`. |
| `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_WS_URL` | Tell the browser where to reach the HTTP API and WebSockets. I set them before building the frontend. |
| `BACKEND_INTERNAL_URL`, `FRONTEND_URL` | Give server-side Auth.js its API address and tell the backend which frontend origin to allow. |
| `CORS_ORIGINS`, `CORS_ALLOW_CREDENTIALS`, `CORS_ALLOW_METHODS`, `CORS_ALLOW_HEADERS` | Set the origins, credential policy, methods, and headers accepted by the API. I use a JSON array for origins, methods, and headers. |
| `APP_NAME`, `ENVIRONMENT`, `DEBUG` | Set the API name and runtime mode. Production disables the API docs by default. `DEBUG` can override that setting. |
| `AI_SERVICE_URL`, `AI_SERVICE_SECRET` | Tell the backend where to send summary requests. I set the same `YOUR_AI_SERVICE_SECRET` on the backend and the AI service when I enable provider calls. |
| `GROQ_API_KEY`, `GROQ_MODEL`, `GROQ_BASE_URL` | Configure the optional Groq client. Use `PASTE_YOUR_GROQ_API_KEY` or leave the key empty for the rule-based summary. |
| `OAUTH_BRIDGE_SECRET` | Use the same `YOUR_OAUTH_BRIDGE_SECRET` on the backend and frontend when enabling OAuth. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | Enable the selected provider by setting its client ID and secret alongside the bridge secret. |
| `PORT`, `HOSTNAME`, `NODE_ENV` | Set the service port, the frontend container's bind host, and the Node runtime mode. The Dockerfiles set the relevant defaults. |
| `SENTRY_DSN` | Reserved in backend settings. I haven't wired up Sentry reporting. |
| `TEST_DATABASE_URL`, `TEST_REDIS_URL` | Point the backend integration tests at a disposable local database and Redis instance. |
| `CI`, `TEAMPULSE_CAPTURE_BOARD` | Control Playwright's CI behavior and opt in to saving a board screenshot to `Page_Preview/`. |
| `PYTHONDONTWRITEBYTECODE`, `PYTHONUNBUFFERED`, `PIP_NO_CACHE_DIR`, `PIP_DISABLE_PIP_VERSION_CHECK`, `PATH` | Set by the Python images for logging, installer behavior, or executable lookup. |

## Demo login credentials

**FOR DEMO ONLY.** All accounts listed below are demo IDs for the live app, not real users.

| Role | Email | Password |
| --- | --- | --- |
| Owner (Acme Corp) | `arjun@teampulse.ac` | `Passcode@9938` |
| Admin (Acme Corp) | `admin@teampulse.ac` | `Passcode@9938` |
| Member (Acme Corp) | `priya@teampulse.ac` | `Passcode@9938` |
| Member (Acme Corp) | `rohan@teampulse.ac` | `Passcode@9938` |

I only use sample data in this workspace. For a two-person walkthrough with your own tasks, register two test users locally, add the second user to the team, then open the same project in separate browser sessions. Move a card to Review in one session and watch the other board update.

## Screenshots

I use these published screenshots to show the hosted demo. I keep my newer local captures in `Page_Preview/`.

![TeamPulse Kanban board with five columns](https://raw.githubusercontent.com/laxtline/TeamPulse/965115564e7643e9af5fe65831e0f61159a22e3c/docs/screenshots/kanban-board.png)

<details>
<summary>More screenshots</summary>

![TeamPulse login page](https://raw.githubusercontent.com/laxtline/TeamPulse/965115564e7643e9af5fe65831e0f61159a22e3c/docs/screenshots/login.png)

![TeamPulse dashboard](https://raw.githubusercontent.com/laxtline/TeamPulse/965115564e7643e9af5fe65831e0f61159a22e3c/docs/screenshots/dashboard.png)

![TeamPulse team overview](https://raw.githubusercontent.com/laxtline/TeamPulse/965115564e7643e9af5fe65831e0f61159a22e3c/docs/screenshots/team-overview.png)

![TeamPulse task details and activity log](https://raw.githubusercontent.com/laxtline/TeamPulse/965115564e7643e9af5fe65831e0f61159a22e3c/docs/screenshots/task-detail.png)

![TeamPulse project analytics](https://raw.githubusercontent.com/laxtline/TeamPulse/965115564e7643e9af5fe65831e0f61159a22e3c/docs/screenshots/analytics.png)

![TeamPulse settings](https://raw.githubusercontent.com/laxtline/TeamPulse/965115564e7643e9af5fe65831e0f61159a22e3c/docs/screenshots/settings.png)

</details>

## Tests

My latest local check passed the production frontend build, type checking, 33 frontend tests, 16 backend integration tests, 6 AI-service tests, and 6 Chromium tests. ESLint reported two warnings. I ran the integration and browser checks with disposable PostgreSQL and a Redis-compatible server. I also validated the local and test Compose configs.

- I run `npm exec vitest run`, `npm run type-check`, `npm run lint`, and `npm run build` from `frontend/`.
- For [backend integration tests](backend/tests/integration/), I start Postgres and Redis with `docker compose -f docker-compose.test.yml up -d postgres redis`. I set `TEST_DATABASE_URL` for the `teampulse_test` database on local port 5433 using the test Compose credentials, and `TEST_REDIS_URL` for local port 6380. Then I install `requirements-dev.txt` and run `python -m pytest -q` from `backend/`.
- For [AI service tests](ai-service/tests/), I install its `requirements.txt` and pytest, then run `python -m pytest -q` from `ai-service/`.
- For the [browser tests](frontend/e2e/), I use a disposable backend on port 8000 with the Groq key unset. From `frontend/`, I run `npx playwright install chromium` once and then `npm run test:e2e -- --project=chromium`. Playwright starts the frontend on port 3000 if it isn't running.

## What I learned

I learned to save the card move before telling the other browser about it. The API commits the change in Postgres, publishes an event through Redis, and the other board fetches the updated tasks. Opening two sessions made it easy to check the whole loop. I use an integration test to check what happens when someone loses their team access with the board still open.

## Contact

I'm Suryakanta Pradhan, an MCA graduate looking for a fresher software development role. [LinkedIn](https://www.linkedin.com/in/suryakanta-pradhan-b4179b27a/) · [GitHub](https://github.com/laxtline)
