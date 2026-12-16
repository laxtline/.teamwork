from fastapi import APIRouter, Depends, HTTPException, status, BackgroundTasks
from sqlalchemy.ext.asyncio import AsyncSession
import uuid
from typing import Optional
from datetime import datetime, timedelta, timezone
from sqlalchemy import func, select
from app.models.task import Task
from app.models.team import TeamMember
from app.schemas.task import (
    TaskCreate,
    TaskUpdate,
    TaskMove,
    TaskAssign,
    TaskResponse,
    TaskDetailResponse,
    MyTasksResponse,
)
from app.schemas.ai import TaskPriorityRequest, TaskPriorityResponse
from app.services.task import TaskService
from app.services.ai import AIService
from app.dependencies.auth import get_current_user, get_db
from app.models.user import User
from app.models.project import Project
from app.services.websocket import manager

router = APIRouter(prefix="/projects/{project_id}/tasks", tags=["tasks"])
direct_router = APIRouter(prefix="/tasks", tags=["tasks"])


async def _team_id_for(db: AsyncSession, project_id: uuid.UUID):
    """Events go out on the team channel, so we need the project's team."""
    project = await db.get(Project, project_id)
    return project.team_id if project else None


def _actor(user: User) -> dict:
    return {"id": str(user.id), "name": user.full_name}


