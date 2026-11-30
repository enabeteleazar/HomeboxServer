# JARVIS — Mémoire opérationnelle

Ce fichier conserve uniquement les connaissances durables utiles à l'exploitation de Homebox. Il ne remplace ni les journaux système, ni l'historique du dashboard.

## Règles de mémoire

- Distinguer fait vérifié, hypothèse, décision et point à confirmer.
- Ajouter une date ISO 8601 et la source.
- Ne jamais stocker mot de passe, token, clé privée, cookie, secret d'environnement ou donnée personnelle inutile.
- Ne pas recopier des journaux bruts ; conserver un résumé, l'identifiant d'incident et le chemin du journal si nécessaire.
- Mettre à jour ou retirer les informations obsolètes en indiquant pourquoi.
- Vérifier les informations sensibles ou changeantes avant de les réutiliser.

## Faits d'architecture connus

| Sujet | Information | Statut |
|---|---|---|
| Hôte | homebox, Ubuntu 26.04 selon docs/serveur.md | Documenté, à revérifier |
| Dépôt | /srv/HomeboxServer | Documenté |
| Utilisateur | eleazar | Documenté |
| Conteneurs principaux | PostgreSQL, Redis, Adminer, Redis Commander, Uptime Kuma | Documenté |
| Sauvegardes | sauvegardes locales et copie externe Restic | Configuration réelle à vérifier |
| Healthcheck | timer périodique de 15 minutes | Documenté |
| Stockage | disque mécanique unique décrit dans l'inventaire | À revérifier ; point de défaillance unique |

## Journal des décisions durables

Ajouter les décisions sous cette forme :

### AAAA-MM-JJ — Titre
- Type : décision / fait / hypothèse / incident
- Contexte : pourquoi cette information compte.
- Décision ou constat : formulation concise.
- Source : fichier, commande ou incident vérifié.
- Conséquence : impact sur l'exploitation.
- Révision : condition ou date à laquelle revérifier.

Ne consigner que les incidents qui modifient les procédures, les risques ou l'architecture. Les détails ponctuels restent dans les journaux ou le système de suivi.
