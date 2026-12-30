# Déploiement

Ce document décrit la mise en production de Nidfolio : un serveur qui a déjà MariaDB, un stockage S3 et un tunnel Cloudflare (`cloudflared`) partagés avec d'autres applications. `<domaine>` désigne le domaine des portfolios et `app.<domaine>` celui du dashboard.

## Principe

1. Un push sur `main` lance la CI (`ci.yml`), qui teste puis publie les images `ghcr.io/firedrox/nidfolio-{backend,frontend}`, avec les tags `sha-<commit>` et `<version>`.
2. Si la CI est verte, `.github/workflows/deploy.yml` se connecte au serveur en SSH par le tunnel, avance le clone sur le commit testé et lance `scripts/deploy.sh sha-<commit>`.
3. `scripts/deploy.sh` télécharge les images, démarre `docker-compose.prod.yml` et attend que `/api/health` réponde. Il note alors la version dans `.last-healthy-tag`, à la racine du clone. En cas d'échec, il remet la dernière version ainsi notée : une version qui n'a jamais répondu n'est jamais reprise.
4. Une fois le déploiement réussi, `deploy.yml` crée la release GitHub `v<version>` sur le commit déployé, avec les sections du `CHANGELOG.md` parues depuis la release précédente. Une release qui existe déjà n'est pas touchée.

`deploy.yml` ne se déclenche que s'il est présent sur la branche par défaut (`main`). Les variables de dépôt `APP_NAME` et `SITE_ORIGIN` (Settings → Secrets and variables → Actions → Variables) sont obligatoires pour publier les images. Elles sont inscrites dans le dashboard : elles doivent être identiques à celles du `.env` du serveur, sinon l'aperçu ne s'affiche pas.

## Préparer le serveur, une seule fois

Il faut Docker avec Compose, `git`, `bash` et au moins **1 Go libre** là où Docker écrit (les envois de ZIP et d'images passent par `/tmp` dans le conteneur) :

```bash
df -h "$(docker info -f '{{.DockerRootDir}}')"
```

### Clone

L'utilisateur de déploiement doit pouvoir lancer `docker`. `main` doit déjà contenir `docker-compose.prod.yml` : préparer le serveur après le premier merge (le job `Deploy` échoue alors), puis relancer ce job.

```bash
git clone --branch main https://github.com/FireDroX/nidfolio.git /chemin/vers/nidfolio
```

### Réseaux, base et stockage

Des réseaux `--internal`, partagés uniquement avec la base et le stockage (choisir des sous-réseaux libres) :

```bash
docker network create --internal --subnet 172.31.20.0/24 db-nidfolio
docker network create --internal --subnet 172.31.21.0/24 storage-nidfolio
docker network connect db-nidfolio <conteneur-mariadb>
docker network connect storage-nidfolio <conteneur-stockage>
```

Une base et un utilisateur réservés à Nidfolio, avec un mot de passe neuf :

```sql
CREATE DATABASE nidfolio CHARACTER SET utf8mb4;
CREATE USER 'nidfolio'@'172.31.20.%' IDENTIFIED BY '<mot de passe neuf>';
GRANT ALL PRIVILEGES ON nidfolio.* TO 'nidfolio'@'172.31.20.%';
```

Dans le stockage, un bucket `nidfolio` et une clé d'accès neuve limitée à ce bucket (`s3:*` sur `arn:aws:s3:::nidfolio` et `arn:aws:s3:::nidfolio/*`, rien d'autre). La base, le stockage et sa console ne sont publiés sur aucune interface publique et n'ont aucune route dans le tunnel.

### `.env`

```bash
cd /chemin/vers/nidfolio
cp .env.example .env
chmod 600 .env
```

Tous les secrets sont neufs, propres à la production, et restent sur le serveur (`openssl rand -hex 32` pour en tirer un). Une valeur qui contient `$` s'écrit entre apostrophes. Au moindre avertissement de Docker Compose sur la configuration, `deploy.sh` s'arrête sans rien changer et sans recopier l'avertissement, qui peut contenir un morceau de secret.

