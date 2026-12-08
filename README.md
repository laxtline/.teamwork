# TeamPulse

TeamPulse is a small team workspace where you create a team, add projects, and move work across a Kanban board. When two people have the same board open, a card move shows up on both screens without a refresh. A separate AI service also writes a short daily standup and gives a task a priority score with a reason.

## Why I built this

I wanted to learn the parts most tutorials skip. My earlier practice projects stopped at basic CRUD, and I could not really explain what happened after a request left the browser. TeamPulse was my excuse to follow one drag from the board to Postgres and back out to another browser, and to finally use WebSockets, refresh tokens and a real deployment in something I could show people.

## Live demo

- App: <https://team-pulse-lilac.vercel.app>
- API health: <https://teampulse-api-ep2v.onrender.com/health>
- AI service health: <https://teampulse-ai-trwr.onrender.com/health>
- Code: <https://github.com/laxtline/TeamPulse>

The API runs on Render's free plan, so the first request after a quiet spell can take 30 to 60 seconds. If the login button seems stuck for a moment, give it a minute and try again. A GitHub Actions workflow pings the health endpoint every 10 minutes to keep it warm.

## Tech stack

### Frontend

- Next.js 14 with the App Router, React 18 and TypeScript
- Tailwind CSS and lucide-react for the interface
- TanStack Query for server state and caching
- Zustand for small client state like the sidebar and toasts
- dnd-kit sortable and droppable helpers on the board, with native drag events handling the drop
- Recharts for the dashboard and analytics charts
- React Hook Form with Zod for forms and validation
- NextAuth v5 (Auth.js) for Credentials, Google and GitHub sessions
- Axios for the API client
- next-themes for light, dark and system themes

### Backend

- Python 3.11 and FastAPI with Uvicorn
- SQLAlchemy 2.0 in async mode with asyncpg
- Alembic for database migrations
- Pydantic v2 for settings and request/response schemas
- JWT access and refresh tokens with python-jose
- bcrypt password hashing through passlib
- Redis pub/sub for WebSocket fan-out and Redis-backed rate limiting
- FastAPI WebSockets for live board and comment updates
- httpx for calls to the AI service
- python-slugify for team slugs

### Database

- PostgreSQL 16 for the main data
- Redis 7 for pub/sub and rate limits
- Neon and Upstash for the hosted versions

### Deployment

- Docker and Docker Compose for the local stack
- Vercel for the frontend
- Render free web services for the API and the AI service, both running Docker images
- Neon free Postgres
- Upstash free Redis
- GitHub Actions for the keepalive ping

### Other tools and libraries

- Groq API for the AI calls, default model `openai/gpt-oss-120b`
- Vitest and Testing Library for unit tests
- Playwright for the three browser flows
- ESLint and Prettier
- Git and GitHub

## Key features

- Sign up or sign in with email and password. Google and GitHub sign-in are wired through NextAuth when those OAuth keys are set.
- Teams with owner, admin and member roles. Add an existing user by email, change their role, or remove them.
- Projects with a name, description and short key prefix. Edit a project, or delete it along with its tasks and comments.
- Five-column Kanban board: backlog, todo, in progress, review and done. Add, edit, delete or drag a task between columns.
- Real-time board sync. Creating, moving or deleting a task in one browser updates the other open board without a refresh. Task edits and comments also arrive live on the task page.
- Task detail with description, status, priority, assignee, reporter, story points, due date, comments and an activity log.
- AI standup summary built from recent activity, a 1 to 10 priority score with reasoning and a suggested action, and a one-paragraph project summary.
- Project analytics calculated from the real tasks: status split, workload per member, story points delivered, in-flight count, overdue count and the AI summary.
- Settings that save to the database: name, avatar URL, bio, password, notification preferences and theme.
- Security basics: bcrypt hashes, short-lived access tokens, rotating refresh tokens stored as hashes, login rate limiting, CORS and security headers.

Two honest notes. The two charts on the dashboard are still demo numbers, while the Analytics page inside a project is calculated from the real tasks. Notification preferences are saved to the database, but there is no email or push sender behind them yet.

## Folder structure

