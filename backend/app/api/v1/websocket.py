import asyncio
import uuid

from fastapi import APIRouter, WebSocket, WebSocketDisconnect, status
from sqlalchemy import select
from jwt import InvalidTokenError

from app.core.config import get_settings
from app.core.database import async_session_maker
from app.core.security import verify_access_token
from app.dependencies.auth import active_session
from app.models.project import Project
from app.models.team import TeamMember
from app.models.user import User
from app.services.websocket import manager

router = APIRouter(prefix="/ws", tags=["websocket"])
POLICY_VIOLATION = status.WS_1008_POLICY_VIOLATION


async def _serve(websocket: WebSocket, *, team_id=None, project_id=None):
    protocols = websocket.scope.get("subprotocols", [])
    bearer = next((value[7:] for value in protocols if value.startswith("bearer.")), "")
    if (
        websocket.headers.get("origin") not in get_settings().cors_origins
        or "teampulse" not in protocols
    ):
        await websocket.close(code=POLICY_VIOLATION)
        return

    try:
        user_id = uuid.UUID(verify_access_token(bearer)["sub"])
    except (ValueError, KeyError, TypeError, InvalidTokenError):
        await websocket.close(code=POLICY_VIOLATION)
        return

    async def authorized():
        try:
            payload = verify_access_token(bearer)
            async with async_session_maker() as db:
                membership = (
                    select(User.full_name).join(TeamMember, TeamMember.user_id == User.id)
                    .where(User.id == user_id, User.is_active, TeamMember.team_id == team_id,
                           active_session(user_id, payload.get('session')))
                )
                if project_id:
                    membership = membership.join(Project, Project.team_id == TeamMember.team_id).where(
                        Project.id == project_id
                    )
                return await db.scalar(membership)
        except InvalidTokenError:
            return None

    if project_id:
        async with async_session_maker() as db:
            team_id = await db.scalar(select(Project.team_id).where(Project.id == project_id))
    user_name = await authorized()
    if user_name is None:
        await websocket.close(code=POLICY_VIOLATION)
        return

    try:
        await manager.connect(websocket, team_id, user_id, user_name, authorized)
        while True:
            try:
                message = await asyncio.wait_for(websocket.receive_json(), timeout=10)
            except TimeoutError:
                message = None
            if not await authorized():
                await websocket.close(code=POLICY_VIOLATION)
                return
            if isinstance(message, dict):
                await manager.handle_message(websocket, team_id, user_id, user_name, message)
    except (WebSocketDisconnect, ValueError, RuntimeError):
        pass
    finally:
        manager.disconnect(websocket, team_id, user_id, user_name)


@router.websocket("/projects/{project_id}")
async def websocket_project_endpoint(websocket: WebSocket, project_id: uuid.UUID):
    await _serve(websocket, project_id=project_id)


@router.websocket("/{team_id}")
async def websocket_endpoint(websocket: WebSocket, team_id: uuid.UUID):
    await _serve(websocket, team_id=team_id)
