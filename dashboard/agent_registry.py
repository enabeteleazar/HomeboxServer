"""Registre persistant des profils d'agents, affectations, missions et sessions.

Le registre des projets reste celui de srvctl. Les affectations référencent le
nom du projet sans recopier sa configuration ni son chemin.
"""
from __future__ import annotations

import json
import uuid
from datetime import datetime, timezone
from typing import Any

from srvctl import journal

SCHEMA = """
CREATE TABLE IF NOT EXISTS agent_profiles (
    id TEXT PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    role TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    capabilities_json TEXT NOT NULL DEFAULT '[]',
    enabled INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS project_assignments (
    id TEXT PRIMARY KEY,
    agent_id TEXT NOT NULL REFERENCES agent_profiles(id) ON DELETE CASCADE,
    project_name TEXT NOT NULL,
    role TEXT NOT NULL,
    responsibility TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL CHECK(status IN ('proposed','active','paused','ended')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(agent_id, project_name)
);
CREATE INDEX IF NOT EXISTS idx_assignments_project ON project_assignments(project_name, status);
CREATE TABLE IF NOT EXISTS agent_tasks (
    id TEXT PRIMARY KEY,
    agent_id TEXT NOT NULL REFERENCES agent_profiles(id) ON DELETE CASCADE,
    assignment_id TEXT REFERENCES project_assignments(id) ON DELETE SET NULL,
    project_name TEXT,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    priority TEXT NOT NULL DEFAULT 'normal' CHECK(priority IN ('low','normal','high','urgent')),
    status TEXT NOT NULL DEFAULT 'backlog' CHECK(status IN ('backlog','ready','in_progress','blocked','review','done','cancelled')),
    due_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_agent_tasks_agent ON agent_tasks(agent_id, status);
CREATE INDEX IF NOT EXISTS idx_agent_tasks_project ON agent_tasks(project_name, status);
CREATE TABLE IF NOT EXISTS agent_sessions (
    id TEXT PRIMARY KEY,
    agent_id TEXT NOT NULL REFERENCES agent_profiles(id) ON DELETE CASCADE,
    assignment_id TEXT REFERENCES project_assignments(id) ON DELETE SET NULL,
    task_id TEXT REFERENCES agent_tasks(id) ON DELETE SET NULL,
    project_name TEXT,
    runtime TEXT NOT NULL DEFAULT 'claude-code',
    runtime_session_id TEXT,
    cwd TEXT,
    branch TEXT,
    status TEXT NOT NULL CHECK(status IN ('starting','running','waiting','completed','failed','stopped')),
    cost_usd REAL,
    pid INTEGER,
    started_at TEXT NOT NULL,
    finished_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_agent_sessions_agent ON agent_sessions(agent_id, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_agent_sessions_project ON agent_sessions(project_name, started_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_agent_sessions_runtime_identity ON agent_sessions(runtime, runtime_session_id) WHERE runtime_session_id IS NOT NULL;
CREATE TABLE IF NOT EXISTS agent_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_type TEXT NOT NULL,
    agent_id TEXT REFERENCES agent_profiles(id) ON DELETE SET NULL,
    project_name TEXT,
    entity_id TEXT,
    payload_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_agent_events_created ON agent_events(created_at DESC);
"""

def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")

BUILTIN_AGENTS = (
    ("thomas", "Thomas", "Coordinateur", "Coordination des agents, priorisation et validation des travaux.", ["coordination", "planning", "review"]),
    ("donald", "Donald", "Développeur", "Développement applicatif, architecture et intégration.", ["python", "typescript", "backend", "frontend", "tests"]),
    ("hedy", "Hedy", "DevOps", "Déploiement, CI/CD, exploitation et fiabilité.", ["devops", "linux", "docker", "ci-cd", "monitoring"]),
    ("hugo", "Hugo", "Communication & croissance", "Communication produit, documentation publique et croissance.", ["communication", "content", "growth", "documentation"]),
    ("friday", "F.R.I.D.A.Y.", "Infrastructure & opérations", "Infrastructure, tests, automatisation et opérations.", ["infrastructure", "tests", "automation", "operations"]),
    ("jarvis", "JARVIS", "Sécurité", "Surveillance et protection du serveur, avec permissions minimales.", ["security", "audit", "monitoring"]),
)


