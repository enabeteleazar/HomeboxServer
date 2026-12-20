"""Découverte native des sessions Claude Code depuis ~/.claude/projects.

Le module est volontairement en lecture seule : il lit les transcriptions JSONL,
résume l'activité et rattache chaque session à son cwd. La synchronisation vers
le registre central est orchestrée par l'API agents_api.py.
"""
from __future__ import annotations

import hashlib
import json
import os
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

CLAUDE_PROJECTS_DIR = Path(
    os.environ.get("CLAUDE_PROJECTS_DIR", str(Path.home() / ".claude" / "projects"))
).expanduser()
PROJECTS_ROOT = Path(os.environ.get("PROJECTS_ROOT", "/srv/Projects")).expanduser()
MAX_AGE_DAYS = max(1, int(os.environ.get("MAX_AGE_DAYS", "30")))
TAIL_BYTES = 512 * 1024
WORKING_MS = 10 * 60 * 1000
TOOL_RUNNING_MS = 2 * 60 * 60 * 1000
IDLE_MS = 24 * 60 * 60 * 1000

AGENT_NAMES = (
    "Ada", "Alan", "Grace", "Linus", "Margaret", "Dennis", "Barbara", "Ken",
    "Hedy", "Edsger", "Frances", "Tim", "Radia", "John", "Katherine",
    "Donald", "Sophie", "Guido", "Anita", "Niklaus",
)


def encode_path(value: str) -> str:
    """Encodage des chemins utilisé par Claude Code pour ses dossiers de sessions."""
    return "".join(char if char.isascii() and char.isalnum() else "-" for char in value)


def _stable_hash(value: str) -> int:
    # Reproduit le FNV-1a JavaScript sur les unités UTF-16, pour garder les mêmes noms.
    result = 2166136261
    encoded = value.encode("utf-16-le", errors="surrogatepass")
    for offset in range(0, len(encoded), 2):
        unit = encoded[offset] | (encoded[offset + 1] << 8)
        result = ((result ^ unit) * 16777619) & 0xFFFFFFFF
    return result


def _clip(value: str | None, limit: int) -> str | None:
    if not value:
        return None
    return value[: limit - 1] + "…" if len(value) > limit else value


def _text_of(content: Any) -> str:
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        return "\n".join(
            str(item.get("text", "")) for item in content
            if isinstance(item, dict) and item.get("type") == "text"
        )
    return ""


def describe_tool(name: str | None, inputs: dict[str, Any] | None = None) -> str:
    inputs = inputs or {}
    file_value = inputs.get("file_path") or inputs.get("path") or inputs.get("notebook_path")
    base = Path(str(file_value)).name if file_value else None
    if name == "Read":
        return f"Lit {base}" if base else "Lit un fichier"
    if name in ("Edit", "MultiEdit"):
        return f"Modifie {base}" if base else "Modifie du code"
    if name == "Write":
        return f"Écrit {base}" if base else "Écrit un fichier"
    if name == "Bash":
        return str(inputs.get("description") or "Lance une commande")
    if name in ("Grep", "Glob"):
        return "Cherche dans le code"
    if name in ("WebSearch", "WebFetch"):
        return "Cherche sur le web"
    if name in ("Agent", "Task"):
        return "Délègue à un sous-agent"
    if name == "TodoWrite":
        return "Planifie ses tâches"
    if name == "AskUserQuestion":
        return "Attend ta réponse"
    if name and name.startswith("mcp__"):
        return f"Outil {name.split('__')[-1]}"
    return f"Utilise {name or 'un outil'}"


