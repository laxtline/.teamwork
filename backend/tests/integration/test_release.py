from datetime import datetime, timedelta, timezone

import pytest


def create_task(api, user, project, **overrides):
    response = api.post(f"/api/v1/projects/{project}/tasks", headers=user["headers"],
                        json={"title": "Publish release notes", **overrides})
    assert response.status_code == 201, response.text
    return response.json()


def test_register_and_read_profile(api, sample):
    users, _ = sample
    assert api.get("/api/v1/auth/me", headers=users["Alice"]["headers"]).json()["user"]["full_name"] == "Alice"


def test_login_refresh_and_logout(api, sample):
    users, password = sample
    login = api.post("/api/v1/auth/login", json={"email": users["Alice"]["email"], "password": password})
    assert login.status_code == 200, login.text
    old_refresh = login.json()["refresh_token"]
    try:
        refreshed = api.post("/api/v1/auth/refresh")
        assert refreshed.status_code == 200, refreshed.text
        assert refreshed.json()["refresh_token"] != old_refresh
        rotated_access = {"Authorization": "Bearer " + login.json()["access_token"]}
        assert api.get("/api/v1/auth/me", headers=rotated_access).status_code == 401
        assert api.post("/api/v1/auth/logout").status_code == 200
        assert api.get("/api/v1/auth/me").status_code == 401
        revoked_access = {"Authorization": "Bearer " + refreshed.json()["access_token"]}
        assert api.get("/api/v1/auth/me", headers=revoked_access).status_code == 401
        assert api.post("/api/v1/auth/refresh", json={"refresh_token": old_refresh}).status_code == 401
        assert api.post("/api/v1/auth/refresh", json=refreshed.json()).status_code == 401
    finally:
        api.cookies.clear()


def test_wrong_password(api, sample):
    users, _ = sample
    response = api.post("/api/v1/auth/login", json={"email": users["Bob"]["email"], "password": "wrong-password"})
    assert response.status_code == 401


def test_invalid_input(api, sample):
    users, _ = sample
    assert api.post("/api/v1/teams", headers=users["Alice"]["headers"], json={"name": ""}).status_code == 422


def test_missing_invalid_and_expired_auth(api, sample):
    from app.core.security import create_access_token

    users, _ = sample
    expired = create_access_token({"sub": users["Alice"]["id"]}, timedelta(seconds=-5))
    for headers in ({}, {"Authorization": "Bearer invalid"}, {"Authorization": f"Bearer {expired}"}):
        assert api.get("/api/v1/teams", headers=headers).status_code == 401


def test_team_and_project_appear_for_member(api, workspace):
    _, bob, eve, team, other_team, project, _ = workspace
    assert {item["id"] for item in api.get("/api/v1/teams", headers=bob["headers"]).json()} == {team}
    eve_teams = {item["id"] for item in api.get("/api/v1/teams", headers=eve["headers"]).json()}
    assert other_team in eve_teams and team not in eve_teams
    response = api.get(f"/api/v1/teams/{team}/projects", headers=bob["headers"])
    assert [item["id"] for item in response.json()] == [project]


def test_create_move_and_dashboard_counts(api, workspace):
    alice, bob, eve, _, _, project, _ = workspace
    assert api.get("/api/v1/tasks/mine", headers=bob["headers"]).json()["total"] == 0
    overdue = datetime.now(timezone.utc) - timedelta(days=1)
    upcoming = datetime.now(timezone.utc) + timedelta(days=1)
    task = create_task(api, alice, project, assignee_id=bob["id"], due_date=overdue.isoformat())
    for index in range(10):
        create_task(api, alice, project, title=f"Upcoming {index}",
                    assignee_id=bob["id"], due_date=upcoming.isoformat())
    counts = api.get("/api/v1/tasks/mine", headers=bob["headers"]).json()
    assert (counts["total"], counts["overdue"], counts["due_soon"], len(counts["tasks"])) == (11, 1, 10, 10)
    moved = api.patch(f"/api/v1/projects/{project}/tasks/{task['id']}/move",
                      headers=bob["headers"], json={"status": "done", "position": 1})
    assert moved.status_code == 200 and moved.json()["completed_at"]
    counts = api.get("/api/v1/tasks/mine", headers=bob["headers"]).json()
    assert (counts["total"], counts["done"], counts["overdue"]) == (11, 1, 0)
    assert api.get("/api/v1/tasks/mine", headers=eve["headers"]).json()["total"] == 0