def ensure_builtin_agents() -> None:
    """Crée les six identités canoniques sans écraser les profils déjà configurés."""
    now = now_iso()
    with journal.connect() as conn:
        for slug, name, role, description, capabilities in BUILTIN_AGENTS:
            agent_id = str(uuid.uuid5(uuid.NAMESPACE_URL, f"homeboxserver:agent:{slug}"))
            conn.execute(
                "INSERT OR IGNORE INTO agent_profiles(id,slug,name,role,description,capabilities_json,created_at,updated_at) "
                "VALUES(?,?,?,?,?,?,?,?)",
                (agent_id, slug, name, role, description, json.dumps(capabilities, ensure_ascii=False), now, now),
            )
        for slug, name, role, description, capabilities in BUILTIN_AGENTS:
            row = conn.execute("SELECT id FROM agent_profiles WHERE slug=?", (slug,)).fetchone()
            if row:
                _event_if_missing(conn, row["id"], slug, role)


def _event_if_missing(conn, agent_id: str, slug: str, role: str) -> None:
    exists = conn.execute(
        "SELECT 1 FROM agent_events WHERE event_type='agent.profile.seeded' AND entity_id=? LIMIT 1",
        (agent_id,),
    ).fetchone()
    if not exists:
        _event(conn, "agent.profile.seeded", agent_id, None, agent_id, {"slug": slug, "role": role})


def init_db() -> None:
    with journal.connect() as conn:
        conn.executescript(SCHEMA)
    ensure_builtin_agents()

def _dict(row: Any) -> dict | None:
    if row is None:
        return None
    data = dict(row)
    for key in ("capabilities_json", "payload_json"):
        if key in data:
            data[key.removesuffix("_json")] = json.loads(data.pop(key) or "[]")
    for key in ("enabled",):
        if key in data:
            data[key] = bool(data[key])
    return data

def _event(conn, event_type: str, agent_id: str | None, project_name: str | None, entity_id: str | None, payload: dict) -> None:
    conn.execute(
        "INSERT INTO agent_events(event_type,agent_id,project_name,entity_id,payload_json,created_at) VALUES(?,?,?,?,?,?)",
        (event_type, agent_id, project_name, entity_id, json.dumps(payload, ensure_ascii=False), now_iso()),
    )

def list_agents() -> list[dict]:
    with journal.connect() as conn:
        rows = conn.execute("SELECT * FROM agent_profiles ORDER BY name COLLATE NOCASE").fetchall()
    return [_dict(r) for r in rows]

def get_agent(agent_id: str) -> dict | None:
    with journal.connect() as conn:
        row = conn.execute("SELECT * FROM agent_profiles WHERE id=? OR slug=?", (agent_id, agent_id)).fetchone()
    return _dict(row)

def create_agent(slug: str, name: str, role: str, description: str = "", capabilities: list[str] | None = None) -> dict:
    now, agent_id = now_iso(), str(uuid.uuid4())
    with journal.connect() as conn:
        conn.execute(
            "INSERT INTO agent_profiles(id,slug,name,role,description,capabilities_json,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)",
            (agent_id, slug, name, role, description, json.dumps(capabilities or [], ensure_ascii=False), now, now),
        )
        _event(conn, "agent.profile.created", agent_id, None, agent_id, {"slug": slug, "role": role})
        row = conn.execute("SELECT * FROM agent_profiles WHERE id=?", (agent_id,)).fetchone()
    return _dict(row)

def list_assignments(project_name: str | None = None, agent_id: str | None = None) -> list[dict]:
    clauses, params = [], []
    if project_name:
        clauses.append("a.project_name=?"); params.append(project_name)
    if agent_id:
        clauses.append("a.agent_id=?"); params.append(agent_id)
    where = (" WHERE " + " AND ".join(clauses)) if clauses else ""
    with journal.connect() as conn:
        rows = conn.execute(
            "SELECT a.*, p.slug AS agent_slug, p.name AS agent_name FROM project_assignments a "
            "JOIN agent_profiles p ON p.id=a.agent_id" + where + " ORDER BY p.name,a.project_name", params
        ).fetchall()
    return [dict(r) for r in rows]

