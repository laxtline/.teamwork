from secrets import compare_digest

from fastapi import Depends, FastAPI, HTTPException, Request
from groq_client import groq_client, settings
from prompts import STANDUP_SYSTEM_PROMPT, TASK_PRIORITY_SYSTEM_PROMPT
from schemas import (
    StandupSummaryRequest,
    StandupSummaryResponse,
    TaskPriorityRequest,
    TaskPriorityResponse,
    ProjectSummaryRequest,
    ProjectSummaryResponse,
)


app = FastAPI(title="TeamPulse AI Service", version="1.0.0")


@app.get("/health")
async def health_check():
    return {"status": "ok", "service": "teampulse-ai"}


def require_backend(request: Request):
    secret = settings.AI_SERVICE_SECRET
    if not secret:
        raise HTTPException(status_code=503, detail="AI service key is unset")
    if not compare_digest(request.headers.get("X-AI-Service-Key", "").encode(), secret.encode()):
        raise HTTPException(status_code=401, detail="Backend authorization required")


@app.post("/standup-summary", response_model=StandupSummaryResponse, dependencies=[Depends(require_backend)])
async def generate_standup_summary(request: StandupSummaryRequest):
    activities_text = "\n".join([
        f"- {a['action'].title()}: {a.get('task_title', 'Unknown')} ({a.get('task_status', 'unknown')}) at {a.get('timestamp', '')}"
        for a in request.activities
    ])

    user_prompt = f"""Generate a standup summary for {request.user_name} on {request.date}.

Activities:
{activities_text if activities_text else "No activities recorded."}

Format:
SUMMARY: <concise summary>
PRIORITIES:
1. <priority 1>
2. <priority 2>
3. <priority 3>"""

    try:
        content = await groq_client.chat_completion(
            messages=[
                {"role": "system", "content": STANDUP_SYSTEM_PROMPT},
                {"role": "user", "content": user_prompt}
            ],
            temperature=0.3,
            max_tokens=800
        )

        content = content.replace("**", "")
        summary = ""
        priorities = []

        for raw_line in content.split("\n"):
            line = raw_line.strip()
            if line.upper().startswith("SUMMARY:"):
                summary = line.split(":", 1)[1].strip()
            elif line[:2] in ("1.", "2.", "3.") or line[:2] in ("1)", "2)", "3)"):
                priorities.append(line[2:].strip())
            elif line.startswith(("- ", "* ")):
                priorities.append(line[2:].strip())

        if not summary:
            raise ValueError("Missing standup summary")
        if not priorities:
            priorities = [
                "Review in-progress tasks",
                "Check upcoming due dates",
                "Sync with team on priorities"
            ]

        return StandupSummaryResponse(summary=summary, priorities=priorities[:3], source='ai')

    except Exception as exc:
        print(f"Groq standup summary failed ({type(exc).__name__})")
        completed = sum(1 for a in request.activities if a.get("action") == "completed")
        moved = sum(1 for a in request.activities if a.get("action") == "moved")

        parts = []
        if completed:
            parts.append(f"Completed {completed} task{'s' if completed > 1 else ''}")
        if moved:
            parts.append(f"Moved {moved} task{'s' if moved > 1 else ''}")

        summary = ", ".join(parts) + ". Blocker status unknown." if parts else "No activity recorded. Blocker status unknown."
        priorities = [
            "Review in-progress tasks",
            "Check upcoming due dates",
            "Sync with team on priorities"
        ]

        return StandupSummaryResponse(summary=summary, priorities=priorities, source='rules')


