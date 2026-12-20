"""API sécurisée du registre Agents / Projets / Missions / Sessions."""
from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

import agent_registry as registry
import claude_runtime
import services
from auth import require_token

router = APIRouter(prefix="/api/v1", tags=["agents"], dependencies=[Depends(require_token)])

Slug = Field(pattern=r"^[a-z0-9][a-z0-9_.-]{1,63}$")
Name = Field(min_length=1, max_length=100)
ShortText = Field(default="", max_length=2000)

class AgentCreate(BaseModel):
    slug: str = Slug
    name: str = Name
    role: str = Field(min_length=1, max_length=100)
    description: str = ShortText
    capabilities: list[str] = Field(default_factory=list, max_length=50)

class AssignmentCreate(BaseModel):
    agent_id: str = Field(min_length=1, max_length=100)
    project_name: str = Field(min_length=1, max_length=120)
    role: str = Field(min_length=1, max_length=100)
    responsibility: str = ShortText
    status: Literal["proposed", "active", "paused"] = "active"

class AssignmentUpdate(BaseModel):
    status: Literal["proposed", "active", "paused", "ended"] | None = None
    role: str | None = Field(default=None, min_length=1, max_length=100)
    responsibility: str | None = Field(default=None, max_length=2000)

class TaskCreate(BaseModel):
    agent_id: str = Field(min_length=1, max_length=100)
    title: str = Field(min_length=1, max_length=200)
    description: str = Field(default="", max_length=10000)
    project_name: str | None = Field(default=None, max_length=120)
    assignment_id: str | None = None
    priority: Literal["low", "normal", "high", "urgent"] = "normal"
    due_at: str | None = None

class TaskUpdate(BaseModel):
    status: Literal["backlog", "ready", "in_progress", "blocked", "review", "done", "cancelled"] | None = None
    priority: Literal["low", "normal", "high", "urgent"] | None = None

class SessionCreate(BaseModel):
    agent_id: str = Field(min_length=1, max_length=100)
    project_name: str | None = Field(default=None, max_length=120)
    status: Literal["starting", "running", "waiting", "completed", "failed", "stopped"]
    runtime_session_id: str | None = Field(default=None, max_length=200)
    assignment_id: str | None = None
    task_id: str | None = None
    cwd: str | None = Field(default=None, max_length=1000)
    branch: str | None = Field(default=None, max_length=200)
    runtime: str = Field(default="claude-code", max_length=80)
    pid: int | None = Field(default=None, gt=0)


class RuntimeSessionSync(BaseModel):
    agent_slug: str = Field(pattern=r"^[a-z0-9][a-z0-9_.-]{1,63}$")
    agent_name: str = Field(min_length=1, max_length=100)
    agent_role: str = Field(min_length=1, max_length=100)
    description: str = Field(default="", max_length=2000)
    capabilities: list[str] = Field(default_factory=list, max_length=50)
    runtime: Literal["claude-code", "neronos-local"] 
    runtime_session_id: str = Field(min_length=1, max_length=200)
    status: Literal["starting", "running", "waiting", "completed", "failed", "stopped"]
    project_name: str | None = Field(default=None, max_length=120)
    cwd: str | None = Field(default=None, max_length=1000)
    branch: str | None = Field(default=None, max_length=200)
    pid: int | None = Field(default=None, gt=0)
    cost_usd: float | None = Field(default=None, ge=0)

def _project_exists(name: str) -> bool:
    try:
        return any(p.get("name") == name for p in services.list_projects())
    except Exception:
        return False

def _known_project(name: str | None) -> None:
    if name and not _project_exists(name):
        raise HTTPException(404, detail=f"Projet absent du registre HomeboxServer : {name}")


@router.post("/runtime/sessions/sync")
def sync_runtime_session(payload: RuntimeSessionSync):
    """Point d'entrée idempotent des adaptateurs runtime internes."""
    _known_project(payload.project_name)
    try:
        return registry.sync_runtime_session(
            slug=payload.agent_slug, name=payload.agent_name, role=payload.agent_role,
            description=payload.description, capabilities=payload.capabilities,
            runtime=payload.runtime, runtime_session_id=payload.runtime_session_id,
            status=payload.status, project_name=payload.project_name, cwd=payload.cwd,
            branch=payload.branch, pid=payload.pid, cost_usd=payload.cost_usd,
        )
    except ValueError as exc:
        raise HTTPException(409, detail=str(exc)) from exc