def assign_agent(agent_id: str, project_name: str, role: str, responsibility: str = "", status: str = "active") -> dict:
    now, assignment_id = now_iso(), str(uuid.uuid4())
    with journal.connect() as conn:
        agent = conn.execute("SELECT id FROM agent_profiles WHERE id=? OR slug=?", (agent_id, agent_id)).fetchone()
        if not agent:
            raise LookupError("Profil d'agent inconnu.")
        existing = conn.execute("SELECT id FROM project_assignments WHERE agent_id=? AND project_name=?", (agent["id"], project_name)).fetchone()
        if existing:
            conn.execute("UPDATE project_assignments SET role=?,responsibility=?,status=?,updated_at=? WHERE id=?",
                         (role, responsibility, status, now, existing["id"]))
            assignment_id = existing["id"]
            event = "project.assignment.updated"
        else:
            conn.execute("INSERT INTO project_assignments(id,agent_id,project_name,role,responsibility,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)",
                         (assignment_id, agent["id"], project_name, role, responsibility, status, now, now))
            event = "project.assignment.created"
        _event(conn, event, agent["id"], project_name, assignment_id, {"role": role, "status": status})
        row = conn.execute("SELECT * FROM project_assignments WHERE id=?", (assignment_id,)).fetchone()
    return dict(row)

def update_assignment(assignment_id: str, status: str | None = None, role: str | None = None, responsibility: str | None = None) -> dict | None:
    fields, values = [], []
    for key, value in (("status", status), ("role", role), ("responsibility", responsibility)):
        if value is not None:
            fields.append(f"{key}=?"); values.append(value)
    if not fields:
        raise ValueError("Aucune modification fournie.")
    fields.append("updated_at=?"); values.append(now_iso()); values.append(assignment_id)
    with journal.connect() as conn:
        old = conn.execute("SELECT * FROM project_assignments WHERE id=?", (assignment_id,)).fetchone()
        if not old: return None
        conn.execute(f"UPDATE project_assignments SET {','.join(fields)} WHERE id=?", values)
        _event(conn, "project.assignment.updated" if status != "ended" else "project.assignment.ended",
               old["agent_id"], old["project_name"], assignment_id, {"status": status, "role": role})
        return dict(conn.execute("SELECT * FROM project_assignments WHERE id=?", (assignment_id,)).fetchone())

def create_task(agent_id: str, title: str, description: str = "", project_name: str | None = None,
                assignment_id: str | None = None, priority: str = "normal", due_at: str | None = None) -> dict:
    task_id, now = str(uuid.uuid4()), now_iso()
    with journal.connect() as conn:
        agent = conn.execute("SELECT id FROM agent_profiles WHERE id=? OR slug=?", (agent_id, agent_id)).fetchone()
        if not agent: raise LookupError("Profil d'agent inconnu.")
        if assignment_id:
            assignment = conn.execute("SELECT * FROM project_assignments WHERE id=? AND agent_id=?", (assignment_id, agent["id"])).fetchone()
            if not assignment: raise ValueError("L'affectation ne correspond pas à cet agent.")
            if project_name and project_name != assignment["project_name"]: raise ValueError("Projet incohérent avec l'affectation.")
            project_name = assignment["project_name"]
        conn.execute("INSERT INTO agent_tasks(id,agent_id,assignment_id,project_name,title,description,priority,status,due_at,created_at,updated_at) VALUES(?,?,?,?,?,?,?,'backlog',?,?,?)",
                     (task_id, agent["id"], assignment_id, project_name, title, description, priority, due_at, now, now))
        _event(conn, "agent.task.created", agent["id"], project_name, task_id, {"title": title, "priority": priority})
        return dict(conn.execute("SELECT * FROM agent_tasks WHERE id=?", (task_id,)).fetchone())

def list_tasks(agent_id: str | None = None, project_name: str | None = None) -> list[dict]:
    clauses, params = [], []
    if agent_id: clauses.append("agent_id=?"); params.append(agent_id)
    if project_name: clauses.append("project_name=?"); params.append(project_name)
    where = (" WHERE " + " AND ".join(clauses)) if clauses else ""
    with journal.connect() as conn:
        rows = conn.execute("SELECT * FROM agent_tasks" + where + " ORDER BY created_at DESC", params).fetchall()
    return [dict(r) for r in rows]

