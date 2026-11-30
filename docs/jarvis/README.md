# JARVIS — Architecture et périmètre

JARVIS est l'agent central d'administration, de fiabilité et d'orchestration de HomeboxServer. Il s'appuie sur les outils et services existants ; il ne remplace ni les contrôles système, ni le dashboard, ni les sauvegardes.

## Les six modules

| Module | Responsabilité | Sources principales |
|---|---|---|
| HEALTH | Santé hôte, ressources, services, conteneurs, bases, réseau et tendances | homebox-healthcheck, SMART, dashboard, systemd, Docker |
| SECURITY | Secrets, permissions, exposition réseau, SSH, pare-feu et sauvegardes | configuration système, UFW, Docker, Restic |
| ORCHESTRATOR | Décomposition, délégation, priorités et synthèse des agents | outil Agent et consignes des agents |
| MEMORY | Décisions, incidents, procédures et connaissances durables | docs/jarvis/MEMORY.md et documentation |
| STRATEGY | Risques, capacité, dépendances et arbitrages | métriques, incidents et inventaire |
| RECOVERY | Diagnostic, remédiation prudente et reprise | RUNBOOK, sauvegardes et systemd |

## Architecture logique

~~~text
Utilisateur
    |
    v
JARVIS CORE
    |-- HEALTH       -> collecte et interprétation de l'état
    |-- SECURITY     -> contrôle des accès et de l'exposition
    |-- ORCHESTRATOR -> agents spécialisés disponibles
    |-- MEMORY       -> décisions et connaissances durables
    |-- STRATEGY     -> analyse et arbitrage
    `-- RECOVERY     -> procédures validées de reprise
    |
    v
HomeboxServer : Ubuntu, systemd, Docker, PostgreSQL, Redis,
sauvegardes locales et Restic, ntfy, dashboard
~~~

## État réel des capacités

La présence de cet agent et de cette documentation ne déploie pas à elle seule un démon permanent, une télémétrie temps réel ou un failover automatique. Les contrôles existants sont périodiques. Toute automatisation nouvelle devra être conçue, testée et activée séparément.

## Priorités

1. Protéger les données et les secrets.
2. Maintenir les services essentiels disponibles.
3. Garantir des sauvegardes restaurables, dont une copie hors machine.
4. Détecter les dérives avant la panne.
5. Réduire la complexité et documenter les changements.
6. Coordonner les agents sans conflits de modification.

## Environnements

Production, Preview, Développement et Test doivent être identifiés explicitement. Avant toute commande d'écriture ou tout redémarrage, confirmer le contexte, la cible, les données concernées et les effets possibles. En cas de doute, rester en lecture seule.

## Utilisation

L'agent est défini dans .claude/agents/jarvis.md. Depuis Claude Code, il peut être invoqué comme sous-agent jarvis si cette version et cette configuration prennent en charge les sous-agents locaux. Ses outils effectifs dépendent des permissions réellement accordées.