```text
TeamPulse/
├── frontend/                        Next.js app
│   ├── src/app/                     routes for auth, dashboard, teams, projects, tasks and settings
│   │   ├── (auth)/                  login, register and forgot-password pages
│   │   └── (dashboard)/             protected app pages with the shared sidebar layout
│   ├── src/components/              ui, layout, kanban, tasks, teams, charts and ai components
│   ├── src/hooks/                   websocket, auth, debounce and optimistic update hooks
│   ├── src/lib/                     axios client, NextAuth config, helpers and validations
│   ├── src/store/                   Zustand stores for UI state and team data
│   ├── src/types/                   shared types and NextAuth type changes
│   └── e2e/                         Playwright specs for auth, kanban and teams
│
├── backend/                         FastAPI API
│   ├── app/api/v1/                  auth, teams, projects, tasks, comments, ai,
│   │                                notifications, websocket and diagnostics routes
│   ├── app/core/                    config, database, security, redis and exceptions
│   ├── app/dependencies/            current user, db session, pagination and rate limit
│   ├── app/middleware/              request logging and security headers
│   ├── app/models/                  11 SQLAlchemy tables
│   ├── app/schemas/                 Pydantic request and response models
│   ├── app/services/                business rules, one module per domain
│   ├── alembic/                     migrations
│   └── scripts/seed.py              demo users, team, projects and tasks
│
├── ai-service/                      small FastAPI service for Groq
│   ├── main.py                      endpoints and deterministic fallbacks
│   ├── groq_client.py               the only file that talks to Groq
│   ├── prompts.py                   system prompts
│   └── schemas.py                   request and response shapes
│
├── docs/                            project documents and screenshots
│   └── screenshots/                 the images used in this README
├── .github/workflows/               keepalive ping for the free API
├── docker-compose.yml               local five-service stack
├── docker-compose.prod.yml          production images
├── docker-compose.test.yml          isolated test stack
├── .env.example                     root variable template
└── README.md
```

`node_modules/`, `.next/`, `__pycache__/`, `.venv/` and `.git/` are left out of the tree because they are generated or ignored.

## How to run locally

### Prerequisites

- Docker Desktop for the one-command path
- Node.js 20 and Python 3.11 if you want to run the services without Docker
- PostgreSQL 16 and Redis 7 if you run everything by hand

### 1. Clone the repo

```bash
git clone https://github.com/laxtline/TeamPulse.git
cd TeamPulse
```

### 2. Create the environment file

Windows:

```powershell
copy .env.example .env
```

macOS or Linux:

```bash
cp .env.example .env
```

Open `.env` and set these two values to anything random and at least 32 characters long:

- `SECRET_KEY`
- `NEXTAUTH_SECRET`

A `GROQ_API_KEY` is optional. Without it the AI service returns its built-in fallback text instead of calling Groq.

### 3. Start the stack

```bash
docker compose up --build
```

The first build takes a few minutes because it installs the Python and Node dependencies. This starts Postgres, Redis, the API, the AI service and the frontend.

### 4. Load the demo data

Run this once after the containers are healthy:

```bash
docker compose run --rm --no-deps backend python scripts/seed.py
```

The seed creates four users, the Acme Corp team, three projects and 26 tasks. It checks for existing rows first, so running it again is safe.

### 5. Open it

- App: <http://localhost:3000>
- API docs: <http://localhost:8000/docs>
- AI service docs: <http://localhost:8001/docs>
- PostgreSQL: `localhost:5432`
- Redis: `localhost:6379`

Sign in with `arjun@teampulse.ac` and `Passcode@9938` to see the seeded board.

### Running without Docker

Start only the infrastructure:

```bash
docker compose up postgres redis
```

Then start the backend in one terminal:

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate        # Windows
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

And the frontend in another:

```bash
cd frontend
npm install
npm run dev
```

And the AI service in a third:

```bash
cd ai-service
python -m venv .venv
.venv\Scripts\activate        # Windows
pip install -r requirements.txt
uvicorn main:app --reload --port 8001
```

