import httpx
import pytest
from fastapi.testclient import TestClient

from groq_client import groq_client, settings
from main import app


@pytest.mark.parametrize("provider", ("success", "missing_key", "timeout", "rate_limit", "malformed"))
def test_project_summary_reports_source(monkeypatch, provider):
    async def post(url, **kwargs):
        request = httpx.Request("POST", url)
        if provider == "timeout":
            raise httpx.ReadTimeout("test timeout", request=request)
        if provider == "rate_limit":
            return httpx.Response(429, request=request)
        if provider == "malformed":
            return httpx.Response(200, json={"choices": []}, request=request)
        return httpx.Response(
            200, json={"choices": [{"message": {"content": "Two tasks are ready for review."}}]},
            request=request,
        )

    monkeypatch.setattr(groq_client, "api_key", "" if provider == "missing_key" else "test-only")
    monkeypatch.setattr(groq_client.client, "post", post)
    monkeypatch.setattr(settings, "AI_SERVICE_SECRET", "release-test")
    with TestClient(app) as client:
        response = client.post("/project-summary", headers={"X-AI-Service-Key": "release-test"}, json={
            "project_name": "This project", "total_tasks": 2, "status_counts": {"review": 2},
            "total_points": 3, "done_points": 0, "overdue": 0, "workload": [],
        })
    assert response.status_code == 200, response.text
    result = response.json()
    if provider == "success":
        assert result == {"summary": "Two tasks are ready for review.", "source": "ai"}
    else:
        assert result["source"] == "rules"
        assert "Blocker status unknown." in result["summary"]


def test_provider_routes_require_backend_key(monkeypatch):
    monkeypatch.setattr(settings, "AI_SERVICE_SECRET", "release-test")
    with TestClient(app) as client:
        assert client.post("/project-summary", json={}).status_code == 401
        assert client.get("/health").status_code == 200
