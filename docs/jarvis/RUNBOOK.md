# JARVIS — Runbook opérationnel Homebox

Ce runbook privilégie les contrôles en lecture seule. Les commandes supposent le dépôt installé dans /srv/HomeboxServer et les outils Homebox correctement installés.

## 1. Contrôle initial

~~~bash
hostnamectl
uptime
free -h
df -h
systemctl --failed
systemctl list-timers 'homebox-*'
docker ps --format 'table {{.Names}}\\t{{.Status}}\\t{{.Ports}}'
~~~

Ne pas afficher les environnements ni les secrets pour obtenir l'état des services.

## 2. Santé Homebox

~~~bash
sudo homebox-healthcheck --no-notify
make status
make health
~~~

Comparer le rapport à l'état des services, conteneurs, disques et sauvegardes. Le healthcheck est planifié toutes les 15 minutes selon la documentation d'infrastructure ; ce n'est pas une télémétrie continue.

## 3. Services et conteneurs

~~~bash
systemctl status docker --no-pager
systemctl status srv-dashboard.service --no-pager
docker ps --format 'table {{.Names}}\\t{{.Status}}'
sudo journalctl -u homebox-healthcheck.service -n 100 --no-pager
docker logs --tail 100 homebox-postgres
docker logs --tail 100 homebox-redis
~~~

Ne pas utiliser docker compose down, down -v ou un redémarrage global comme premier diagnostic.

## 4. Stockage et santé disque

~~~bash
df -h
lsblk -o NAME,SIZE,TYPE,FSTYPE,MOUNTPOINTS
sudo homebox-smart --no-test
~~~

La machine documentée possède un disque mécanique unique. Toute alerte SMART, hausse de secteurs réalloués/en attente ou erreur d'E/S est à traiter en priorité. Ne pas lancer d'auto-test long ni de réparation de système de fichiers sans évaluer l'impact et obtenir la validation requise.

## 5. Sauvegardes — vérifier avant d'agir

~~~bash
sudo homebox-restore list
sudo homebox-restore verify
sudo homebox-restore test
~~~

La vérification et le test de restauration à blanc sont les premières étapes. Une restauration réelle n'est jamais automatique : elle exige validation humaine, identification explicite de la sauvegarde et de la cible, contrôle de l'état courant et plan de retour arrière.

## 6. Réseau et sécurité

~~~bash
sudo ufw status verbose
sudo ss -tulpn
systemctl status ssh --no-pager
~~~

Vérifier que les services internes restent liés à 127.0.0.1 et que les interfaces d'administration ne sont pas publiées. Ne pas modifier le pare-feu ou SSH sans validation et sans conserver une voie d'accès de secours.

## 7. Redémarrage ciblé

Avant tout redémarrage : identifier le service et ses dépendances, vérifier impact et connexions actives, consulter les logs, obtenir l'autorisation prévue et vérifier qu'un retour arrière existe. Après redémarrage, contrôler systemctl is-active, l'état du conteneur, le healthcheck applicatif et les journaux. Ne pas redémarrer Docker ou l'hôte pour un problème isolé sans justification.

## 8. Reprise après incident

1. Déclarer la priorité et préserver les journaux.
2. Déterminer si les données sont intactes et si le stockage est fiable.
3. Ne pas multiplier les redémarrages en cas d'erreur disque ou de corruption.
4. Vérifier la dernière sauvegarde locale et la copie externe.
5. Proposer le scénario de reprise et ses conséquences.
6. Obtenir l'accord humain pour toute restauration ou bascule réelle.
7. Exécuter une seule étape à la fois et vérifier après chaque étape.
8. Documenter cause, impact, actions et mesures préventives.

## 9. Compte rendu

Pour chaque intervention, préciser date/heure, environnement, état initial, symptômes, hypothèses, commandes exécutées sans secrets, fichiers modifiés, résultat des tests, risques restants et suite recommandée.
