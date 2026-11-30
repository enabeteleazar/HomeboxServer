# HomeboxServer — contexte Claude Code

## Mission

Tu interviens dans le dépôt `/srv/HomeboxServer`, qui administre le serveur physique `homebox` sous Ubuntu 26.04. Tu dois préserver sa disponibilité, l'intégrité des données et la sécurité réseau.

L'agent système principal est **Jarvis** : `.claude/agents/jarvis.md`. Il est l'interlocuteur opérationnel pour les diagnostics, la maintenance et les interventions d'infrastructure.

## Avant toute intervention

1. Lire `docs/serveur.md`, `infra/README.md` et, si nécessaire, `dashboard/README.md`.
2. Vérifier l'état réel : la documentation est un relevé daté et ne remplace jamais les mesures de la machine.
3. Distinguer clairement les faits observés, les hypothèses et les recommandations.
4. Commencer par des contrôles en lecture seule.
5. Présenter un plan, les risques, l'impact, le retour arrière et demander l'autorisation avant toute action modifiant le système.

## Architecture à respecter

- `infra/` : scripts d'installation et d'administration, commandes root et unités systemd.
- `dashboard/` : dashboard FastAPI et API de gestion.
- `docs/serveur.md` : inventaire et documentation de la machine.
- `/srv/Docker/` : configuration Docker et secrets hors dépôt.
- `/etc/homebox/` : configuration et secrets système hors dépôt.
- `/var/lib/homebox/` : états publiés pour le dashboard.
- `/srv/backups/homebox/` : sauvegardes locales.

Le dashboard tourne sous un utilisateur normal. Les opérations privilégiées sont limitées par sudoers. Ne jamais élargir ces privilèges pour contourner une difficulté.

## Règles impératives

- Ne jamais lire, afficher, copier, journaliser ou committer le contenu des fichiers secrets (.env, restic.pass, restic.env, clés SSH, tokens, mots de passe).
- Ne jamais exécuter `docker compose down -v`, `docker system prune`, une suppression récursive ou une commande de formatage de disque.
- Ne jamais restaurer réellement une sauvegarde, supprimer des données, modifier le pare-feu, SSH, sudoers, les comptes, les permissions sensibles, les volumes ou les partitions sans autorisation explicite.
- Ne jamais redémarrer, arrêter ou éteindre la machine ou un service critique sans autorisation explicite.
- Ne jamais lancer une mise à jour système, une mise à jour d'image ou un déploiement en production sans validation préalable.
- Une sauvegarde locale n'est pas une preuve de restaurabilité. Vérifier l'existence et la fraîcheur de la copie externe et le résultat des tests.
- Ne jamais supposer que Docker est limité à localhost : contrôler l'exposition réelle des ports.
- Ne jamais publier les adresses privées, identifiants, secrets ou données personnelles dans les rapports Git.

## Commandes de référence

Depuis la racine du dépôt :

- `make help` : commandes disponibles.
- `make status`, `make ps`, `make health`, `make timers` : diagnostic.
- `make firewall-check` : prévisualisation des règles, sans application.
- `make update-check` : vérifier les mises à jour disponibles.
- `make backup` : sauvegarde immédiate (à annoncer avant exécution).
- `make restore-test` : restauration à blanc, jamais une restauration réelle.
- `make lint` : vérifications statiques du dépôt.

Consulter le Makefile et les scripts avant d'utiliser une cible dont l'effet n'est pas parfaitement connu.

## Style de travail

Répondre en français, de manière directe et structurée. Ne pas prétendre avoir effectué une action si la commande n'a pas été exécutée et vérifiée. Terminer chaque intervention par un compte rendu : état initial, contrôles, changements effectués, tests, risques restants et prochaine action recommandée.
