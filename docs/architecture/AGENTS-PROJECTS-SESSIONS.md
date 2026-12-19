# Architecture cible — HomeboxServer unifié

## État de la refonte

La branche `newStructure` est la branche de référence. NexusTower est importé sous
`apps/nexustower/` avec son historique Git conservé. Son frontend React/Three.js et
son serveur Node restent autonomes pendant la migration : le but est de migrer les
contrats et responsabilités progressivement, pas de casser la Tour en supprimant
son runtime avant parité fonctionnelle.

## Responsabilités

- `infra/` : système, sauvegardes, sécurité, Docker et opérations privilégiées.
- `dashboard/` : backend FastAPI central, authentification, registre de projets,
  actions autorisées, journal, métriques et désormais registre Agents/Projets.
- `apps/nexustower/` : interface immersive Tour 3D, Dashboard visuel et PWA.
- `docs/` : architecture, contrats API, exploitation et procédures.

Le registre existant de `srvctl` reste la source de vérité des projets. Le nouveau
registre d'agents référence le nom du projet ; il ne recopie ni son chemin ni ses
paramètres d'exploitation.

## Modèle Agents — Projets — Missions — Sessions

- **Profil agent** : identité logique durable (slug, nom, rôle global, capacités).
- **Affectation** : relation plusieurs-à-plusieurs entre un profil et un projet,
  avec rôle et responsabilité spécifiques à ce projet.
- **Mission** : travail concret attribué à un agent, éventuellement via une
  affectation. Une mission peut rester globale si aucun projet n'est concerné.
- **Session** : exécution runtime réelle (Claude Code aujourd'hui), liée à l'agent,
  et si possible à son affectation et à sa mission.
- **Événement** : historique append-only des créations, changements d'état et fins.

Les rôles permanents (Donald développeur, Hedy DevOps, Thomas coordinateur) ne
sont pas remplacés par les rôles temporaires d'une affectation.

### États

- Affectation : `proposed`, `active`, `paused`, `ended`.
- Mission : `backlog`, `ready`, `in_progress`, `blocked`, `review`,
  `done`, `cancelled`.
- Session : `starting`, `running`, `waiting`, `completed`, `failed`,
  `stopped`.

Un agent affecté sans session active reste membre de l'équipe mais n'est pas
considéré comme « au travail ». Une session est une exécution concrète, pas un
daemon permanent.

## Persistance et sécurité

Les tables Agents/Projets sont ajoutées à `.data/dashboard.db`, dans le même
SQLite WAL que le journal existant. Les données restent hors Git. Les clés
étrangères relient profils, affectations, missions et sessions. Les noms de
projets sont validés contre le registre HomeboxServer avant création d'une
affectation, mission ou session via l'API.

Toutes les routes Agents sont sous `/api/v1` et protégées par le Bearer
`DASHBOARD_API_TOKEN`. Aucun secret n'est envoyé au navigateur. Les routes de
sessions enregistrent les faits fournis par le runtime ; elles ne simulent pas
une session et ne lancent pas elles-mêmes Claude Code.

## API livrée dans le premier incrément

- `GET/POST /api/v1/agents`
- `GET /api/v1/agents/{id}` (profil + affectations + missions + sessions)
- `GET/POST /api/v1/assignments`, `PATCH /api/v1/assignments/{id}`
- `GET/POST /api/v1/tasks`, `PATCH /api/v1/tasks/{id}`
- `GET/POST /api/v1/sessions`, `PATCH /api/v1/sessions/{id}`
- `GET /api/v1/events`

Les routes POST/PATCH sont protégées par le même jeton que le reste de l'API.
La session est actuellement enregistrée par un appel API explicite ; le
raccordement automatique du launcher NexusTower est un incrément suivant.

## Étapes suivantes

1. Raccorder le runtime NexusTower au registre : profil logique, affectation,
   mission et identifiant de session Claude Code.
2. Alimenter la Tour et les fiches projet/agent avec ces relations persistantes.
3. Migrer progressivement les appels serveur-à-serveur vers l'API centrale,
   sans exposer le jeton au client.
4. Unifier l'authentification de l'interface et du frontend React après parité.
5. Tests d'intégration sur Homebox, puis bascule de production vers un seul
   service lorsque les deux interfaces et toutes les actions sont validées.

## Règle de migration

Ne pas supprimer le dashboard Jinja/FastAPI, le runtime Node, les services
systemd existants ou le dépôt source NexusTower avant validation fonctionnelle,
sauvegarde et procédure de retour arrière.