def read_tail_events(file: Path, size: int | None = None) -> list[dict[str, Any]]:
    """Lit au plus 512 Kio de fin de JSONL, sans charger les gros transcripts."""
    size = file.stat().st_size if size is None else size
    start = max(0, size - TAIL_BYTES)
    with file.open("rb") as stream:
        stream.seek(start)
        raw = stream.read(size - start)
    lines = raw.decode("utf-8", errors="replace").splitlines()
    if start:
        lines = lines[1:]  # première ligne tronquée
    events: list[dict[str, Any]] = []
    for line in lines:
        if not line:
            continue
        try:
            event = json.loads(line)
        except (json.JSONDecodeError, TypeError):
            continue  # dernière ligne éventuellement en cours d'écriture
        if isinstance(event, dict):
            events.append(event)
    return events


def summarize_session(
    events: list[dict[str, Any]], *, session_id: str, mtime_ms: float, now_ms: float | None = None
) -> dict[str, Any]:
    title = last_prompt = model = branch = agent_name = None
    cost: float | None = None
    last_ts = 0.0
    last_assistant = last_conversational = last_tool = None
    cwds: list[str] = []

    for event in events:
        if event.get("type") == "custom-title" and event.get("customTitle"):
            title = event["customTitle"]
        if event.get("type") == "agent-name" and event.get("agentName"):
            agent_name = str(event["agentName"]).strip()
            if not title:
                title = agent_name
        if event.get("type") == "last-prompt" and event.get("lastPrompt"):
            last_prompt = event["lastPrompt"]
        if event.get("type") == "cost-state" and isinstance(event.get("totalCostUSD"), (int, float)):
            cost = float(event["totalCostUSD"])
        if event.get("gitBranch"):
            branch = event["gitBranch"]
        timestamp = event.get("timestamp")
        if timestamp:
            try:
                parsed = datetime.fromisoformat(str(timestamp).replace("Z", "+00:00")).timestamp() * 1000
                last_ts = max(last_ts, parsed)
            except (ValueError, OverflowError):
                pass
        if event.get("isSidechain"):
            continue
        cwd = event.get("cwd")
        if cwd and (not cwds or cwds[-1] != cwd):
            cwds.append(str(cwd))
        message = event.get("message")
        if event.get("type") == "assistant" and isinstance(message, dict):
            last_assistant = event
            last_conversational = event
            message_model = message.get("model")
            if message_model and not str(message_model).startswith("<"):
                model = message_model
            tools = [
                item for item in (message.get("content") or [])
                if isinstance(item, dict) and item.get("type") == "tool_use"
            ]
            if tools:
                last_tool = tools[-1]
        elif event.get("type") == "user" and isinstance(message, dict):
            last_conversational = event
            content = message.get("content")
            txt = _text_of(content)
            is_tool_result = isinstance(content, list) and any(
                isinstance(item, dict) and item.get("type") == "tool_result" for item in content
            )
            if not is_tool_result and txt and not txt.startswith("<") and (event.get("origin") or {}).get("kind") != "system":
                last_prompt = txt

    last_activity = max(last_ts, mtime_ms)
    now_ms = time.time() * 1000 if now_ms is None else now_ms
    age = now_ms - last_activity
    last_message = last_assistant.get("message", {}) if last_assistant else {}
    turn_ended = (
        last_conversational is not None
        and last_conversational.get("type") == "assistant"
        and (last_conversational.get("message") or {}).get("stop_reason") == "end_turn"
    )
    waiting_on_user = bool(last_tool and last_tool.get("name") == "AskUserQuestion" and last_conversational is last_assistant)
    tool_running = bool(
        not turn_ended and last_conversational is last_assistant and last_assistant
        and (last_assistant.get("message") or {}).get("stop_reason") == "tool_use"
        and last_tool and last_tool.get("name") != "AskUserQuestion"
    )
    if age > IDLE_MS:
        status = "away"
    elif waiting_on_user:
        status = "waiting"
    elif not turn_ended and age < (TOOL_RUNNING_MS if tool_running else WORKING_MS):
        status = "working"
    else:
        status = "idle"

    if status == "working":
        activity = describe_tool(last_tool.get("name"), last_tool.get("input")) if last_conversational is last_assistant and last_tool else "Réfléchit…"
    elif status == "waiting":
        activity = "Attend ta réponse"
    elif status == "idle":
        activity = "En pause café"
    else:
        activity = "Au vestiaire"

    hashed = _stable_hash(session_id)
    last_activity_iso = datetime.fromtimestamp(last_activity / 1000, tz=timezone.utc).isoformat()
    prompt = str(last_prompt).strip() if last_prompt else None
    assistant_text = _text_of(last_message.get("content")).strip() if last_message else ""
    return {
        "id": session_id,
        "name": AGENT_NAMES[hashed % len(AGENT_NAMES)],
        "title": _clip(str(title) if title else None, 60),
        "agentName": _clip(agent_name, 100),
        "status": status,
        "activity": _clip(activity, 70),
        "lastPrompt": _clip(prompt, 280),
        "lastMessage": _clip(assistant_text or None, 280),
        "lastPromptFull": _clip(prompt, 50_000),
        "lastMessageFull": _clip(assistant_text or None, 50_000),
        "model": model,
        "branch": branch,
        "costUSD": cost,
        "lastActivity": last_activity_iso,
        "cwds": list(reversed(cwds[-12:])),
        "mtimeMs": mtime_ms,
    }


