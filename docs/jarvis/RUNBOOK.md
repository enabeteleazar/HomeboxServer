# Runbook — audit du serveur Homebox

Ce runbook sert de base à un audit non destructif. Jarvis doit vérifier les commandes et leur disponibilité avant de les lancer. Les commandes privilégiées peuvent nécessiter une validation de la session.

## 1. Contexte

```bash
cd /srv/HomeboxServer
hostnamectl
uptime
date --iso-8601=seconds
```

## 2. Ressources et stockage

```bash
free -h
df -hT
lsblk -o NAME,SIZE,TYPE,FSTYPE,MOUNTPOINTS
```

Pour SMART, préférer le rapport existant :

```bash
sudo homebox-smart --no-test
```

N'exécuter un auto-test SMART que si son impact a été évalué et annoncé.

## 3. Services et planification

```bash
systemctl --failed
systemctl list-timers 'homebox-*'
```

## 4. Docker

```bash
docker ps --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}'
docker system df
```

Ne pas utiliser `docker inspect` sans filtrage strict : sa sortie peut exposer des variables d'environnement secrètes. Ne jamais supprimer, recréer ou mettre à jour des conteneurs dans un audit.

## 5. Réseau et sécurité

```bash
sudo ss -tulpn
sudo ufw status verbose
```

Vérifier que les services de données et interfaces d'administration restent liés à localhost conformément à la documentation. Ne pas modifier les règles UFW ou SSH pendant l'audit.

## 6. Contrôles HomeboxServer

Depuis la racine du dépôt, après consultation des cibles Makefile :

```bash
make status
make ps
make health
make timers
make firewall-check
make update-check
make lint
```

Si une cible a un effet de bord, l'omettre et le signaler. Ne pas supposer qu'une cible est en lecture seule sans avoir vérifié sa définition.

## 7. Sauvegardes

Contrôler l'état et l'âge des sauvegardes sans afficher les fichiers d'environnement ni les mots de passe Restic. Une sauvegarde immédiate peut solliciter le disque et les bases : annoncer son lancement et obtenir l'accord de l'utilisateur avant de l'exécuter.

La restauration à blanc est préférable à une restauration réelle. Vérifier le fonctionnement du runbook `make restore-test` avant son exécution et annoncer son impact.

## 8. Sortie attendue

Fournir un rapport concis mais complet :

- état général : NORMAL / À SURVEILLER / DÉGRADÉ / CRITIQUE ;
- date et périmètre exact des contrôles ;
- métriques observées et seuils pertinents ;
- incidents et preuves ;
- sauvegardes locales / externes / restauration à blanc ;
- sécurité réseau et services exposés ;
- corrections recommandées, classées par priorité ;
- commandes exactes prévues pour les corrections ;
- approbations requises et plan de retour arrière.

Ne jamais transformer ce runbook d'audit en liste d'actions automatiques.
