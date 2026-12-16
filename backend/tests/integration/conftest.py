import os
import secrets
import subprocess
import sys
from urllib.parse import urlsplit
from uuid import uuid4

import pytest


@pytest.fixture(scope="session")
def api():
    database = urlsplit(os.environ.get("TEST_DATABASE_URL", ""))
    redis = urlsplit(os.environ.get("TEST_REDIS_URL", ""))
    local = {"localhost", "127.0.0.1", "::1"}

    if not (
        database.scheme == "postgresql+asyncpg"
        and database.hostname in local
        and database.path == "/teampulse_test"
        and redis.scheme == "redis"
        and redis.hostname in local
    ):
        pytest.fail("Set TEST_DATABASE_URL for local teampulse_test and TEST_REDIS_URL for local Redis")

    os.environ.update(
        DATABASE_URL=database.geturl(),
        REDIS_URL=redis.geturl(),
        SECRET_KEY=secrets.token_hex(32),
        ENVIRONMENT="test",
        DEBUG="false",
        FRONTEND_URL="http://localhost:3000",
        CORS_ORIGINS='["http://localhost:3000"]',
        OAUTH_BRIDGE_SECRET="",
        AI_SERVICE_URL="http://127.0.0.1:1",
    )

    subprocess.run([sys.executable, "-m", "alembic", "upgrade", "head"], check=True)

    from fastapi.testclient import TestClient
    from app.main import app

    source_ip = f"127.{secrets.randbelow(254) + 1}.{secrets.randbelow(254) + 1}.2"
    with TestClient(app, client=(source_ip, 50000)) as client:
        readiness = client.get("/health/ready")
        assert readiness.status_code == 200, readiness.text
        yield client


@pytest.fixture(scope="session")
def sample(api):
    users = {}
    password = "Release-testing-7!"
    for name in ("Alice", "Bob", "Eve"):
        email = f"{name.lower()}-{uuid4().hex}@example.com"
        response = api.post("/api/v1/auth/register", json={
            "email": email, "password": password, "full_name": name,
        })
        assert response.status_code == 201, response.text
        token = response.json()["access_token"]
        api.cookies.clear()
        headers = {"Authorization": f"Bearer {token}"}
        profile = api.get("/api/v1/auth/me", headers=headers)
        assert profile.status_code == 200, profile.text
        users[name] = {"id": profile.json()["user"]["id"], "headers": headers, "email": email, "token": token}
    return users, password


@pytest.fixture
def workspace(api, sample):
    users, _ = sample
    alice, bob, eve = (users[name] for name in ("Alice", "Bob", "Eve"))
    team_ids = []
    project_ids = []
    for owner in (alice, eve):
        team = api.post("/api/v1/teams", headers=owner["headers"], json={"name": f"Release {uuid4().hex}"})
        assert team.status_code == 201, team.text
        team_ids.append(team.json()["id"])
        project = api.post(f"/api/v1/teams/{team_ids[-1]}/projects", headers=owner["headers"],
                           json={"name": "Release board", "key_prefix": "REL"})
        assert project.status_code == 201, project.text
        project_ids.append(project.json()["id"])

    membership = api.post(f"/api/v1/teams/{team_ids[0]}/members", headers=alice["headers"],
                          json={"email": bob["email"], "role": "member"})
    assert membership.status_code == 201, membership.text
    try:
        yield alice, bob, eve, *team_ids, *project_ids
    finally:
        for owner, team_id in zip((alice, eve), team_ids):
            api.delete(f"/api/v1/teams/{team_id}", headers=owner["headers"])