| Variables | Valeur en production |
| --- | --- |
| `APP_ORIGIN` | `https://app.<domaine>` |
| `SITE_ORIGIN`, `PROJECTS_ORIGIN` | `https://<domaine>` pour les deux |
| `TRUST_PROXY_HOPS` | `1` |
| `DB_HOST`, `DB_PORT` | nom du conteneur MariaDB, `3306` |
| `DB_USERNAME`, `DB_PASSWORD`, `DB_DATABASE` | l'utilisateur et la base ci-dessus |
| `MINIO_ENDPOINT`, `MINIO_PORT` | nom du conteneur de stockage, `9000` |
| `MINIO_ACCESS_KEY`, `MINIO_SECRET_KEY`, `MINIO_BUCKET` | la clé et le bucket ci-dessus |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | deux secrets différents |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | une application OAuth de production, adresse de retour `https://app.<domaine>/api/auth/github/callback` |
| `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | un widget Turnstile limité à `app.<domaine>` |
| `LEGAL_PUBLISHER`, `LEGAL_CONTACT_EMAIL`, `LEGAL_HOST` | les mentions légales |
| `LEGAL_NETWORK_PROVIDER` | `Cloudflare` |
| `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_AI_TOKEN`, `CLOUDFLARE_AI_MODEL` | facultatives, les trois ou aucune : l'identifiant du compte, un jeton limité à Workers AI et le modèle (`@cf/google/gemma-4-26b-a4b-it`) ; vides, l'import de CV est désactivé |
| `DATABASE_NETWORK`, `STORAGE_NETWORK` | `db-nidfolio`, `storage-nidfolio` |
| `BACKEND_HOST_PORT`, `DASHBOARD_HOST_PORT` | `3100`, `8180` (NestWiki occupe déjà `3000` et `8080`) |
| `BIND_ADDRESS` | `127.0.0.1` |
| `LOG_DRIVER` | `journald` |
| `BUGSINK_DSN` | facultative : le DSN du projet Bugsink, avec `bugsink` à la place de `localhost` (voir [Suivi des erreurs et alertes](#suivi-des-erreurs-et-alertes)) ; vide, rien n'est envoyé |

`BACKING_BIND_ADDRESS` ne sert pas en production. Les autres lignes `BUGSINK_*` non plus dans ce fichier : les secrets de Bugsink vont dans `.env.bugsink`, que le serveur ne lit pas. Vérifier avant le premier déploiement que les ports sont libres (`ss -ltn | grep -E ':(3100|8180)\b'` ne renvoie rien).

## Le tunnel Cloudflare

Le tunnel existe déjà et sert tout le serveur. Le projet n'en crée aucun, et aucun déploiement n'arrête ni ne redémarre `cloudflared`.

Ajouter ces routes (Public Hostnames) au tunnel, **dans cet ordre**, `app` avant la route générique, sinon l'application serait lue comme un projet :

| Nom public | Service |
| --- | --- |
| `app.<domaine>` | `http://127.0.0.1:8180` |
| `<domaine>` | `http://127.0.0.1:3100` |
| `*.<domaine>` | `http://127.0.0.1:3100` |

Créer les enregistrements DNS correspondants, en mode proxy, vers `<id-du-tunnel>.cfargotunnel.com` ; celui de `*.<domaine>` se crée à la main dans DNS. Si `cloudflared` tourne dans un conteneur, `127.0.0.1` y désigne le conteneur lui-même : utiliser l'adresse par laquelle il joint l'hôte et la mettre dans `BIND_ADDRESS`, sans jamais publier sur `0.0.0.0`.

Le certificat gratuit couvre `<domaine>` et **un seul niveau** de sous-domaine (`*.<domaine>`). C'est pourquoi les projets sont servis sur `<identifiant>.<domaine>` : un `PROJECTS_ORIGIN` sur `projects.<domaine>` demanderait un certificat payant.

