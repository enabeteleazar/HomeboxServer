"""Tests unitaires du registre Agents/Projets (sans service Homebox ni Claude requis)."""
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import agent_registry


class AgentRegistryTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.db = Path(self.temp.name) / "dashboard.db"
        self.path_patch = patch("srvctl.journal.db_path", return_value=self.db)
        self.path_patch.start()
        agent_registry.init_db()

    def tearDown(self):
        self.path_patch.stop()
        self.temp.cleanup()

    def test_builtin_agent_seed_is_idempotent(self):
        agent_registry.init_db()
        first = {item["slug"]: item for item in agent_registry.list_agents()}
        agent_registry.init_db()
        second = {item["slug"]: item for item in agent_registry.list_agents()}
        expected = {"thomas", "donald", "hedy", "hugo", "friday", "jarvis"}
        self.assertTrue(expected.issubset(first))
        self.assertEqual(set(first), set(second))
        self.assertEqual(first["friday"]["name"], "F.R.I.D.A.Y.")
        self.assertEqual(first["jarvis"]["role"], "Sécurité")

    def test_agent_project_assignment_and_task(self):
        agent = agent_registry.create_agent(
            "donald", "Donald", "Développeur", capabilities=["python", "typescript"]
        )
        assignment = agent_registry.assign_agent(
            agent["id"], "HomeboxServer", "Développeur référent", "Backend et intégration"
        )
        task = agent_registry.create_task(
            agent["id"], "Créer le registre", project_name="HomeboxServer",
            assignment_id=assignment["id"], priority="high"
        )
        self.assertEqual(agent["slug"], "donald")
        self.assertEqual(assignment["status"], "active")
        self.assertEqual(task["project_name"], "HomeboxServer")
        self.assertEqual(len(agent_registry.list_assignments(project_name="HomeboxServer")), 1)

    def test_task_and_session_must_match_agent(self):
        first = agent_registry.create_agent("donald", "Donald", "Développeur")
        second = agent_registry.create_agent("hedy", "Hedy", "DevOps")
        task = agent_registry.create_task(first["id"], "Déployer")
        with self.assertRaises(ValueError):
            agent_registry.record_session(second["id"], None, "running", task_id=task["id"])

    def test_session_lifecycle_is_audited(self):
        agent = agent_registry.create_agent("thomas", "Thomas", "Coordinateur")
        session = agent_registry.record_session(
            agent["id"], "HomeboxServer", "running", runtime_session_id="claude-session-1"
        )
        finished = agent_registry.update_session(session["id"], "completed", 0.42)
        self.assertEqual(finished["status"], "completed")
        self.assertEqual(finished["cost_usd"], 0.42)
        event_types = [event["event_type"] for event in agent_registry.recent_events()]
        self.assertIn("agent.session.completed", event_types)

    def test_runtime_sync_is_idempotent_and_keeps_runtimes_separate(self):
        first = agent_registry.sync_runtime_session(
            slug="claude-donald", name="Donald", role="Développeur",
            runtime="claude-code", runtime_session_id="session-abc",
            status="running", project_name="HomeboxServer", cwd="/srv/Projects/HomeboxServer",
            branch="feature/integration",
        )
        again = agent_registry.sync_runtime_session(
            slug="claude-donald", name="Donald", role="Développeur",
            runtime="claude-code", runtime_session_id="session-abc",
            status="waiting", project_name="HomeboxServer", cwd="/srv/Projects/HomeboxServer",
            branch="feature/integration",
        )
        events_after_transition = len(agent_registry.recent_events())
        repeated = agent_registry.sync_runtime_session(
            slug="claude-donald", name="Donald", role="Développeur",
            runtime="claude-code", runtime_session_id="session-abc",
            status="waiting", project_name="HomeboxServer", cwd="/srv/Projects/HomeboxServer",
            branch="feature/integration",
        )
        events_after_repeat = len(agent_registry.recent_events())
        completed = agent_registry.sync_runtime_session(
            slug="claude-donald", name="Donald", role="Développeur",
            runtime="claude-code", runtime_session_id="session-abc",
            status="completed", project_name="HomeboxServer", cwd="/srv/Projects/HomeboxServer",
            branch="feature/integration",
        )
        finished_at = completed["session"]["finished_at"]
        repeated_completed = agent_registry.sync_runtime_session(
            slug="claude-donald", name="Donald", role="Développeur",
            runtime="claude-code", runtime_session_id="session-abc",
            status="completed", project_name="HomeboxServer", cwd="/srv/Projects/HomeboxServer",
            branch="feature/integration",
        )
        local = agent_registry.sync_runtime_session(
            slug="neron", name="Neron", role="Agent principal",
            runtime="neronos-local", runtime_session_id="neron-main",
            status="running", project_name="NeronOS", cwd="/srv/Neron",
        )
        self.assertEqual(first["session"]["id"], again["session"]["id"])
        self.assertEqual(again["session"]["status"], "waiting")
        self.assertEqual(repeated["session"]["id"], again["session"]["id"])
        self.assertEqual(events_after_repeat, events_after_transition)
        self.assertEqual(repeated_completed["session"]["finished_at"], finished_at)
        self.assertNotEqual(first["agent"]["id"], local["agent"]["id"])
        self.assertEqual(len(agent_registry.list_sessions()), 2)

    def test_duplicate_assignment_updates_existing_relation(self):
        agent = agent_registry.create_agent("hugo", "Hugo", "Communication")
        first = agent_registry.assign_agent(agent["id"], "StackMonsters", "Growth")
        second = agent_registry.assign_agent(agent["id"], "StackMonsters", "Référent communication")
        self.assertEqual(first["id"], second["id"])
        self.assertEqual(second["role"], "Référent communication")
        self.assertEqual(len(agent_registry.list_assignments(agent_id=agent["id"])), 1)


if __name__ == "__main__":
    unittest.main()