@router.get("/agents")
def list_agents():
    return registry.list_agents()

@router.post("/agents", status_code=201)
def create_agent(payload: AgentCreate):
    try:
        return registry.create_agent(**payload.model_dump())
    except Exception as exc:
        if "UNIQUE constraint failed" in str(exc):
            raise HTTPException(409, detail="Ce slug d'agent existe déjà.") from exc
        raise

@router.get("/agents/{agent_id}")
def get_agent(agent_id: str):
    agent = registry.get_agent(agent_id)
    if not agent:
        raise HTTPException(404, detail="Agent inconnu.")
    return {
        **agent,
        "assignments": registry.list_assignments(agent_id=agent["id"]),
        "tasks": registry.list_tasks(agent_id=agent["id"]),
        "sessions": registry.list_sessions(agent_id=agent["id"]),
    }

@router.get("/assignments")
def list_assignments(project: str | None = None, agent_id: str | None = None):
    _known_project(project)
    return registry.list_assignments(project_name=project, agent_id=agent_id)

@router.post("/assignments", status_code=201)
def assign_agent(payload: AssignmentCreate):
    _known_project(payload.project_name)
    try:
        return registry.assign_agent(**payload.model_dump())
    except LookupError as exc:
        raise HTTPException(404, detail=str(exc)) from exc

@router.patch("/assignments/{assignment_id}")
def update_assignment(assignment_id: str, payload: AssignmentUpdate):
    changes = payload.model_dump(exclude_unset=True)
    if not changes:
        raise HTTPException(422, detail="Aucune modification fournie.")
    try:
        item = registry.update_assignment(assignment_id, **changes)
    except ValueError as exc:
        raise HTTPException(422, detail=str(exc)) from exc
    if not item:
        raise HTTPException(404, detail="Affectation inconnue.")
    return item

@router.get("/tasks")
def list_tasks(agent_id: str | None = None, project: str | None = None):
    _known_project(project)
    return registry.list_tasks(agent_id=agent_id, project_name=project)