@router.post("", response_model=TaskResponse, status_code=status.HTTP_201_CREATED)
async def create_task(
    project_id: uuid.UUID,
    data: TaskCreate,
    background_tasks: BackgroundTasks,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    service = TaskService(db)
    task = await service.create_task(project_id, current_user.id, data)

    team_id = await _team_id_for(db, project_id)
    if team_id:
        background_tasks.add_task(
            manager.publish_event,
            team_id,
            "task:created",
            {
                "task_id": str(task.id),
                "title": task.title,
                "status": task.status,
                "user": _actor(current_user),
            },
        )

    return TaskResponse.model_validate(task)


@router.get("", response_model=list[TaskResponse])
async def list_tasks(
    project_id: uuid.UUID,
    status: Optional[str] = None,
    assignee_id: Optional[uuid.UUID] = None,
    priority: Optional[str] = None,
    search: Optional[str] = None,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    service = TaskService(db)
    tasks = await service.get_project_tasks(
        project_id, current_user.id,
        status=status, assignee_id=assignee_id,
        priority=priority, search=search
    )
    return [TaskResponse.model_validate(t) for t in tasks]


@router.get("/{task_id}", response_model=TaskDetailResponse)
async def get_task(
    project_id: uuid.UUID,
    task_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    service = TaskService(db)
    task = await service.get_task(task_id, current_user.id)
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    if str(task.project_id) != str(project_id):
        raise HTTPException(status_code=404, detail="Task not found in this project")

    return _task_detail(task)


@direct_router.get("/mine", response_model=MyTasksResponse)
async def my_tasks(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    now = datetime.now(timezone.utc)
    active = Task.status != "done"
    scope = (Task.assignee_id == current_user.id, TeamMember.user_id == current_user.id)

    def assigned(statement):
        return statement.select_from(Task).join(Project).join(
            TeamMember, TeamMember.team_id == Project.team_id
        ).where(*scope)

    stats = (await db.execute(assigned(select(
        func.count().label("total"),
        func.count().filter(Task.status == "in_progress").label("in_progress"),
        func.count().filter(Task.status == "done").label("done"),
        func.count().filter(active, Task.due_date < now).label("overdue"),
        func.count().filter(active, Task.due_date >= now,
                            Task.due_date < now + timedelta(days=7)).label("due_soon"),
    )))).mappings().one()
    upcoming = await db.scalars(assigned(select(Task)).where(active).order_by(
        Task.due_date.asc().nulls_last(), Task.created_at.desc(), Task.id
    ).limit(10))
    return MyTasksResponse(**stats, tasks=list(upcoming))


# The task detail page can use this route with just a task ID.
@direct_router.get("/{task_id}", response_model=TaskDetailResponse)
async def get_task_by_id(
    task_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    service = TaskService(db)
    task = await service.get_task(task_id, current_user.id)
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    return _task_detail(task)


def _task_detail(task) -> TaskDetailResponse:
    from app.schemas.task import UserBrief, CommentResponse, ActivityResponse

    assignee = None
    if task.assignee:
        assignee = UserBrief(
            id=task.assignee.id,
            email=task.assignee.email,
            full_name=task.assignee.full_name,
            avatar_url=task.assignee.avatar_url
        )

    reporter = None
    if task.reporter:
        reporter = UserBrief(
            id=task.reporter.id,
            email=task.reporter.email,
            full_name=task.reporter.full_name,
            avatar_url=task.reporter.avatar_url
        )

    comments = []
    for c in task.comments:
        comments.append(CommentResponse(
            id=c.id,
            task_id=c.task_id,
            user_id=c.user_id,
            user=UserBrief(
                id=c.user.id,
                email=c.user.email,
                full_name=c.user.full_name,
                avatar_url=c.user.avatar_url
            ),
            content=c.content,
            created_at=c.created_at,
            updated_at=c.updated_at
        ))

    activities = []
    for a in task.activities:
        activities.append(ActivityResponse(
            id=a.id,
            task_id=a.task_id,
            user_id=a.user_id,
            user=UserBrief(
                id=a.user.id,
                email=a.user.email,
                full_name=a.user.full_name,
                avatar_url=a.user.avatar_url
            ),
            action=a.action,
            old_value=a.old_value,
            new_value=a.new_value,
            created_at=a.created_at
        ))

    return TaskDetailResponse(
        id=task.id,
        project_id=task.project_id,
        team_id=task.project.team_id,
        title=task.title,
        description=task.description,
        status=task.status,
        priority=task.priority,
        assignee_id=task.assignee_id,
        reporter_id=task.reporter_id,
        story_points=task.story_points,
        position=task.position,
        due_date=task.due_date,
        completed_at=task.completed_at,
        created_at=task.created_at,
        updated_at=task.updated_at,
        assignee=assignee,
        reporter=reporter,
        comments=comments,
        activities=activities
    )


@router.patch("/{task_id}", response_model=TaskResponse)
async def update_task(
    project_id: uuid.UUID,
    task_id: uuid.UUID,
    data: TaskUpdate,
    background_tasks: BackgroundTasks,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    service = TaskService(db)
    task = await service.update_task(task_id, current_user.id, data, project_id=project_id)

    team_id = await _team_id_for(db, project_id)
    if team_id:
        payload = TaskResponse.model_validate(task).model_dump(mode="json")
        payload["user"] = _actor(current_user)
        background_tasks.add_task(manager.publish_event, team_id, "task:updated", payload)

    return TaskResponse.model_validate(task)


@router.patch("/{task_id}/move", response_model=TaskResponse)
async def move_task(
    project_id: uuid.UUID,
    task_id: uuid.UUID,
    data: TaskMove,
    background_tasks: BackgroundTasks,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    service = TaskService(db)
    task = await service.move_task(task_id, current_user.id, data, project_id=project_id)

    team_id = await _team_id_for(db, project_id)
    if team_id:
        background_tasks.add_task(
            manager.publish_event,
            team_id,
            "task:moved",
            {
                "task_id": str(task.id),
                "new_status": task.status,
                "position": task.position,
                "user": _actor(current_user),
            },
        )

    return TaskResponse.model_validate(task)


@router.patch("/{task_id}/assign", response_model=TaskResponse)
async def assign_task(
    project_id: uuid.UUID,
    task_id: uuid.UUID,
    data: TaskAssign,
    background_tasks: BackgroundTasks,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    service = TaskService(db)
    task = await service.assign_task(task_id, current_user.id, data, project_id=project_id)

    team_id = await _team_id_for(db, project_id)
    if team_id:
        payload = TaskResponse.model_validate(task).model_dump(mode="json")
        payload["user"] = _actor(current_user)
        background_tasks.add_task(manager.publish_event, team_id, "task:updated", payload)

    return TaskResponse.model_validate(task)


@router.post("/{task_id}/priority", response_model=TaskPriorityResponse)
async def get_task_priority(
    project_id: uuid.UUID,
    task_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    service = TaskService(db)
    task = await service.get_task(task_id, current_user.id)
    if not task or str(task.project_id) != str(project_id):
        raise HTTPException(status_code=404, detail="Task not found")

    ai_service = AIService()
    try:
        request = TaskPriorityRequest(
            task_title="Task",
            due_date=task.due_date.isoformat() if task.due_date else None,
            assignee_workload=0,
            project_velocity=0.0
        )
        response = await ai_service.score_task_priority(request)
    finally:
        await ai_service.close()

    return response


@router.delete("/{task_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_task(
    project_id: uuid.UUID,
    task_id: uuid.UUID,
    background_tasks: BackgroundTasks,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    service = TaskService(db)
    task = await service.get_task(task_id, current_user.id)
    if not task or str(task.project_id) != str(project_id):
        raise HTTPException(status_code=404, detail="Task not found in this project")
    await service.delete_task(task_id, current_user.id)

    team_id = await _team_id_for(db, project_id)
    if team_id:
        background_tasks.add_task(
            manager.publish_event,
            team_id,
            "task:deleted",
            {"task_id": str(task_id), "user": _actor(current_user)},
        )
