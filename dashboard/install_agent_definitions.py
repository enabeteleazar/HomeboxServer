#!/usr/bin/env python3
"""Installe les six définitions Claude Code du projet StackMonsters en portée utilisateur.

Les fichiers sources restent la référence. Les définitions déjà présentes dans
~/.claude/agents ne sont jamais écrasées, sauf avec --force (copie de sauvegarde).
"""
from __future__ import annotations

import argparse
import shutil
from pathlib import Path

AGENTS = ("thomas", "donald", "hedy", "hugo", "friday", "jarvis")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--source",
        type=Path,
        default=Path("/srv/Projects/StackMonsters/.claude/agents"),
        help="Dossier contenant les fichiers agents .md",
    )
    parser.add_argument(
        "--destination",
        type=Path,
        default=Path.home() / ".claude" / "agents",
        help="Dossier Claude Code utilisateur cible",
    )
    parser.add_argument("--force", action="store_true", help="Sauvegarder puis remplacer les définitions déjà présentes")
    args = parser.parse_args()

    missing = [name for name in AGENTS if not (args.source / f"{name}.md").is_file()]
    if missing:
        print("Définitions manquantes dans", args.source, ":", ", ".join(missing))
        return 2

    args.destination.mkdir(parents=True, exist_ok=True)
    installed = 0
    preserved = 0
    for name in AGENTS:
        source = args.source / f"{name}.md"
        target = args.destination / source.name
        if target.exists() and not args.force:
            print(f"CONSERVÉ  {target} (déjà présent)")
            preserved += 1
            continue
        if target.exists():
            backup = target.with_suffix(target.suffix + ".bak")
            shutil.copy2(target, backup)
            print(f"SAUVEGARDE {backup}")
        shutil.copy2(source, target)
        print(f"INSTALLÉ  {target}")
        installed += 1

    print(f"Terminé : {installed} installé(s), {preserved} conservé(s).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