@router.post("/tasks", status_code=201)
def create_task(payload: TaskCreate):
    _known_project(payload.project_name)
    try:
        return registry.create_task(**payload.model_dump())
    except LookupError as exc:
        raise HTTPException(404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(422, detail=str(exc)) from exc

@router.patch("/tasks/{task_id}")
def update_task(task_id: str, payload: TaskUpdate):
    changes = payload.model_dump(exclude_unset=True)
    if not changes:
        raise HTTPException(422, detail="Aucune modification fournie.")
    try:
        item = registry.update_task(task_id, **changes)
    except ValueError as exc:
        raise HTTPException(422, detail=str(exc)) from exc
    if not item:
        raise HTTPException(404, detail="Mission inconnue.")
    return item

@router.get("/sessions")
def list_sessions(agent_id: str | None = None, project: str | None = None):
    _known_project(project)
    return registry.list_sessions(agent_id=agent_id, project_name=project)

@router.post("/sessions", status_code=201)
def record_session(payload: SessionCreate):
    _known_project(payload.project_name)
    try:
        return registry.record_session(**payload.model_dump())
    except LookupError as exc:
        raise HTTPException(404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(422, detail=str(exc)) from exc

@router.get("/events")
def list_events(limit: int = 100):
    return registry.recent_events(limit)

class SessionUpdate(BaseModel):
    status: Literal["running", "waiting", "completed", "failed", "stopped"]
    cost_usd: float | None = Field(default=None, ge=0)

@router.patch("/sessions/{session_id}")
def update_session(session_id: str, payload: SessionUpdate):
    try:
        item = registry.update_session(session_id, payload.status, payload.cost_usd)
    except ValueError as exc:
        raise HTTPException(422, detail=str(exc)) from exc
    if not item:
        raise HTTPException(404, detail="Session inconnue.")
    return item


@router.get("/runtime/claude/sessions")
def discover_claude_sessions():
    """Découverte en lecture seule des transcripts Claude Code locaux."""
    sessions = claude_runtime.discover_sessions()
    return {
        "count": len(sessions),
        "sessions": [
            {
                key: value for key, value in session.items()
                if key not in ("lastPromptFull", "lastMessageFull", "mtimeMs", "claudeProjectDir")
            }
            for session in sessions
        ],
    }


class RuntimeSessionAssign(BaseModel):
    agent_slug: str = Field(pattern=r"^[a-z0-9][a-z0-9_.-]{1,63}$")


def _runtime_status(status: str) -> str:
    return {
        "working": "running",
        "waiting": "waiting",
        "idle": "completed",
        "away": "stopped",
    }[status]


def _sync_discovered_session(session: dict, agent: dict, known_projects: set[str]) -> dict:
    project_name = session.get("projectName")
    if project_name not in known_projects:
        project_name = None
    return registry.sync_runtime_session(
        slug=agent["slug"],
        name=agent["name"],
        role=agent["role"],
        description=agent.get("description", ""),
        capabilities=agent.get("capabilities", []),
        runtime="claude-code",
        runtime_session_id=session["id"],
        status=_runtime_status(session["status"]),
        project_name=project_name,
        cwd=session.get("cwd"),
        branch=session.get("branch"),
        cost_usd=session.get("costUSD"),
    )


@router.post("/runtime/claude/sessions/sync")
def sync_discovered_claude_sessions():
    """Synchronise uniquement les sessions actives identifiées, ou déjà connues.

    Les transcriptions anciennes/inactives ne créent jamais de profils Claude
    artificiels. Une session non attribuable reste visible dans la découverte
    en lecture seule et peut être affectée explicitement via l'endpoint assign.
    """
    sessions = claude_runtime.discover_sessions()
    known_projects = {
        project.get("name")
        for project in services.list_projects()
        if isinstance(project, dict) and project.get("name")
    }
    known_sessions = {
        item.get("runtime_session_id"): item
        for item in registry.list_sessions()
        if item.get("runtime") == "claude-code" and item.get("runtime_session_id")
    }
    profiles = {item["slug"]: item for item in registry.list_agents()}
    normalized = {
        "".join(ch for ch in item["slug"].casefold() if ch.isalnum()): item
        for item in profiles.values()
    }
    synced = 0
    skipped = 0
    pending: list[dict[str, str]] = []
    failures: list[dict[str, str]] = []
    for session in sessions:
        previous = known_sessions.get(session["id"])
        raw_identity = session.get("agentName")
        identity_key = "".join(ch for ch in str(raw_identity or "").casefold() if ch.isalnum())
        agent = profiles.get(identity_key) or normalized.get(identity_key)
        if previous:
            agent = profiles.get(previous.get("agent_slug")) or agent
        # Sans identité explicite, seules les sessions déjà liées sont actualisées.
        # Les sessions away historiques ne sont jamais importées.
        if not agent:
            skipped += 1
            if session["status"] in {"working", "waiting", "idle"}:
                pending.append({"session_id": session["id"], "project": session.get("projectName") or "", "reason": "agent non identifié"})
            continue
        if session["status"] == "away" and not previous:
            skipped += 1
            continue
        try:
            _sync_discovered_session(session, agent, known_projects)
            synced += 1
        except (ValueError, LookupError) as exc:
            failures.append({"session_id": session["id"], "error": str(exc)})
    return {
        "discovered": len(sessions),
        "synced": synced,
        "skipped": skipped,
        "pending_assignment": pending[:100],
        "failed": len(failures),
        "failures": failures[:50],
    }


@router.post("/runtime/claude/sessions/{session_id}/assign")
def assign_discovered_claude_session(session_id: str, payload: RuntimeSessionAssign):
    """Lie explicitement une transcription Claude à un agent permanent."""
    session = next(
        (item for item in claude_runtime.discover_sessions() if item["id"] == session_id),
        None,
    )
    if session is None:
        raise HTTPException(404, detail="Session Claude Code introuvable ou trop ancienne.")
    agent = next((item for item in registry.list_agents() if item["slug"] == payload.agent_slug), None)
    if agent is None:
        raise HTTPException(404, detail="Agent permanent inconnu.")
    known_projects = {
        project.get("name")
        for project in services.list_projects()
        if isinstance(project, dict) and project.get("name")
    }
    try:
        return _sync_discovered_session(session, agent, known_projects)
    except ValueError as exc:
        raise HTTPException(409, detail=str(exc)) from exc