def test_cross_team_reads(api, workspace):
    alice, _, eve, team, _, project, _ = workspace
    task = create_task(api, alice, project)
    for path in (
        f"/teams/{team}", f"/teams/{team}/projects", f"/teams/{team}/projects/{project}",
        f"/projects/{project}/tasks", f"/tasks/{task['id']}",
        f"/tasks/{task['id']}/comments", f"/ai/insights/{project}",
    ):
        assert api.get("/api/v1" + path, headers=eve["headers"]).status_code in (403, 404), path


def test_cross_team_writes_leave_objects_intact(api, workspace):
    alice, _, eve, team, _, project, _ = workspace
    task = create_task(api, alice, project)
    task_path = f"/api/v1/projects/{project}/tasks/{task['id']}"
    for method, path, payload in (
        ("PATCH", f"/api/v1/teams/{team}", {"name": "Changed"}),
        ("PATCH", f"/api/v1/teams/{team}/projects/{project}", {"name": "Changed"}),
        ("PATCH", task_path, {"title": "Changed"}),
        ("DELETE", task_path, None),
        ("POST", f"/api/v1/tasks/{task['id']}/comments", {"content": "Denied"}),
    ):
        response = api.request(method, path, headers=eve["headers"], json=payload)
        assert response.status_code in (403, 404), response.text
    assert api.get(task_path, headers=alice["headers"]).json()["title"] == task["title"]
    assert not api.get(f"/api/v1/tasks/{task['id']}/comments", headers=alice["headers"]).json()


def test_member_cannot_delete_team_or_promote_self(api, workspace):
    alice, bob, _, team, _, _, _ = workspace
    path = f"/api/v1/teams/{team}"
    assert api.delete(path, headers=bob["headers"]).status_code == 403
    assert api.patch(f"{path}/members/{bob['id']}", headers=bob["headers"], json={"role": "admin"}).status_code == 403
    data = api.get(path, headers=alice["headers"]).json()
    assert next(member for member in data["members"] if member["user_id"] == bob["id"])["role"] == "member"


def test_member_can_leave_but_owner_cannot_leave(api, workspace):
    alice, bob, eve, team, _, _, _ = workspace
    path = f"/api/v1/teams/{team}/members"
    assert api.delete(f"{path}/{alice['id']}", headers=alice["headers"]).status_code == 403
    assert api.delete(f"{path}/{bob['id']}", headers=eve["headers"]).status_code == 403
    assert api.delete(f"{path}/{bob['id']}", headers=bob["headers"]).status_code == 204
    data = api.get(f"/api/v1/teams/{team}", headers=alice["headers"]).json()
    assert all(member["user_id"] != bob["id"] for member in data["members"])


def test_rejects_external_assignee_and_wrong_parent(api, workspace):
    alice, bob, eve, team, other_team, project, other_project = workspace
    task = create_task(api, alice, project, assignee_id=bob["id"])
    assert api.post(f"/api/v1/projects/{project}/tasks", headers=alice["headers"],
                    json={"title": "Invalid", "assignee_id": eve["id"]}).status_code == 403

    # Alice can write to both projects, so a rejection here is about the project ID.
    assert api.post(f"/api/v1/teams/{other_team}/members", headers=eve["headers"],
                    json={"email": alice["email"], "role": "admin"}).status_code == 201
    assert api.patch(f"/api/v1/projects/{other_project}/tasks/{task['id']}", headers=alice["headers"],
                     json={"title": "Wrong project"}).status_code == 404
    assert api.patch(f"/api/v1/teams/{other_team}/projects/{project}", headers=alice["headers"],
                     json={"name": "Wrong team"}).status_code == 404
    path = f"/api/v1/projects/{project}/tasks/{task['id']}"
    assert api.patch(path, headers=alice["headers"], json={"assignee_id": eve["id"]}).status_code == 403
    unchanged = api.get(f"/api/v1/tasks/{task['id']}", headers=alice["headers"]).json()
    assert (unchanged["title"], unchanged["assignee_id"]) == (task["title"], bob["id"])


