# TeamPulse Backend

FastAPI backend for the TeamPulse project workspace.

## Tech Stack

- **Framework**: FastAPI (Python 3.12)
- **Database**: PostgreSQL with SQLAlchemy 2.0 (async)
- **Migrations**: Alembic
- **Cache/PubSub**: Redis
- **Auth**: JWT (httpOnly cookies) + OAuth2 (Google, GitHub)
- **Real-time**: WebSockets + Redis pub/sub
- **AI**: Optional Groq summaries through the AI service
- **Testing**: pytest + TestClient
- **Linting**: Ruff + MyPy

## Quick Start

```bash
# Install dependencies
pip install -r requirements-dev.txt

# Set up environment
cp .env.example .env
# Edit .env with fresh local settings

# Run migrations
alembic upgrade head

# Optional for a disposable local database
python scripts/seed.py

# Start development server
uvicorn app.main:app --reload
```

## Project Structure

```
backend/
├── app/
│   ├── api/v1/           # API routes
│   ├── core/             # Config, database, security, exceptions
│   ├── models/           # SQLAlchemy models
│   ├── schemas/          # Pydantic schemas
│   ├── services/         # Business logic
│   ├── websocket/        # WebSocket handling
│   ├── tasks/            # Background tasks
│   ├── dependencies/     # FastAPI dependencies
│   ├── middleware/       # Custom middleware
│   └── main.py           # App entry point
├── alembic/              # Database migrations
├── tests/                # Tests
├── scripts/              # Utility scripts
└── requirements*.txt     # Dependencies
```

## API Endpoints

### Auth
- `POST /api/v1/auth/register` - Register new user
- `POST /api/v1/auth/login` - Login
- `POST /api/v1/auth/refresh` - Refresh access token
- `POST /api/v1/auth/logout` - Logout
- `GET /api/v1/auth/me` - Get current user

### Teams
- `POST /api/v1/teams` - Create team
- `GET /api/v1/teams` - List user's teams
- `GET /api/v1/teams/{team_id}` - Get team details
- `PATCH /api/v1/teams/{team_id}` - Update team
- `DELETE /api/v1/teams/{team_id}` - Delete team
- `POST /api/v1/teams/{team_id}/members` - Invite member
- `PATCH /api/v1/teams/{team_id}/members/{user_id}` - Update member role
- `DELETE /api/v1/teams/{team_id}/members/{user_id}` - Remove member

### Projects
- `POST /api/v1/teams/{team_id}/projects` - Create project
- `GET /api/v1/teams/{team_id}/projects` - List projects
- `GET /api/v1/teams/{team_id}/projects/{project_id}` - Get project details
- `PATCH /api/v1/teams/{team_id}/projects/{project_id}` - Update project
- `DELETE /api/v1/teams/{team_id}/projects/{project_id}` - Delete project

### Tasks
- `GET /api/v1/tasks/mine` - Counts and ten open tasks assigned to the caller
- `POST /api/v1/projects/{project_id}/tasks` - Create task
- `GET /api/v1/teams/{team_id}/projects/{project_id}/tasks` - List tasks (with filters)
- `GET /api/v1/tasks/{task_id}` - Get task details
- `PATCH /api/v1/projects/{project_id}/tasks/{task_id}` - Update task
- `PATCH /api/v1/projects/{project_id}/tasks/{task_id}/move` - Move task (status + position)
- `PATCH /api/v1/projects/{project_id}/tasks/{task_id}/assign` - Assign task
- `POST /api/v1/projects/{project_id}/tasks/{task_id}/priority` - Get AI priority score
- `DELETE /api/v1/projects/{project_id}/tasks/{task_id}` - Delete task

### Comments
- `POST /api/v1/projects/{project_id}/tasks/{task_id}/comments` - Add comment
- `GET /api/v1/tasks/{task_id}/comments` - List comments
- `PATCH /api/v1/tasks/{task_id}/comments/{comment_id}` - Edit comment
- `DELETE /api/v1/tasks/{task_id}/comments/{comment_id}` - Delete comment

### AI
- `POST /api/v1/ai/standup-summary` - Generate standup summary
- `POST /api/v1/ai/task-priority` - Score task priority
- `GET /api/v1/ai/insights/{project_id}` - Project AI insights

### WebSocket

Connect to `/api/v1/ws/{team_id}` or `/api/v1/ws/projects/{project_id}` from an allowed frontend origin. Offer `teampulse` and `bearer.<access_token>` as subprotocols. The API selects `teampulse`. It rechecks the access token and membership before delivering each team event and during idle connections.

## Environment Variables

See the [root setup guide](../README.md#environment-settings) for settings shared with the frontend and AI service.

## Testing

Run `docker compose -f docker-compose.test.yml up -d postgres redis` from the repository root. Set `TEST_DATABASE_URL` for the local `teampulse_test` database and `TEST_REDIS_URL` for isolated local Redis. From `backend/`, run `python -m pytest -q`. The fixture runs Alembic and verifies database and Redis readiness.

## Linting & Type Checking

```bash
# Lint
ruff check .

# Type check
mypy app

# Fix linting issues
ruff check . --fix
```

## Deployment

```bash
# Build production image
docker build -f Dockerfile.prod -t teampulse-backend .

# Run with docker-compose
docker-compose -f docker-compose.prod.yml up -d
```