def read_subagents(transcript: Path) -> list[dict[str, Any]]:
    folder = transcript.with_suffix("") / "subagents"
    if not folder.is_dir():
        return []
    found: list[dict[str, Any]] = []
    for meta_path in folder.glob("*.meta.json"):
        transcript_path = meta_path.with_name(meta_path.name.removesuffix(".meta.json") + ".jsonl")
        try:
            meta = json.loads(meta_path.read_text(encoding="utf-8"))
            stat = transcript_path.stat()
            found.append({
                "agentType": meta.get("agentType"),
                "description": meta.get("description"),
                "finished": bool(meta.get("finished")),
                "mtimeMs": stat.st_mtime * 1000,
            })
        except (OSError, json.JSONDecodeError, TypeError):
            continue
    return found


def with_subagents(agent: dict[str, Any], subagents: list[dict[str, Any]], now_ms: float | None = None) -> dict[str, Any]:
    if agent["status"] not in ("idle", "away"):
        return agent
    now_ms = time.time() * 1000 if now_ms is None else now_ms
    busy = sorted(
        (item for item in subagents if not item["finished"] and now_ms - item["mtimeMs"] < WORKING_MS),
        key=lambda item: item["mtimeMs"], reverse=True,
    )
    if not busy:
        return agent
    sub = busy[0]
    who = sub.get("agentType") if sub.get("agentType") and sub.get("agentType") != "general-purpose" else "un sous-agent"
    activity = f"Délègue à {who} : {sub['description']}" if sub.get("description") else f"Délègue à {who}"
    updated = dict(agent)
    updated["status"] = "working"
    updated["activity"] = _clip(activity, 70)
    updated["lastActivity"] = datetime.fromtimestamp(
        max(datetime.fromisoformat(agent["lastActivity"]).timestamp() * 1000, sub["mtimeMs"]) / 1000,
        tz=timezone.utc,
    ).isoformat()
    return updated


def load_session(transcript: Path) -> dict[str, Any]:
    stat = transcript.stat()
    agent = summarize_session(
        read_tail_events(transcript, stat.st_size),
        session_id=transcript.stem,
        mtime_ms=stat.st_mtime * 1000,
    )
    return with_subagents(agent, read_subagents(transcript))


def _project_dirs(root: Path) -> list[Path]:
    try:
        return sorted(
            (entry for entry in root.iterdir() if entry.is_dir() and not entry.name.startswith(".") and entry.name != "node_modules"),
            key=lambda entry: entry.name.casefold(),
        )
    except OSError:
        return []


