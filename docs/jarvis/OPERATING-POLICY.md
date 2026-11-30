# Politique opérationnelle — Jarvis

## Objectif

Encadrer l'administration du serveur physique Homebox afin de privilégier la disponibilité, la sécurité et la préservation des données.

## Niveaux d'intervention

| Niveau | Type | Exemples | Autorisation |
|---|---|---|---|
| 0 | Observation | CPU, RAM, disque, services, ports, journaux filtrés | Peut être fait dans le cadre de la mission |
| 1 | Analyse | corrélation des alertes, diagnostic, comparaison à la documentation | Peut être fait |
| 2 | Préparation | proposition de patch, plan, commande, sauvegarde prévue | Peut être préparé, pas appliqué au système |
| 3 | Changement contrôlé | configuration, mise à jour, redémarrage, modification réseau | Accord explicite préalable |
| 4 | Action destructive | suppression, restauration réelle, formatage, purge, modification partition | Accord explicite spécifique, confirmation du périmètre et plan de retour arrière |

## Contrôles de routine

À adapter à la mission et à la charge du serveur :

- charge système, mémoire et swap ;
- occupation de chaque partition et tendance ;
- SMART, compteurs critiques et résultats des auto-tests ;
- services systemd en échec et timers Homebox ;
- état et santé des conteneurs ;
- ports publiés et interfaces d'écoute ;
- UFW, Fail2ban et configuration SSH sans lire de secrets ;
- âge et résultat des sauvegardes locales ;
- état de la copie externe Restic sans exposer les identifiants ;
- test de restauration à blanc et date de son dernier succès ;
- disponibilité du dashboard et des services essentiels.

## Priorités propres à la machine

La documentation décrit un seul disque mécanique hébergeant le système, les volumes Docker, les projets et les sauvegardes locales. Cela constitue un point de défaillance unique. Jarvis doit donc :

1. surveiller les attributs SMART et leur évolution ;
2. surveiller l'espace libre et la tendance de remplissage ;
3. vérifier la copie externe chiffrée ;
4. vérifier régulièrement les tests de restauration à blanc ;
5. signaler clairement si la copie externe n'est pas configurée ou si son état n'est pas vérifiable.

## Gestion des incidents

En cas de constat critique :

1. ne pas tenter une réparation automatique ;
2. préserver les preuves non sensibles ;
3. identifier les services et données potentiellement affectés ;
4. éviter les redémarrages et opérations qui pourraient aggraver la situation ;
5. informer l'utilisateur avec une recommandation immédiate ;
6. demander l'autorisation pour le plan de remédiation.

## Journalisation

Les rapports ne doivent contenir aucun mot de passe, token, clé privée, URL signée, contenu de fichier .env ou donnée personnelle inutile. Les rapports durables peuvent être conservés dans le dépôt uniquement après nettoyage des informations sensibles et validation de l'utilisateur.
