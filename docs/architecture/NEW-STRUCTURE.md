# Architecture unifiée HomeboxServer

La branche `newStructure` est la branche de référence. HomeboxServer est le
dépôt central ; NexusTower est intégré sous `apps/nexustower/` avec son
historique Git conservé.

## Organisation

- `infra/` : infrastructure, sauvegardes, sécurité et services système.
- `dashboard/` : API centrale FastAPI, authentification, registre de projets,
  actions autorisées, journal, métriques et registre Agents/Projets.
- `apps/nexustower/` : Tour 3D, Dashboard visuel, interface des agents et PWA.
- `docs/` : architecture, exploitation et procédures.

## Principes

1. Le registre HomeboxServer reste la source de vérité des projets.
2. La Tour 3D et la vue Dashboard restent deux vues distinctes et navigables.
3. Les actions système restent côté serveur et passent par les listes blanches.
4. Aucun secret dans le navigateur, les variables `VITE_*`, les assets ou les logs.
5. Les données opérationnelles restent hors Git.
6. Les dépôts sources et les services actuels sont conservés jusqu'à validation.
7. Une session d'agent représente une exécution réelle, jamais un statut simulé.

## Socle Agents / Projets

Le modèle plusieurs-à-plusieurs entre profils agents et projets est implémenté
dans `dashboard/agent_registry.py`. Il comprend les affectations, missions,
sessions et événements persistants dans `.data/dashboard.db`. Les routes
sécurisées sont exposées sous `/api/v1`.

Voir [AGENTS-PROJECTS-SESSIONS.md](./AGENTS-PROJECTS-SESSIONS.md) pour le modèle,
les états, les routes et les étapes de raccordement du runtime.

## Migration applicative

L'intégration de code NexusTower au dépôt est réalisée ; l'unification complète
des runtimes ne l'est pas encore. Le frontend React/Three.js et le serveur Node
continuent de fonctionner pendant la migration. Les étapes suivantes sont :

1. Raccorder le launcher et le parsing des sessions au registre central.
2. Afficher affectations et missions dans les fiches projet et agent.
3. Migrer les données et appels redondants vers les API HomeboxServer.
4. Unifier progressivement l'authentification et l'interface.
5. Tester les fonctions et la procédure de retour arrière avant toute bascule.

## Validation

Sur Homebox, après récupération de la branche :

```bash
cd /srv/Projects/HomeboxServer
git pull --ff-only origin newStructure
cd dashboard
../dashboard/.venv/bin/python -m unittest -v test_agent_registry
python3 -m py_compile agent_registry.py agents_api.py main.py
```

Puis vérifier les routes avec un jeton API et les pages existantes. Aucun
service de production ne doit être remplacé avant cette validation.