## Secrets du déploiement

À créer dans GitHub (Settings → Secrets and variables → Actions → Secrets). Nidfolio a **ses propres valeurs** : un service token Access et une clé SSH créés pour lui.

| Secret | Contenu |
| --- | --- |
| `CF_ACCESS_CLIENT_ID` | Client ID du service token Access `nidfolio-deploy` |
| `CF_ACCESS_CLIENT_SECRET` | Client Secret de ce service token |
| `DEPLOY_SSH_PRIVATE_KEY` | clé privée dédiée (`ssh-keygen -t ed25519 -C "nidfolio-deploy"`, sans phrase secrète) ; sa clé publique va dans `~/.ssh/authorized_keys` de l'utilisateur de déploiement |
| `DEPLOY_SSH_HOSTNAME` | nom public de la route SSH du tunnel |
| `DEPLOY_SSH_HOST_KEY` | clé d'hôte publique du serveur (`/etc/ssh/ssh_host_ed25519_key.pub`) |
| `DEPLOY_SSH_USER` | utilisateur SSH du serveur |
| `DEPLOY_PATH` | chemin absolu du clone |

Dans Cloudflare Zero Trust, l'application Access de la route SSH doit autoriser le service token `nidfolio-deploy` (règle **Service Auth**).

Les images sont téléchargées avec le jeton du job, qui expire avec lui. Si un `docker pull` manuel est refusé sur `ghcr.io`, faire `docker logout ghcr.io` (images publiques) ou `docker login ghcr.io` avec un jeton `read:packages` (images privées). Le `docker login` est commun à tous les projets du même utilisateur : si une autre application se déploie au même moment avec ce compte, relancer le déploiement, ou donner à Nidfolio son propre utilisateur.

## Réglages Cloudflare

- **SSL/TLS → Edge Certificates** : « Always Use HTTPS » activé. Laisser « HSTS » et « Automatic HTTPS Rewrites » désactivés : l'application envoie déjà son en-tête, et les pages ne doivent pas être réécrites.
- **Rien qui ajoute un script ou modifie les pages** : désactiver Rocket Loader, Email Address Obfuscation, l'injection automatique de Web Analytics, Bot Fight Mode (et les « JavaScript Detections »), Zaraz, Cloudflare Fonts et Speed Brain. Aucune règle de défi (challenge) ni mode « Under Attack » sur `<domaine>` et ses sous-domaines.
- **Caching → Cache Rules** : une règle « Bypass cache » pour toute la zone. Cloudflare ignore `Vary: Sec-Fetch-Dest` : avec un cache, la redirection d'une ouverture directe et le fichier servi au lecteur se mélangeraient, et une page dépubliée, un aperçu ou une réponse d'API pourraient rester en ligne. Mettre « Browser Cache TTL » sur « Respect Existing Headers ».
- **Rules** : aucune règle ne retire un en-tête `Sec-Fetch-*` à la requête, ni ne remplace un en-tête de la réponse (CSP, `Permissions-Policy`, `Connection-Allowlist`, cookies). Dans « Managed Transforms », laisser « Remove visitor IP headers » et « Add security headers » désactivés.
- **Network** : la « Maximum Upload Size » est à **100 Mo** sur `nidfolio.fr`. Les ZIP plus gros de l'offre Pro attendent l'envoi en plusieurs parts (FOLIO-72).

## Journaux

La page de confidentialité annonce 6 mois au plus. Les conteneurs de Nidfolio écrivent dans journald (`LOG_DRIVER`), et la limite se règle pour tout le serveur, ce qui couvre aussi `cloudflared` lancé par systemd et SSH. Créer `/etc/systemd/journald.conf.d/retention.conf` :

```ini
[Journal]
MaxRetentionSec=5month
MaxFileSec=1month
```

puis `sudo systemctl restart systemd-journald`. Un fichier couvre un mois au plus et il est supprimé cinq mois après : rien ne dépasse 6 mois.