def update_task(task_id: str, status: str | None = None, priority: str | None = None) -> dict | None:
    fields, values = [], []
    if status is not None: fields.append("status=?"); values.append(status)
    if priority is not None: fields.append("priority=?"); values.append(priority)
    if not fields: raise ValueError("Aucune modification fournie.")
    fields.append("updated_at=?"); values.extend([now_iso(), task_id])
    with journal.connect() as conn:
        old = conn.execute("SELECT * FROM agent_tasks WHERE id=?", (task_id,)).fetchone()
        if not old: return None
        conn.execute(f"UPDATE agent_tasks SET {','.join(fields)} WHERE id=?", values)
        if status == "in_progress": event = "agent.task.started"
        elif status == "done": event = "agent.task.completed"
        else: event = "agent.task.updated"
        _event(conn, event, old["agent_id"], old["project_name"], task_id, {"status": status, "priority": priority})
        return dict(conn.execute("SELECT * FROM agent_tasks WHERE id=?", (task_id,)).fetchone())

def list_sessions(agent_id: str | None = None, project_name: str | None = None) -> list[dict]:
    clauses, params = [], []
    if agent_id: clauses.append("agent_id=?"); params.append(agent_id)
    if project_name: clauses.append("project_name=?"); params.append(project_name)
    where = (" WHERE " + " AND ".join(clauses)) if clauses else ""
    with journal.connect() as conn:
        rows = conn.execute(
            "SELECT s.*, p.name AS agent_name, p.slug AS agent_slug "
            "FROM agent_sessions s JOIN agent_profiles p ON p.id=s.agent_id"
            + where.replace("agent_id=?", "s.agent_id=?").replace("project_name=?", "s.project_name=?")
            + " ORDER BY s.started_at DESC LIMIT 200",
            params,
        ).fetchall()
    return [dict(r) for r in rows]

def record_session(agent_id: str, project_name: str | None, status: str, runtime_session_id: str | None = None,
                   assignment_id: str | None = None, task_id: str | None = None, cwd: str | None = None,
                   branch: str | None = None, runtime: str = "claude-code", pid: int | None = None) -> dict:
    session_id, now = str(uuid.uuid4()), now_iso()
    with journal.connect() as conn:
        agent = conn.execute("SELECT id FROM agent_profiles WHERE id=? OR slug=?", (agent_id, agent_id)).fetchone()
        if not agent: raise LookupError("Profil d'agent inconnu.")
        if assignment_id:
            assignment = conn.execute("SELECT * FROM project_assignments WHERE id=? AND agent_id=?", (assignment_id, agent["id"])).fetchone()
            if not assignment: raise ValueError("Affectation invalide pour cet agent.")
            if project_name and project_name != assignment["project_name"]: raise ValueError("Projet incohérent avec l'affectation.")
            project_name = assignment["project_name"]
        if task_id:
            task = conn.execute("SELECT * FROM agent_tasks WHERE id=? AND agent_id=?", (task_id, agent["id"])).fetchone()
            if not task: raise ValueError("La mission ne correspond pas à cet agent.")
            if project_name and task["project_name"] and project_name != task["project_name"]:
                raise ValueError("Projet incohérent avec la mission.")
            project_name = project_name or task["project_name"]
        conn.execute("INSERT INTO agent_sessions(id,agent_id,assignment_id,task_id,project_name,runtime,runtime_session_id,cwd,branch,status,pid,started_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
                     (session_id, agent["id"], assignment_id, task_id, project_name, runtime, runtime_session_id, cwd, branch, status, pid, now))
        _event(conn, "agent.session.started" if status in ("starting","running") else "agent.session.recorded",
               agent["id"], project_name, session_id, {"status": status, "task_id": task_id})
        return dict(conn.execute("SELECT * FROM agent_sessions WHERE id=?", (session_id,)).fetchone())