def test_comment_author_must_remain_member_and_use_actual_parent(api, workspace):
    alice, bob, eve, team, _, project, other_project = workspace
    task = create_task(api, alice, project)
    other_task = create_task(api, eve, other_project)
    path = f"/api/v1/tasks/{task['id']}/comments"
    comment = api.post(path, headers=bob["headers"], json={"content": "Status confirmed"})
    assert comment.status_code == 201, comment.text
    comment_id = comment.json()["id"]
    wrong_parent = f"/api/v1/tasks/{other_task['id']}/comments/{comment_id}"
    assert api.delete(wrong_parent, headers=eve["headers"]).status_code == 404

    assert api.delete(f"/api/v1/teams/{team}/members/{bob['id']}", headers=alice["headers"]).status_code == 204
    assert api.patch(f"{path}/{comment_id}", headers=bob["headers"],
                     json={"content": "Changed"}).status_code == 403
    assert api.delete(f"{path}/{comment_id}", headers=bob["headers"]).status_code == 403
    assert api.get(path, headers=alice["headers"]).json()[0]["content"] == "Status confirmed"


def test_retired_routes_and_oauth_default(api):
    assert api.get("/api/v1/diagnostics").status_code == 404
    assert api.post("/api/v1/diagnostics/auth-error").status_code == 404
    response = api.post("/api/v1/auth/oauth/google", json={
        "provider": "google", "provider_user_id": "test", "email": "example@example.com", "full_name": "OAuth Test",
    })
    assert response.status_code == 404


def test_websocket_origin_membership_and_removal(api, workspace):
    from starlette.websockets import WebSocketDisconnect
    from app.core.security import create_access_token

    alice, bob, eve, team, _, project, _ = workspace
    path = f"/api/v1/ws/projects/{project}"
    origin = {"Origin": "http://localhost:3000"}

    def protocols(token):
        return ["teampulse", f"bearer.{token}"]

    expired = create_access_token({"sub": alice["id"]}, timedelta(seconds=-5))
    for token, headers in (
        (eve["token"], origin), (expired, origin), (bob["token"], {"Origin": "http://untrusted.test"}),
    ):
        with pytest.raises(WebSocketDisconnect), api.websocket_connect(path, headers=dict(headers), subprotocols=protocols(token)):
            pass

    with api.websocket_connect(path, headers=dict(origin), subprotocols=protocols(bob["token"])) as socket:
        assert socket.accepted_subprotocol == "teampulse"
        assert socket.receive_json()["event"] == "presence:update"
        assert socket.receive_json()["event"] == "connected"
        task = create_task(api, alice, project)
        event = socket.receive_json()
        assert event["event"] == "task:created" and event["data"]["task_id"] == task["id"]
        assert api.delete(f"/api/v1/teams/{team}/members/{bob['id']}", headers=alice["headers"]).status_code == 204
        socket.send_json({"event": "ping", "data": {}})
        with pytest.raises(WebSocketDisconnect) as exc:
            socket.receive_json()
        assert exc.value.code == 1008
    with pytest.raises(WebSocketDisconnect), api.websocket_connect(path, headers=dict(origin), subprotocols=protocols(bob["token"])):
        pass


def test_authorized_summary_falls_back_when_provider_unavailable(api, workspace):
    alice, _, _, _, _, project, _ = workspace
    response = api.get(f"/api/v1/ai/insights/{project}", headers=alice["headers"])
    assert response.status_code == 200, response.text
    assert response.json()["summary_source"] == "rules"
    assert "Blocker status unknown." in response.json()["ai_summary"]
