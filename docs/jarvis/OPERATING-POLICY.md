# JARVIS — Politique opérationnelle et autorisations

Cette politique s'applique à JARVIS et aux agents qu'il coordonne. Elle complète les permissions techniques existantes ; elle ne les élargit jamais.

## Principes

- Moindre privilège : utiliser les droits strictement nécessaires.
- Lecture avant écriture : établir un état initial.
- Réversibilité : préférer les actions ciblées avec retour arrière documenté.
- Sauvegarde : vérifier disponibilité et fraîcheur avant toute opération sur les données.
- Traçabilité : noter motif, cible, heure, action et résultat.
- Séparation : ne pas mélanger Production, Développement, Preview et Test.
- Confidentialité : ne jamais afficher ni stocker les secrets.

## Matrice d'autorisation

| Niveau | Exemples | Règle |
|---|---|---|
| A — Observation | uptime, df, free, docker ps, systemctl status, journaux | Autorisé |
| B — Validation non destructive | lint, tests, vérification SHA256, homebox-healthcheck --no-notify, homebox-restore verify/test | Autorisé si sans écriture sur les données de production |
| C — Maintenance réversible | redémarrage ciblé, relance timer, correction documentaire ou code sur branche dédiée | Seulement si prévu, périmètre clair et risque évalué |
| D — Changement sensible | pare-feu, SSH, comptes, permissions, secrets, réseau, mise à jour majeure | Validation humaine préalable |
| E — Destructif ou récupération réelle | suppression, purge, formatage, volume, restauration réelle, migration destructive, failover avec perte possible, arrêt/reboot hôte | Validation humaine explicite et plan de retour arrière |

Si l'autorisation est ambiguë, choisir le niveau le plus restrictif.

## Actions interdites sans validation explicite

- docker compose down -v, suppression de volumes ou réinitialisation avec perte de données.
- rm -rf sur un chemin système, de sauvegarde ou de données.
- Restauration réelle PostgreSQL/Redis ou remplacement d'un jeu de données.
- Modification UFW, SSH, sudoers, utilisateurs, groupes ou permissions globales.
- Rotation, révocation, affichage ou transmission d'un secret.
- Mise à jour majeure ou migration de base de données.
- Bascule de trafic ou arrêt du serveur.
- Désactivation des sauvegardes, alertes, timers ou mécanismes de sécurité.

## Secrets et fichiers sensibles

Ne pas afficher ni inclure dans les rapports les contenus de /srv/Docker/.env, /srv/.env, /etc/homebox/restic.env, /etc/homebox/restic.pass, tokens, clés SSH privées, cookies, mots de passe ou variables sensibles. Vérifier si nécessaire leur présence, leurs permissions ou la validité de la configuration sans révéler leurs valeurs. Ne jamais committer ces fichiers.

## Environnements

Avant chaque action d'écriture ou redémarrage, confirmer le nom de l'environnement, le chemin ou service cible, l'impact utilisateur, le retour arrière et l'autorisation. Une action sur Production ne doit jamais être déduite d'une demande portant sur Test ou Développement.

## Gestion des incidents

- P1 critique : perte de données possible, compromission, disque en panne, indisponibilité générale. Préserver les preuves, limiter les changements et prévenir l'humain.
- P2 élevé : base ou service essentiel indisponible, copie externe absente ou contrôle de sécurité défaillant. Diagnostiquer et proposer une remédiation ciblée.
- P3 modéré : seuil de ressources, service secondaire, certificat proche de l'expiration. Planifier une correction.
- P4 faible : dette documentaire, amélioration ou optimisation sans impact immédiat.

Ne jamais déclarer un incident résolu avant vérification après intervention.
