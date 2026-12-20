"""Tests de découverte des sessions Claude Code, sans installation Claude requise."""
import json
import tempfile
import time
import unittest
from pathlib import Path

import claude_runtime


class ClaudeRuntimeTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        self.projects = self.root / "Projects"
        self.claude = self.root / ".claude" / "projects"
        self.project = self.projects / "HomeboxServer"
        self.project.mkdir(parents=True)
        self.session_dir = self.claude / claude_runtime.encode_path(str(self.project))
        self.session_dir.mkdir(parents=True)

    def tearDown(self):
        self.temp.cleanup()

    def write_session(self, events, session_id="12345678-1234-1234-1234-123456789abc"):
        transcript = self.session_dir / f"{session_id}.jsonl"
        transcript.write_text(
            "".join(json.dumps(event, ensure_ascii=False) + "\n" for event in events),
            encoding="utf-8",
        )
        return transcript

    def test_discovers_recent_session_and_resolves_project(self):
        self.write_session([
            {
                "type": "user",
                "cwd": str(self.project),
                "timestamp": "2026-12-19T22:00:00.000Z",
                "message": {"content": "Corrige le module Python"},
            },
            {
                "type": "assistant",
                "cwd": str(self.project),
                "timestamp": "2026-12-19T22:00:05.000Z",
                "gitBranch": "newStructure",
                "message": {
                    "model": "claude-sonnet-4-5",
                    "stop_reason": "tool_use",
                    "content": [{"type": "tool_use", "name": "Bash", "input": {"description": "Lance les tests"}}],
                },
            },
        ])
        sessions = claude_runtime.discover_sessions(self.claude, self.projects, max_age_days=30)
        self.assertEqual(len(sessions), 1)
        self.assertEqual(sessions[0]["projectName"], "HomeboxServer")
        self.assertEqual(sessions[0]["cwd"], str(self.project))
        self.assertEqual(sessions[0]["branch"], "newStructure")
        self.assertEqual(sessions[0]["status"], "working")
        self.assertEqual(sessions[0]["activity"], "Lance les tests")
        self.assertEqual(sessions[0]["lastPrompt"], "Corrige le module Python")

    def test_resolves_cwd_from_encoded_claude_directory(self):
        self.write_session([
            {
                "type": "user",
                "timestamp": "2026-12-19T22:00:00.000Z",
                "message": {"content": "Travail sans cwd dans les événements"},
            }
        ])
        sessions = claude_runtime.discover_sessions(self.claude, self.projects, max_age_days=30)
        self.assertEqual(len(sessions), 1)
        self.assertEqual(sessions[0]["cwd"], str(self.project.resolve()))
        self.assertEqual(sessions[0]["projectName"], "HomeboxServer")

    def test_waiting_on_user_is_detected(self):
        agent = claude_runtime.summarize_session(
            [{
                "type": "assistant",
                "timestamp": "2026-12-19T22:00:00Z",
                "message": {
                    "stop_reason": "tool_use",
                    "content": [{"type": "tool_use", "name": "AskUserQuestion", "input": {}}],
                },
            }],
            session_id="session-waiting",
            mtime_ms=time.time() * 1000,
        )
        self.assertEqual(agent["status"], "waiting")
        self.assertEqual(agent["activity"], "Attend ta réponse")

    def test_finished_turn_is_idle(self):
        agent = claude_runtime.summarize_session(
            [{
                "type": "assistant",
                "timestamp": "2026-12-19T22:00:00Z",
                "message": {"stop_reason": "end_turn", "content": [{"type": "text", "text": "Terminé"}]},
            }],
            session_id="session-idle",
            mtime_ms=time.time() * 1000,
        )
        self.assertEqual(agent["status"], "idle")
        self.assertEqual(agent["lastMessage"], "Terminé")

    def test_subagent_keeps_parent_working(self):
        agent = {
            "status": "idle",
            "lastActivity": "2026-12-19T22:00:00+00:00",
            "activity": "En pause café",
        }
        now_ms = time.time() * 1000
        updated = claude_runtime.with_subagents(agent, [{
            "agentType": "Explore",
            "description": "Inspecte les routes",
            "finished": False,
            "mtimeMs": now_ms,
        }], now_ms=now_ms)
        self.assertEqual(updated["status"], "working")
        self.assertIn("Explore", updated["activity"])

    def test_ignores_old_sessions(self):
        transcript = self.write_session([{"type": "user", "message": {"content": "ancien"}}])
        old = time.time() - 40 * 86400
        import os
        os.utime(transcript, (old, old))
        sessions = claude_runtime.discover_sessions(self.claude, self.projects, max_age_days=30)
        self.assertEqual(sessions, [])

    def test_invalid_json_lines_are_ignored(self):
        transcript = self.write_session([])
        transcript.write_text('{"type":"user","message":{"content":"ok"}}\n{broken\n', encoding="utf-8")
        events = claude_runtime.read_tail_events(transcript)
        self.assertEqual(len(events), 1)
        self.assertEqual(events[0]["type"], "user")


if __name__ == "__main__":
    unittest.main()