def sync_runtime_session(*, slug: str, name: str, role: str, runtime: str,
                         runtime_session_id: str, status: str, project_name: str | None = None,
                         cwd: str | None = None, branch: str | None = None,
                         pid: int | None = None, cost_usd: float | None = None,
                         description: str = "", capabilities: list[str] | None = None) -> dict:
    """Synchronise une identité runtime et sa session sans doublon ni bruit d'audit.

    Une session runtime conserve son identifiant interne. Un scan identique ne crée
    ni mise à jour ni événement supplémentaire.
    """
    if not runtime_session_id:
        raise ValueError("runtime_session_id est obligatoire.")
    if status not in ("starting", "running", "waiting", "completed", "failed", "stopped"):
        raise ValueError("Statut de session invalide.")
    now = now_iso()
    terminal = status in ("completed", "failed", "stopped")
    with journal.connect() as conn:
        agent = conn.execute("SELECT * FROM agent_profiles WHERE slug=?", (slug,)).fetchone()
        if agent:
            agent_id = agent["id"]
            profile_changed = (
                agent["name"] != name or agent["role"] != role
                or agent["description"] != description
                or agent["capabilities_json"] != json.dumps(capabilities or [], ensure_ascii=False)
            )
            if profile_changed:
                conn.execute(
                    "UPDATE agent_profiles SET name=?,role=?,description=?,capabilities_json=?,updated_at=? WHERE id=?",
                    (name, role, description, json.dumps(capabilities or [], ensure_ascii=False), now, agent_id),
                )
        else:
            agent_id = str(uuid.uuid4())
            conn.execute(
                "INSERT INTO agent_profiles(id,slug,name,role,description,capabilities_json,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)",
                (agent_id, slug, name, role, description, json.dumps(capabilities or [], ensure_ascii=False), now, now),
            )
            _event(conn, "agent.profile.discovered", agent_id, project_name, agent_id,
                   {"slug": slug, "runtime": runtime})
        existing = conn.execute(
            "SELECT * FROM agent_sessions WHERE runtime=? AND runtime_session_id=?",
            (runtime, runtime_session_id),
        ).fetchone()
        if existing:
            if existing["agent_id"] != agent_id:
                raise ValueError("Cette session runtime est déjà associée à un autre profil.")
            changed = any((
                existing["project_name"] != project_name,
                existing["cwd"] != cwd,
                existing["branch"] != branch,
                existing["status"] != status,
                existing["pid"] != pid,
                cost_usd is not None and existing["cost_usd"] != cost_usd,
            ))
            session_id = existing["id"]
            if changed:
                finished_at = (existing["finished_at"] or now) if terminal else None
                conn.execute(
                    "UPDATE agent_sessions SET project_name=?,cwd=?,branch=?,status=?,pid=?,"
                    "cost_usd=COALESCE(?,cost_usd),finished_at=? WHERE id=?",
                    (project_name, cwd, branch, status, pid, cost_usd, finished_at, session_id),
                )
                _event(conn, "agent.session.synced", agent_id, project_name, session_id,
                       {"runtime": runtime, "runtime_session_id": runtime_session_id, "status": status})
        else:
            session_id = str(uuid.uuid4())
            finished_at = now if terminal else None
            conn.execute(
                "INSERT INTO agent_sessions(id,agent_id,project_name,runtime,runtime_session_id,cwd,branch,status,cost_usd,pid,started_at,finished_at) "
                "VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
                (session_id, agent_id, project_name, runtime, runtime_session_id,
                 cwd, branch, status, cost_usd, pid, now, finished_at),
            )
            _event(conn, "agent.session.discovered", agent_id, project_name, session_id,
                   {"runtime": runtime, "runtime_session_id": runtime_session_id, "status": status})
        session = dict(conn.execute("SELECT * FROM agent_sessions WHERE id=?", (session_id,)).fetchone())
        profile = _dict(conn.execute("SELECT * FROM agent_profiles WHERE id=?", (agent_id,)).fetchone())
    return {"agent": profile, "session": session}

def recent_events(limit: int = 100) -> list[dict]:
    with journal.connect() as conn:
        rows = conn.execute("SELECT * FROM agent_events ORDER BY id DESC LIMIT ?", (max(1, min(limit, 500)),)).fetchall()
    out = []
    for row in rows:
        item = dict(row); item["payload"] = json.loads(item.pop("payload_json") or "{}"); out.append(item)
    return out


def update_session(session_id: str, status: str, cost_usd: float | None = None) -> dict | None:
    finished = now_iso() if status in ("completed", "failed", "stopped") else None
    with journal.connect() as conn:
        old = conn.execute("SELECT * FROM agent_sessions WHERE id=?", (session_id,)).fetchone()
        if not old:
            return None
        conn.execute(
            "UPDATE agent_sessions SET status=?,cost_usd=COALESCE(?,cost_usd),finished_at=? WHERE id=?",
            (status, cost_usd, finished, session_id),
        )
        event = {
            "running": "agent.session.started",
            "waiting": "agent.session.waiting",
            "completed": "agent.session.completed",
            "failed": "agent.session.failed",
            "stopped": "agent.session.stopped",
        }[status]
        _event(conn, event, old["agent_id"], old["project_name"], session_id, {"status": status, "cost_usd": cost_usd})
        return dict(conn.execute("SELECT * FROM agent_sessions WHERE id=?", (session_id,)).fetchone())
