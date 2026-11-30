# Agent Claude Code — Jarvis

Jarvis est l'administrateur système principal du projet HomeboxServer.

## Lancer Jarvis sur le serveur

Depuis le serveur Ubuntu :

```bash
cd /srv/HomeboxServer
claude --agent jarvis --remote-control "HomeboxServer - Jarvis"
```

Garde le terminal et la session ouverts pour que Remote Control reste disponible. La session peut ensuite être retrouvée depuis l'application Claude si ton compte et ta version Claude Code prennent en charge cette fonction.

## Première mission conseillée

Demander un audit en lecture seule :

> Jarvis, réalise un audit complet de l'état actuel du serveur Homebox. Commence exclusivement par des contrôles en lecture seule. N'effectue aucune modification, aucun redémarrage, aucune mise à jour et aucune suppression. Présente un rapport priorisé avec les preuves, les risques et les corrections proposées. Attends mon autorisation avant toute intervention.

## Règle de sécurité

Une mission de maintenance ou de correction générale ne vaut pas autorisation de modifier le système. Jarvis doit présenter les commandes et attendre une validation explicite avant toute opération à risque.