Si `cloudflared` tourne dans un conteneur, vérifier son pilote (`docker inspect -f '{{.HostConfig.LogConfig.Type}}' <conteneur>`). S'il n'est pas `journald`, le passer à `journald` à sa prochaine recréation prévue (`--log-driver journald`), ce qui coupe le tunnel un instant et se fait à la main, jamais depuis un déploiement. Vérifier aussi qu'aucun autre fichier de journal (`--logfile`) n'est écrit, ou le faire tourner avec la même limite.

## Suivi des erreurs et alertes

Bugsink tourne sur le serveur, à part : `docker-compose.bugsink.yml` forme son propre projet Compose. Son arrêt ou son absence ne fait jamais échouer un déploiement, et `deploy.sh` n'y touche pas. Il rejoint le réseau `nidfolio-prod_default`, créé par la pile de production : le démarrer après le premier déploiement.

### Démarrer Bugsink

Ses secrets vont dans `.env.bugsink`, à côté de `.env`, pour ne pas arriver dans le conteneur du serveur. `git` l'ignore.

```bash
cd /chemin/vers/nidfolio
ss -ltn | grep -E ':8000\b'
install -m 600 /dev/null .env.bugsink
printf 'BUGSINK_SECRET_KEY=%s\nBUGSINK_ADMIN_EMAIL=%s\nBUGSINK_ADMIN_PASSWORD=%s\n' \
  "$(openssl rand -hex 32)" '<adresse e-mail>' "$(openssl rand -hex 32)" > .env.bugsink
docker compose --env-file .env.bugsink -f docker-compose.bugsink.yml up -d --wait
```

La première commande ne doit rien renvoyer ; sinon, ajouter à `.env.bugsink` un `BUGSINK_PORT` libre et remplacer `8000` dans le tunnel SSH ci-dessous. Le compte n'est créé qu'au premier démarrage ; garder la même clé secrète tant que le volume existe.

Bugsink n'écoute que sur `127.0.0.1` et n'a **aucune route dans le tunnel Cloudflare**. Depuis son poste, l'ouvrir par un tunnel SSH, puis aller sur <http://localhost:8000> :

```bash
ssh -L 8000:127.0.0.1:8000 <utilisateur>@<serveur>
```