For this path, create `backend/.env` from `backend/.env.example`, and a `frontend/.env.local` with `NEXTAUTH_SECRET`, `NEXTAUTH_URL=http://localhost:3000`, `NEXT_PUBLIC_API_URL=http://localhost:8000`, `NEXT_PUBLIC_WS_URL=ws://localhost:8000` and `BACKEND_INTERNAL_URL=http://localhost:8000`. The AI service reads `ai-service/.env`, and its `AI_SERVICE_URL` should point at `http://localhost:8001` when the backend runs outside Docker.

### Tests and checks

```bash
cd frontend
npm test              # Vitest unit tests
npm run type-check    # TypeScript
npm run test:e2e      # Playwright, needs the app running
```

Backend tests are still on my to-do list. The frontend has four unit test files and three Playwright flows.

## Environment variables

The root `.env.example` is used by Docker Compose. The backend and AI service also have their own examples, which help when you run them directly. Never put real keys or passwords in a file that gets committed.

### Docker Compose and local ports

| Variable | What it does | Example placeholder |
| --- | --- | --- |
| `POSTGRES_DB` | Database name used by the Postgres container | `YOUR_DB_NAME_HERE` |
| `POSTGRES_USER` | Database user | `YOUR_DB_USER_HERE` |
| `POSTGRES_PASSWORD` | Database password | `YOUR_DB_PASSWORD_HERE` |
| `POSTGRES_PORT` | Host port for Postgres | `5432` |
| `REDIS_PORT` | Host port for Redis | `6379` |
| `BACKEND_PORT` | Host port for the API | `8000` |
| `FRONTEND_PORT` | Host port for the Next.js app | `3000` |
| `AI_SERVICE_PORT` | Host port for the AI service | `8001` |

### Backend

| Variable | What it does | Example placeholder |
| --- | --- | --- |
| `DATABASE_URL` | Async SQLAlchemy connection string | `YOUR_DATABASE_URL_HERE` |
| `REDIS_URL` | Redis connection string | `YOUR_REDIS_URL_HERE` |
| `SECRET_KEY` | Signs access and refresh tokens | `YOUR_RANDOM_SECRET_HERE` |
| `ALGORITHM` | JWT signing algorithm | `HS256` |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | How long an access token lives | `15` |
| `REFRESH_TOKEN_EXPIRE_DAYS` | How long a refresh token lives | `7` |
| `FRONTEND_URL` | Frontend origin used for CORS | `http://localhost:3000` |
| `CORS_ORIGINS` | Extra allowed origins, as a JSON array or comma list | `["http://localhost:3000"]` |
| `CORS_ALLOW_CREDENTIALS` | Whether cookies are allowed across origins | `true` |
| `CORS_ALLOW_METHODS` | HTTP methods the API accepts | `GET,POST,PATCH,DELETE` |
| `CORS_ALLOW_HEADERS` | Request headers the API accepts | `*` |
| `AI_SERVICE_URL` | Where the backend finds the AI service | `http://ai-service:8000` |
| `ENVIRONMENT` | `development` or `production`; production turns off the docs pages | `development` |
| `DEBUG` | Optional override for debug mode | `false` |
| `DB_POOL_SIZE` | SQLAlchemy connection pool size | `5` |
| `DB_MAX_OVERFLOW` | Extra connections allowed above the pool size | `5` |
| `SENTRY_DSN` | Reserved for error reporting; there is no Sentry hook in the code yet | `YOUR_SENTRY_DSN_HERE` |

### OAuth

| Variable | What it does | Example placeholder |
| --- | --- | --- |
| `GOOGLE_CLIENT_ID` | Google OAuth app client id | `YOUR_GOOGLE_CLIENT_ID_HERE` |
| `GOOGLE_CLIENT_SECRET` | Google OAuth app client secret | `YOUR_GOOGLE_CLIENT_SECRET_HERE` |
| `GITHUB_CLIENT_ID` | GitHub OAuth app client id | `YOUR_GITHUB_CLIENT_ID_HERE` |
| `GITHUB_CLIENT_SECRET` | GitHub OAuth app client secret | `YOUR_GITHUB_CLIENT_SECRET_HERE` |

The frontend reads the same OAuth keys for NextAuth, and the backend reads them for the OAuth handshake.

### Frontend