@app.post("/project-summary", response_model=ProjectSummaryResponse, dependencies=[Depends(require_backend)])
async def project_summary(request: ProjectSummaryRequest):
    statuses = ", ".join(f"{name}: {count}" for name, count in request.status_counts.items()) or "none"

    user_prompt = f"""Write a status summary for the project {request.project_name}.

Total tasks: {request.total_tasks}
By status: {statuses}
Story points delivered: {request.done_points} of {request.total_points}
Overdue tasks: {request.overdue}

Reply with one short paragraph (2-3 sentences) of plain prose. No headings,
no bullet points, no markdown. Treat blocker status as unknown."""

    fallback = (
        f"{request.project_name} has {request.total_tasks} tasks with "
        f"{request.done_points} of {request.total_points} story points delivered"
        + (f" and {request.overdue} overdue." if request.overdue else " and nothing overdue.")
        + " Blocker status unknown."
    )

    try:
        content = await groq_client.chat_completion(
            messages=[
                {"role": "system", "content": "You are a concise engineering project analyst."},
                {"role": "user", "content": user_prompt},
            ],
            temperature=0.4,
            max_tokens=500,
        )
        content = content.strip()
        return ProjectSummaryResponse(summary=content, source='ai')
    except Exception as exc:
        print(f"Groq project summary failed ({type(exc).__name__})")
        return ProjectSummaryResponse(summary=fallback, source='rules')


@app.post("/task-priority", response_model=TaskPriorityResponse, dependencies=[Depends(require_backend)])
async def score_task_priority(request: TaskPriorityRequest):
    user_prompt = f"""Score this task priority 1-10.

Task: {request.task_title}
Description: {request.task_description or 'No description'}
Due date: {request.due_date or 'No due date'}
Assignee workload: {request.assignee_workload} tasks
Project velocity: {request.project_velocity} points/sprint

Scoring factors:
- Due date proximity (0-3 pts): sooner = higher
- Assignee workload inverse (0-2 pts): less busy = higher
- Project velocity context (0-2 pts): faster project = higher
- Keyword urgency (0-3 pts): blocker, critical, urgent, security = higher

Format:
SCORE: <1-10>
REASONING: <explanation>
ACTION: <Do now | Schedule this week | Delegate | Defer>"""

    try:
        content = await groq_client.chat_completion(
            messages=[
                {"role": "system", "content": TASK_PRIORITY_SYSTEM_PROMPT},
                {"role": "user", "content": user_prompt}
            ],
            temperature=0.3,
            max_tokens=600
        )

        content = content.replace("**", "")
        score = None
        reasoning = ""
        action = ""

        for raw_line in content.split("\n"):
            line = raw_line.strip()
            upper = line.upper()
            if upper.startswith("SCORE:"):
                try:
                    score = int(line.split(":", 1)[1].strip().split()[0])
                except Exception:
                    pass
            elif upper.startswith("REASONING:"):
                reasoning = line.split(":", 1)[1].strip()
            elif upper.startswith("ACTION:"):
                action = line.split(":", 1)[1].strip()

        if score is None or not reasoning:
            raise ValueError("Incomplete priority response")

        return TaskPriorityResponse(score=score, reasoning=reasoning, suggested_action=action)

    except Exception as exc:
        print(f"Groq task priority failed ({type(exc).__name__})")
        score = 5
        if request.due_date:
            from datetime import datetime, timezone
            try:
                due = datetime.fromisoformat(request.due_date.replace('Z', '+00:00'))
                days_until = (due - datetime.now(timezone.utc)).days
                if days_until <= 1:
                    score += 3
                elif days_until <= 3:
                    score += 2
                elif days_until <= 7:
                    score += 1
            except Exception:
                pass

        if request.assignee_workload > 7:
            score -= 1

        score = max(1, min(10, score))

        if score >= 8:
            action = "Do now"
        elif score >= 6:
            action = "Schedule this week"
        elif score >= 4:
            action = "Delegate"
        else:
            action = "Defer"

        reasoning = f"Heuristic scoring: due date proximity, assignee workload ({request.assignee_workload}), project velocity ({request.project_velocity})"

        return TaskPriorityResponse(score=score, reasoning=reasoning, suggested_action=action)


@app.get("/insights/{project_id}", dependencies=[Depends(require_backend)])
async def get_project_insights(project_id: str):
    return {
        "project_id": project_id,
        "velocity_trend": [],
        "workload_distribution": [],
        "ai_summary": "AI insights not yet implemented for this endpoint"
    }