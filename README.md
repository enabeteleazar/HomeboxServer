# HomeboxServer

Tout ce qui fait tourner et surveille le serveur **homebox** (Ubuntu 26.04) :
installation, bases de données en conteneurs, sauvegardes, pare-feu, santé du
disque, et un dashboard web pour suivre et piloter le tout.

```
/srv/HomeboxServer/
├── Makefile      point d'entrée unique (make help)
├── docs/         documentation du serveur (serveur.md)
├── infra/        partie root : installation, Docker (PostgreSQL, Redis…), outils homebox-*,
│                 sauvegardes locales et externes, pare-feu, SSH, SMART, contrôle de santé
└── dashboard/    application web (FastAPI) : vue d'ensemble, système, historique,
                  Docker, services, sauvegardes, pare-feu, projets ; API pour Neron
```

## Comment les deux parties travaillent ensemble

Le dashboard tourne sous un utilisateur normal ; ce qui demande root vit dans `infra/`.

| Dans le dashboard | Fourni par infra/ |
|---|---|
| Page Pare-feu | `homebox-firewall` (valide tout) + `/etc/sudoers.d/homebox-firewall` |
| Boutons « Sauvegarder maintenant », « Actualiser l'état » | deux commandes `systemctl` autorisées par la même règle sudo |
| Vue d'ensemble, Sauvegardes (alertes, sécurité, certificats) | `/var/lib/homebox/status.json`, écrit sans secret par `homebox-status` |
| Carte « Santé du disque » | `/var/lib/homebox/smart.json`, écrit par `homebox-smart` |
| Docker, bases des projets | conteneurs `homebox-*`, `homebox-project` |

Dans l'autre sens, le contrôle de santé (`homebox-healthcheck`) lit l'historique du
dashboard (`/srv/.data/metrics.db`) pour ses alertes de seuils soutenus.

## Mise en service

Machine neuve :

```bash
cd /srv && git clone git@github.com:enabeteleazar/HomeboxServer.git
ln -s HomeboxServer/dashboard/Makefile /srv/Makefile   # « cd /srv && make list »
cd /srv/HomeboxServer
make install-node        # outils de dev, Docker, Caddy, pare-feu (sudo)
make install             # conteneurs, sauvegardes, outils homebox-*, tâches planifiées
make dashboard-password  # mot de passe de l'interface web
make setup               # venv + service du dashboard
make firewall            # pare-feu (réseau local + Tailscale de confiance, Internet bloqué)
```

Après une mise à jour du dépôt (`git pull`) :

```bash
make tools               # outils root, sudoers, tâches planifiées (sans toucher aux conteneurs)
make dashboard-restart
```

Puis `http://homebox:5199/overview` (réseau local ou Tailscale).

## Documentation détaillée

- [docs/serveur.md](docs/serveur.md) : **la machine** — matériel, partitions, organisation
  de `/srv`, versions, Docker, ports, sécurité, sauvegardes, surveillance, points en attente
  (aussi accessible par `/srv/README.md`).
- [infra/README.md](infra/README.md) : installation, sauvegardes et restauration, copie
  externe, pare-feu, SSH, SMART, alertes ntfy, mises à jour des conteneurs.
- [dashboard/README.md](dashboard/README.md) : pages, registre des projets, API pour Neron,
  connexion, historique.

## Agent JARVIS

Le dépôt inclut un agent Claude Code dédié à l'administration et à la fiabilité de Homebox :
- `.claude/agents/jarvis.md` : rôle, six responsabilités, protocole d'intervention et garde-fous.
- `docs/jarvis/README.md` : architecture fonctionnelle.
- `docs/jarvis/OPERATING-POLICY.md` : matrice d'autorisations et règles de sécurité.
- `docs/jarvis/RUNBOOK.md` : procédures de diagnostic et de reprise.
- `docs/jarvis/MEMORY.md` : mémoire opérationnelle sans secrets.
- `docs/jarvis/AGENT-OPERATIONS.md` : contrat de délégation multi-agents.

Cette définition configure le comportement de l'agent dans Claude Code. Elle ne déploie pas à elle seule un service résident, une télémétrie temps réel ou un failover automatique ; ces automatisations doivent être implémentées et activées séparément.


## Intégration NexusTower

NexusTower utilise l'API privée `/api/v1` de ce dashboard pour alimenter son espace de supervision :

- la **Tour** affiche la présence des projets et les voyants de santé du serveur ;
- le **Dashboard NexusTower** présente une fiche par projet avec son état, son port, Git, les commits, les déploiements et l'activité récente ;
- les actions d'exploitation restent exécutées par HomeboxServer, qui conserve le registre, les commandes autorisées et le journal.

La connexion est faite de serveur à serveur. Le jeton `DASHBOARD_API_TOKEN` est configuré côté NexusTower (par défaut dans `/srv/.env`) et ne doit jamais être exposé au navigateur ni ajouté à une variable Vite `VITE_*`.

Documentation du côté interface : [NexusTower — intégration HomeboxServer](https://github.com/enabeteleazar/NexusTower/blob/develop/docs/HOMEBOX-INTEGRATION.md).


## Registre Agents / Projets / Missions

Le backend central expose désormais un registre persistant des profils d'agents,
de leurs affectations aux projets, de leurs missions, de leurs sessions runtime
et de leur historique. Le registre de projets existant reste la source de vérité.

Toutes les routes suivantes exigent `Authorization: Bearer DASHBOARD_API_TOKEN` :

- `GET/POST /api/v1/agents` ; `GET /api/v1/agents/{id}`
- `GET/POST /api/v1/assignments` ; `PATCH /api/v1/assignments/{id}`
- `GET/POST /api/v1/tasks` ; `PATCH /api/v1/tasks/{id}`
- `GET/POST /api/v1/sessions` ; `PATCH /api/v1/sessions/{id}`
- `GET /api/v1/events`

Les données sont stockées dans `.data/dashboard.db`, hors Git, avec le journal
d'exploitation existant. Les sessions ne sont pas simulées : le runtime doit
les enregistrer explicitement. Le raccordement automatique de NexusTower et
l'affichage de ces relations dans la Tour font partie des étapes suivantes.

Documentation : [architecture Agents–Projets–Missions–Sessions](docs/architecture/AGENTS-PROJECTS-SESSIONS.md).

Test ciblé sur Homebox :

```bash
cd /srv/Projects/HomeboxServer/dashboard
python3 -m unittest -v test_agent_registry
python3 -m py_compile agent_registry.py agents_api.py main.py
```
