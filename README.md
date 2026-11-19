# Nexus Tower

La tour de la société en 3D isométrique : **chaque étage est un projet** de `/srv/Projects`, et à chaque étage on voit **les agents Claude Code travailler à leur bureau**.

- **Vue tour** : un étage par dossier de projet, le Hall (RDC) pour les sessions lancées à la racine. Une fenêtre allumée par agent présent.
- **Vue étage** : un bureau par session Claude Code. L'agent tape quand il travaille (le code défile sur son écran), lève la main quand il attend ta réponse, s'adosse avec un café en pause. La bulle dit ce qu'il fait (« Modifie App.tsx », « Lance les tests »…).
- **Fiche agent** : clic sur un agent → dernière demande, dernier message, branche, modèle, coût.
- **Ascenseur** : panneau à droite (tiroir en bas sur mobile), flèches ↑/↓ du clavier, Échap pour ressortir. L'étage est dans l'URL (`?etage=15`).

## Lancer

```bash
pnpm install
pnpm dev          # API sur :8791 + Vite sur :5180
```

Production (un seul processus, sert le front compilé) :

```bash
pnpm build
pnpm start        # http://127.0.0.1:8791
```

## D'où viennent les données

Le serveur (`server/tower.js`) lit :
- les dossiers de `PROJECTS_ROOT` → les étages (branche git, description du `package.json`) ;
- `~/.claude/projects/<chemin-encodé>/*.jsonl` → les agents. Seule la fin de chaque fichier est lue (512 Ko), car les sessions dépassent souvent 30 Mo.

Statut d'un agent :
| Statut | Règle |
|---|---|
| Au travail | tour non terminé et activité il y a moins de 5 min |
| Attend ta réponse | dernier outil = `AskUserQuestion` |
| En pause | tour terminé, activité il y a moins de 3 h |
| Absent | plus de 3 h sans activité |

## Configuration

| Variable | Défaut |
|---|---|
| `PROJECTS_ROOT` | `/srv/Projects` |
| `CLAUDE_PROJECTS_DIR` | `~/.claude/projects` |
| `PORT` | `8791` |
| `HOST` | `127.0.0.1` |
| `MAX_AGE_DAYS` | `30` (sessions plus anciennes masquées) |
| `MAX_AGENTS_PER_FLOOR` | `12` |
| `TOWER_NAME` | `Nexus Tower` |

⚠️ L'API expose le texte de tes prompts : elle n'écoute qu'en local par défaut. Pour y accéder depuis un autre appareil, préfère ton réseau Tailscale (`HOST=<ip tailscale>`) plutôt que `0.0.0.0`.

## Stack

React 18 + Vite + TypeScript, Three.js via `@react-three/fiber` et `drei`, serveur Node sans dépendance. pnpm uniquement.
