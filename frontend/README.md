# HomeboxServer frontend

Première base du frontend React unifié HomeboxServer.

## Développement

```bash
cd frontend
pnpm install
pnpm dev
```

Vite écoute sur `5174` et transmet `/api/*` au backend FastAPI local `127.0.0.1:5199`.

## Vérification

```bash
pnpm typecheck
pnpm build
```

## Navigation

- Vue générale
- Infrastructure
- Projets
- Agents — NexusTower
- Tour — NexusTower
- JARVIS
- Journal central

Les indicateurs affichent explicitement leur état non connecté tant que les API ne sont pas raccordées : aucune donnée d'exploitation n'est simulée. Les vues Projets et Agents sont conçues comme deux entrées vers le même modèle d'affectations, missions et sessions.