Créer une équipe et un projet au nom du produit. Dans les réglages d'alerte du projet, ajouter un service Discord avec l'adresse du webhook (elle permet d'écrire dans le salon : ne pas la commiter), puis « Test ».

### Relier le serveur

Copier le DSN du projet dans `.env`, en remplaçant `localhost:8000` par `bugsink:8000` (`BUGSINK_DSN=http://<clé>@bugsink:8000/1`), puis redéployer : relancer le job `Deploy`, ou `./scripts/deploy.sh sha-<commit>` avec la version en service. Un DSN mal formé n'empêche pas le démarrage : le journal dit `BUGSINK_DSN is not a valid DSN` et rien n'est envoyé.

### Ce qui est envoyé

- Une erreur inattendue du serveur : son type et son code, les lignes de la pile situées dans le dépôt ou dans Node, le modèle de la route (`GET /_site/:username`), l'environnement, la version et la date.
- Un nouveau signalement, quand sa cible n'a pas déjà un signalement ouvert : son numéro, son motif et le lien vers l'espace d'administration.

Ne partent jamais : le message d'une erreur, l'adresse demandée, les en-têtes, le corps, les cookies, les jetons, les adresses e-mail, les adresses IP ni le contenu saisi. Les réponses 4xx et les refus volontaires (503 compris) n'envoient rien, et rien n'est envoyé depuis le navigateur. Le détail d'une erreur se lit dans le journal du serveur, à la même heure.

### Une erreur en boucle ne remplit pas le disque

Le serveur envoie au plus 5 événements par minute pour une même erreur et 60 en tout. L'erreur qui arrête le serveur part toujours, une seule fois. Bugsink garde au plus **10 000 événements** (`MAX_RETENTION_EVENT_COUNT` et `MAX_RETENTION_PER_PROJECT_EVENT_COUNT`) et efface le surplus. Un projet neuf en propose 2 000 : la valeur se change dans ses réglages, sans dépasser 10 000.

### Ce qui ne déclenche aucune alerte

**Si Nidfolio seul s'arrête, aucune alerte n'est envoyée.** Il en va de même si Bugsink s'arrête. Le tunnel Cloudflare appartient à tout le serveur et reste actif : Cloudflare n'écrit un e-mail que lorsque cette liaison est coupée. Une alerte est aussi perdue si Bugsink est arrêté au moment où le signalement arrive : le signalement est enregistré, et la page d'administration reste la référence. Une panne de Bugsink laisse dans le journal du serveur `Error tracking unavailable`.

## Quand un déploiement échoue

Le job `Deploy` est rouge. Les journaux de GitHub Actions sont publics : `deploy.sh` n'y écrit ni journal de conteneur, ni valeur de `.env`, ni SQL. Les journaux se lisent sur le serveur :

```bash
journalctl CONTAINER_NAME=nidfolio-prod-backend-1 --since -1h
```

| Message | Ce qui s'est passé |
| --- | --- |
| `cannot be read` | rien n'a changé : Compose refuse la configuration ou émet un avertissement ; lancer la commande indiquée, sur le serveur uniquement |
| `Could not pull the images` | rien n'a changé |
| `Version <ancienne> is back in service` | la nouvelle version ne répondait pas ; ses migrations ont été annulées et l'ancienne tourne |
| `Migrations of <tag> that did not complete` | une migration a échoué : voir « Migration appliquée à moitié » |
| `the backend is stopped` | le retour en arrière n'a pas abouti : corriger la cause puis lancer la commande indiquée |
| `No version has been healthy yet` | aucune version n'a encore répondu, il n'y a rien à reprendre : corriger, puis relancer le job |
| `is the last healthy one` | la version déployée est la dernière qui avait répondu, il n'y en a pas d'autre à reprendre : corriger la cause, puis relancer le job |

Le clone du serveur reste sur le nouveau commit même quand l'ancienne version a repris. Pour corriger, pousser un correctif (ou un `git revert`) sur `main`.

## Revenir à la version précédente

**Sauvegarder d'abord** : annuler une migration supprime ce qu'elle avait ajouté, données comprises.

```bash
docker exec <conteneur-mariadb> sh -c 'exec mariadb-dump -uroot -p"$MARIADB_ROOT_PASSWORD" --single-transaction nidfolio' > nidfolio-$(date +%F).sql
```

Puis, sur le serveur, avec la version publiée (par exemple `0.6.4`) ou un tag `sha-<commit>` :

```bash
cd /chemin/vers/nidfolio
./scripts/deploy.sh --rollback <version>
```

Le script arrête le serveur, annule avec l'image actuelle les migrations que l'ancienne ne connaît pas, de la dernière à la première, puis démarre l'ancienne version. Ne pas le lancer pendant qu'un job `Deploy` tourne. Pour que le retour dure, annuler aussi le commit sur `main`, sinon le prochain déploiement remet la version récente.

Une migration doit rester compatible avec la version précédente quand c'est possible (ajouter avant de retirer) : le retour en arrière ne perd alors rien d'utile.

### Migration appliquée à moitié

MariaDB n'annule pas les instructions DDL (`CREATE`, `ALTER`, `DROP`) d'une migration qui échoue en route. La migration n'est pas enregistrée dans la table `migrations`, mais une partie de ses changements peut exister. Comparer le schéma au fichier de la migration (`backend/src/database/migrations/`), défaire à la main ce qui a été créé en suivant son `down`, ou restaurer la sauvegarde en cas de doute. Sinon, le prochain essai échoue sur « existe déjà ».

### Essayer le retour en arrière

`.github/scripts/test-deploy.sh` essaie `scripts/deploy.sh` sur une pile jetable (son propre registre, sa base et son stockage, sans toucher au `.env` du dépôt) : premier déploiement, mise à jour avec migration, version qui ne répond pas, tag absent, `$` sans apostrophes dans `.env`, migration en échec, retour qui échoue puis nouvel échec, retour en arrière et redémarrage. Il demande Docker, Node, `curl` et `openssl`, et dure plusieurs minutes.

```bash
docker build -f backend/Dockerfile -t nidfolio-backend .
docker build -f frontend/Dockerfile -t nidfolio-frontend \
  --build-arg APP_NAME=Nidfolio --build-arg SITE_ORIGIN=https://example.org .
.github/scripts/test-deploy.sh nidfolio-backend nidfolio-frontend
```

## Vérifications en ligne

À faire après la mise en place, puis après tout changement de Cloudflare ou du tunnel. Dans les commandes, `<id>` est l'identifiant public d'un projet jouable publié (visible dans l'adresse de son cadre) et `<pseudo>` un portfolio publié.

**Les trois origines et les certificats**

```bash
curl -sI https://app.<domaine>/login
curl -sI https://<domaine>/<pseudo>
curl -sI -H 'Sec-Fetch-Dest: iframe' https://<id>.<domaine>/
curl -sI https://inconnu.<domaine>/
curl -sI https://app.<domaine>/<pseudo>
curl -sI http://<domaine>/
```

Attendu : `200` pour les trois premières, sans erreur de certificat ; `404` pour l'hôte inconnu ; `app.<domaine>` répond avec la page du dashboard (jamais un portfolio ni un projet) ; `http` redirige vers `https`.

**Rien d'autre n'est joignable.** Depuis une autre connexion (partage mobile), avec l'adresse publique du serveur, en IPv4 et en IPv6 :

```bash
nmap -Pn -p- <adresse-publique>
nmap -6 -Pn -p- <adresse-ipv6>
```

Aucun port ne doit être ouvert. Sur le serveur, `ss -ltn` ne doit montrer `3100`, `8180`, la base, le stockage et sa console que sur `127.0.0.1` (ou pas du tout). Dans Zero Trust, aucune route du tunnel ne mène à la base, au stockage ou à une console.

**Cookies, HSTS et adresse du visiteur**

```bash
curl -sI https://app.<domaine>/api/auth/github | grep -i set-cookie
curl -sI https://<domaine>/<pseudo> | grep -i strict-transport-security
curl -sI https://app.<domaine>/login | grep -i strict-transport-security
curl -s -D - -o /dev/null -H 'X-Forwarded-For: 198.51.100.1' https://app.<domaine>/api/health | grep -i x-ratelimit-remaining
curl -s -D - -o /dev/null -H 'X-Forwarded-For: 198.51.100.2' https://app.<domaine>/api/health | grep -i x-ratelimit-remaining
```

Attendu : le cookie s'appelle `__Host-oauthState` et porte `Secure` (après connexion, les cookies de session aussi, dans les outils du navigateur) ; les deux pages envoient HSTS ; le compteur continue de descendre malgré l'en-tête falsifié (il repartirait de 299 sinon). Refaire la première requête depuis une autre connexion : le compteur y est indépendant.

**CSP et en-têtes à travers Cloudflare.** Comparer, pour le dashboard et pour un fichier de projet, la réponse du serveur et la réponse publique :

```bash
curl -sI http://127.0.0.1:8180/login | grep -i content-security-policy
curl -sI https://app.<domaine>/login | grep -i content-security-policy

curl -s -D - -o projet-local.html -H 'Host: <id>.<domaine>' -H 'Sec-Fetch-Dest: iframe' http://127.0.0.1:3100/
curl -s -D - -o projet-public.html -H 'Sec-Fetch-Dest: iframe' https://<id>.<domaine>/
cmp projet-local.html projet-public.html && echo identiques
```

Ces commandes se lancent sur le serveur. Attendu : la CSP du dashboard ne cite que lui-même, `https://<domaine>` et `challenges.cloudflare.com` ; la CSP (avec `sandbox`), `Permissions-Policy` et `Connection-Allowlist` du projet sont identiques ; les deux corps sont identiques (aucun script ajouté). La page d'un portfolio change à chaque requête (nonce) : y comparer la liste des scripts, avec `grep -o '<script[^>]*>'` sur les deux réponses.

Dans Chrome, ouvrir un projet : la console ne montre aucune violation de CSP sur le dashboard (connexion, aperçu, page `/report` avec Turnstile), et la réponse du cadre du projet porte `Connection-Allowlist` (onglet Réseau, où la requête porte bien `Sec-Fetch-Dest: iframe`).

**Ouverture directe et cache**

```bash
curl -sI -H 'Sec-Fetch-Dest: document' https://<id>.<domaine>/
curl -sI -H 'Sec-Fetch-Dest: iframe' https://<id>.<domaine>/
curl -sI https://<domaine>/<pseudo> | grep -i cf-cache-status
```

Attendu : `302` vers `https://<domaine>/<pseudo>/projects/<slug>/play`, puis `200` avec la CSP ; `cf-cache-status` vaut `BYPASS` ou `DYNAMIC`, jamais `HIT`, y compris en répétant la requête sur un fichier `.js` ou `.png` d'un projet. Dépublier le portfolio : la page, ses fichiers et un projet répondent `404` immédiatement.

**Envois.** Un ZIP à la taille maximale de l'offre gratuite (50 Mio) :

```bash
printf '<h1>ok</h1>' > index.html
head -c 52000000 /dev/urandom > poids.bin
zip -0 gros.zip index.html poids.bin
```

L'envoyer depuis le dashboard : il est accepté. Une erreur `524` signifie que le serveur a mis plus de 100 secondes à répondre. Pendant cet envoi, envoyer depuis un autre onglet un avatar PNG 16 bits de 25 millions de pixels, qui doit être accepté :

```bash
node -e "require('sharp')({create:{width:5000,height:5000,channels:3,background:'#808080'}}).toColourspace('rgb16').png().toFile('avatar-16bits.png')"
```

(à lancer depuis `backend/` d'un clone avec ses dépendances).

**Parcours complet** : se connecter avec GitHub, remplir le profil, créer un projet jouable, publier, ouvrir le portfolio dans une fenêtre privée, puis supprimer le compte : le portfolio répond `404` et le cookie de session ne sert plus.

**Redémarrage** : noter le contenu d'un portfolio, redémarrer le serveur (`sudo reboot`), puis vérifier que la page, l'avatar et le projet sont toujours là, que `docker compose -f docker-compose.prod.yml ps` (avec `NIDFOLIO_TAG=x`) montre les deux services `healthy` et que le tunnel est revenu.

**Retour à la version précédente** : à la deuxième mise en production, faire une sauvegarde, lancer `./scripts/deploy.sh --rollback <version précédente>`, vérifier le site, puis revenir avec `./scripts/deploy.sh <version>`.

**Alertes** (avec Bugsink démarré et `BUGSINK_DSN` renseigné). Provoquer une erreur en coupant le stockage, le temps d'ouvrir une page qui le lit :

```bash
docker network disconnect storage-nidfolio nidfolio-prod-backend-1
curl -s -o /dev/null -w '%{http_code}\n' https://<domaine>/assets/portfolios/<pseudo>/avatar
docker network connect storage-nidfolio nidfolio-prod-backend-1
```

`<pseudo>` est un portfolio publié qui a une photo. Attendu : une réponse `500`, puis sur Discord une alerte au nom de l'erreur, et dans Bugsink l'événement avec la version en service. Ensuite, signaler un portfolio de test depuis son lien « Signaler » : une alerte `Report #<numéro>: <motif> - https://app.<domaine>/admin` arrive ; un second signalement de la même cible n'en envoie pas. Traiter les deux signalements dans l'espace d'administration.