def project_for_cwd(cwd: str | None, project_dirs: list[Path]) -> str | None:
    if not cwd:
        return None
    try:
        candidate = Path(cwd).resolve()
    except OSError:
        return None
    matches: list[Path] = []
    for project_dir in project_dirs:
        try:
            candidate.relative_to(project_dir.resolve())
            matches.append(project_dir)
        except (OSError, ValueError):
            continue
    return max(matches, key=lambda item: len(str(item))).name if matches else None


def resolve_claude_project_path(folder: Path, project_dirs: list[Path]) -> str | None:
    """Retrouve le cwd depuis le nom encodé du dossier Claude, sans décoder les tirets à l'aveugle.

    Claude remplace les caractères non alphanumériques par des tirets. Comme un
    vrai nom de dossier peut lui-même contenir un tiret, on compare l'encodage
    aux chemins réellement présents sur disque au lieu de remplacer '-' par '/'.
    """
    candidates: dict[str, Path] = {}
    for item in project_dirs:
        try:
            resolved = item.resolve()
            candidates[str(resolved)] = resolved
        except OSError:
            continue
    configured = os.environ.get("CLAUDE_PATH_ROOTS", "/srv/Neron:/srv/Neron/neronOS")
    for raw_root in configured.split(os.pathsep):
        if not raw_root.strip():
            continue
        root = Path(raw_root).expanduser()
        for item in (root, *_project_dirs(root)):
            try:
                resolved = item.resolve()
                if resolved.is_dir():
                    candidates[str(resolved)] = resolved
            except OSError:
                continue
    for candidate in candidates.values():
        if encode_path(str(candidate)) == folder.name:
            return str(candidate)
    return None


def discover_sessions(
    claude_dir: Path | str | None = None,
    projects_root: Path | str | None = None,
    *,
    max_age_days: int | None = None,
) -> list[dict[str, Any]]:
    """Découvre et résume les transcripts Claude récents, triés par activité décroissante."""
    claude_dir = Path(claude_dir) if claude_dir is not None else CLAUDE_PROJECTS_DIR
    projects_root = Path(projects_root) if projects_root is not None else PROJECTS_ROOT
    max_age_days = MAX_AGE_DAYS if max_age_days is None else max(1, max_age_days)
    project_dirs = _project_dirs(projects_root)
    # Les racines de laboratoire hors de /srv/Projects sont aussi des contextes
    # de travail connus (ex. /srv/Neron et /srv/Neron/neronOS).
    configured_roots = os.environ.get("CLAUDE_PATH_ROOTS", "/srv/Neron:/srv/Neron/neronOS")
    for raw_root in configured_roots.split(os.pathsep):
        candidate = Path(raw_root).expanduser()
        try:
            if candidate.is_dir() and candidate.resolve() not in {p.resolve() for p in project_dirs}:
                project_dirs.append(candidate)
        except OSError:
            continue
    cutoff = time.time() - max_age_days * 86400
    discovered: list[dict[str, Any]] = []
    try:
        directories = list(claude_dir.iterdir())
    except OSError:
        return []
    for folder in directories:
        if not folder.is_dir():
            continue
        try:
            transcripts = sorted(
                (entry for entry in folder.iterdir() if entry.is_file() and entry.suffix == ".jsonl" and entry.stat().st_mtime >= cutoff),
                key=lambda entry: entry.stat().st_mtime,
                reverse=True,
            )
        except OSError:
            continue
        for transcript in transcripts:
            try:
                agent = load_session(transcript)
            except (OSError, ValueError):
                continue
            cwd = next((item for item in agent["cwds"] if project_for_cwd(item, project_dirs)), None)
            if cwd is None:
                cwd = resolve_claude_project_path(folder, project_dirs)
            project_name = project_for_cwd(cwd, project_dirs)
            agent["cwd"] = cwd
            agent["projectName"] = project_name
            agent["claudeProjectDir"] = folder.name
            discovered.append(agent)
    discovered.sort(key=lambda item: item["lastActivity"], reverse=True)
    return discovered