| Variable | What it does | Example placeholder |
| --- | --- | --- |
| `NEXTAUTH_SECRET` | Encrypts the NextAuth session cookie | `YOUR_RANDOM_SECRET_HERE` |
| `NEXTAUTH_URL` | Public URL of the frontend | `http://localhost:3000` |
| `NEXT_PUBLIC_API_URL` | API base URL used in the browser | `http://localhost:8000` |
| `NEXT_PUBLIC_WS_URL` | WebSocket base URL used in the browser | `ws://localhost:8000` |
| `BACKEND_INTERNAL_URL` | API URL used by NextAuth on the server | `http://backend:8000` |

### AI service

| Variable | What it does | Example placeholder |
| --- | --- | --- |
| `GROQ_API_KEY` | Key for the Groq API | `YOUR_GROQ_API_KEY_HERE` |
| `GROQ_MODEL` | Groq model name | `openai/gpt-oss-120b` |
| `GROQ_BASE_URL` | Groq API base URL | `https://api.groq.com/openai/v1` |
| `PORT` | Port the AI service listens on | `8000` |

`SECRET_KEY` and `NEXTAUTH_SECRET` should be different values in production. Both should be random and at least 32 characters.

## Demo login credentials

The live site is already seeded, so these work now at <https://team-pulse-lilac.vercel.app>. The same accounts exist locally after you run the seed script.

| Role | Email | Password |
| --- | --- | --- |
| Demo admin | `admin@teampulse.ac` | `Passcode@9938` |
| Team owner (Acme Corp) | `arjun@teampulse.ac` | `Passcode@9938` |
| Team admin | `priya@teampulse.ac` | `Passcode@9938` |
| Team member | `rohan@teampulse.ac` | `Passcode@9938` |

These are DEMO ONLY accounts on seeded data, not real people. Please do not put anything private in them.

To see the real-time part, open the Website Redesign board in two browsers or one normal window and one private window, sign in as two different users, and drag a card in one. The other board should move the same card without a reload.

## Screenshots

These are from the live demo, signed in as the seeded Arjun account.

### Login

![Login page](docs/screenshots/login.png)

Email and password, with the Google and GitHub buttons below.

### Dashboard

![Dashboard with the standup summary](docs/screenshots/dashboard.png)

The standup card is showing the summary the AI service returned for the seeded activity.

### Team overview

![Acme Corp team overview](docs/screenshots/team-overview.png)

Project and member counts, recent projects, and who has which role.

### Kanban board

![Website Redesign kanban board](docs/screenshots/kanban-board.png)

All five columns, with the task cards showing priority, story points and an overdue marker.

### Task detail

![Task detail page](docs/screenshots/task-detail.png)

Description, comments, the activity log and the details panel for one task.

### Project analytics

![Project analytics page](docs/screenshots/analytics.png)

Status split and workload per member, calculated from the real tasks, plus the AI summary.

### Settings

![Settings page](docs/screenshots/settings.png)

Profile, security, notifications and appearance tabs.

## What I learned

The biggest lesson was that real-time is not just `new WebSocket()` in the browser. The API can run more than one worker, so a card move has to go through Redis pub/sub before it reaches sockets connected to a different worker. I also hit a refresh token race: two tabs refreshing at the same moment rotated the token under each other and signed me out, so both the frontend and NextAuth now share one in-flight refresh request. Async SQLAlchemy taught me that `create_all()` does not alter an existing table; I added Alembic migrations after a missing column broke the deployed dashboard while local development still worked. Free hosting taught me to design for cold starts and to keep the API awake with a scheduled ping. The last lesson was that ownership checks matter more than pretty UI: the API checks team and project membership on the routes that touch them, because hiding a button in React is not security.

## Contact

- Email: [suryakant321pradhan@gmail.com](mailto:suryakant321pradhan@gmail.com)
- GitHub: [laxtline](https://github.com/laxtline)
- LinkedIn: [Suryakanta Pradhan](https://www.linkedin.com/in/suryakanta-pradhan-b4179b27a/)
- Location: Bhubaneswar, Odisha, India

I am looking for a fresher role in backend or full-stack development, so feedback on the code or the deployment is always welcome.

---

Built by Suryakanta Pradhan, 2025 to 2026.
