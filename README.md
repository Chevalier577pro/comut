# Comut — prototype du site (V1 bêta) + backend

Prototype interactif (HTML / CSS / JS, sans build ni dépendance) pour prévisualiser le futur site **Comut** : partage de photos, vidéos, musiques et archives dans des groupes privés.

Deux modes de fonctionnement :

- **Mode démo** (par défaut sans backend) : tout est simulé dans le navigateur (`localStorage`), aucune donnée ne quitte l'appareil.
- **Mode cloud** (backend Node.js fourni dans `server/`) : comptes, groupes, médias, commentaires, likes, favoris, réglages owner et photos de profil sont réellement stockés et servis par le serveur. Le front bascule automatiquement en mode cloud quand il est servi par le backend, ou via `js/config.js` / `?api=`.
- Les **fichiers médias** du mode cloud sont stockés soit sur le **disque du serveur** (défaut), soit dans un **canal Telegram privé** via l'API Bot (`STORAGE=telegram`).

## Ouvrir le prototype

Double-clique sur `index.html` (aucun serveur nécessaire).
Sur ordinateur, un panneau « Aperçu interactif » à gauche permet de sauter directement à chaque écran ; sur mobile (≤ 760 px), l'app occupe tout l'écran.

Astuce : on peut aussi ouvrir un écran précis avec l'ancre : `#onb-lang`, `#tuto`, `#auth`, `#group`, `#media`, `#shorts`, `#music`, `#account`, `#themes`, `#owner`, `#upload`, `#viewer`, `#comments`, `#profile`.

## Ce qui est simulé

- **Onboarding** : choix de la langue (FR par défaut, EN, ES, DE), tutoriel en 4 étapes animées (transition directionnelle à chaque « Suivant », retour possible, mention de l'installation depuis Compte), connexion / inscription avec vérification anti-robot (maintenir le bouton jusqu'au bout, ~1 s).
- **Groupes** : créer un groupe (on devient owner), en rejoindre un avec un code à 9 caractères (`AT5D-T75H0` pour « Les Copains »), écran d'attente puis approbation démo. La carte de groupe du Compte affiche le rôle, le nombre de membres, le code d'invitation et un bouton copier.
- **Médias** : grille de cartes par type (photo, vidéo, musique), formats adaptés (photo 4:5 / paysage, vidéo 16:9, musique avec pochette), likes, favoris, partages, commentaires, épingles (médias, commentaires, message texte du groupe), téléchargement simulé.
- **Shorts** : feed vertical, tap = pause, double-tap = j'aime avec burst de cœurs, appui long = ×2, lecteur docké pour la musique.
- **Upload** : formulaire avec type, titre, description, fichier ; lecture réelle des archives ZIP dans le navigateur (tri automatique photo / vidéo / musique / ignoré, confirmation obligatoire avant publication).
- **Compte** : profil (pseudo, emoji + couleur ou photo, bio, statut), thèmes (9 thèmes + sombre auto), installation PWA, déconnexion.
- **Panneau owner** : demandes d'adhésion, membres (promouvoir admin, permissions `members` / `media` / `group`, sourdine, exclusion), réglages du groupe (partage des Shorts, téléchargement, commentaires, approbation des nouveaux membres), code d'invitation (régénération), suppression du groupe.
- **Expérimental / avancé** : économie de données, cache hors-ligne, réduction des animations, vider le cache, infos Telegram, diagnostic.
- **Stockage** : en mode démo, le concept prévoit Telegram (gratuit, illimité, 2 Go/fichier) — aucune donnée n'est réellement envoyée. En mode cloud, les fichiers sont stockés sur votre serveur Comut (disque ou canal Telegram privé).

L'état de la démo est conservé dans le `localStorage` (clé `comut-demo-v1`) ; le bouton « Réinitialiser la démo » remet tout à zéro. La photo de profil est stockée localement sous forme de data URL.

## Mode cloud (backend réel)

Quand le backend est détecté, le bandeau « démo » et le panneau « Aperçu interactif » disparaissent et l'application utilise l'API `/api/*` :

- **Comptes** : inscription / connexion (pseudo 3–24 caractères, mot de passe ≥ 8 caractères haché avec scrypt), session par jeton `Bearer` stocké à part (`localStorage.comut-cloud-token`), déconnexion, session expirée → retour à l'écran de connexion.
- **Groupes** : création (code `XXXX-XXXXX`), rejoindre avec un code (approbation owner ou entrée directe selon le réglage), demandes en attente, annulation, approbation/refus, quitter, supprimer (owner).
- **Médias** : envoi réel de photos, vidéos, musiques et archives ZIP (l'archive est lue dans le navigateur puis chaque média est envoyé), lecture en streaming (Range supporté pour les vidéos/audios), téléchargement `?dl=1`, protection des fichiers par clé HMAC et jeton de session.
- **Social** : likes, favoris, commentaires, nombre de partages, épinglage des médias et commentaires (owner ou admin avec permission `media`), message épinglé du groupe, avatars photo visibles sur les médias et commentaires.
- **Panneau owner** : demandes, membres (promouvoir admin, sourdine, exclure), permissions des admins (`members`, `media`, `group`), réglages du groupe (partage des Shorts, téléchargement, commentaires, approbation des nouveaux membres), régénération du code d'invitation. Les réglages sont appliqués côté serveur.
- **Profil** : pseudo, emoji/couleur ou photo (data URL redimensionnée, envoyée et stockée dans `DATA_DIR/avatars/`), bio, statut, langue. Les préférences d'affichage (thème, animations, etc.) restent locales au navigateur.
- **Langues** : les messages d'erreur de l'API sont localisés (FR/EN/ES/DE) via l'en-tête `X-Lang`.
- **Robustesse** : base `DATA_DIR/db.json` écrite de façon atomique, limitation de débit (connexion, inscription, upload, API), validation des types de fichiers (magic bytes), CORS configurable, en-têtes de sécurité de base, aucune dépendance npm.

### Stockage des médias

| Mode | Variable | Où vont les fichiers |
| --- | --- | --- |
| Disque local (défaut) | `STORAGE=disk` | `DATA_DIR/media/<groupe>/<média>.<ext>` |
| Telegram | `STORAGE=telegram` | Canal Telegram privé via l'API Bot (`sendDocument`) |

Dans les deux cas, `DATA_DIR` contient `db.json` (comptes, groupes, métadonnées), `secret.txt` et les avatars. Avec Telegram, seuls les fichiers médias (photo, vidéo, musique) partent dans le canal ; les métadonnées et les comptes restent dans `DATA_DIR`.

## Stockage Telegram (comment ça marche)

1. **Créer le bot** : ouvrir [@BotFather](https://t.me/BotFather) dans Telegram → `/newbot` → récupérer le jeton (`123456789:AAE…`).
2. **Créer le canal** : un canal **privé** (ex. « Comut médias »), puis ajouter le bot comme **administrateur** avec le droit de publier et supprimer des messages.
3. **Récupérer l'identifiant du canal** : identifiant numérique `-100…` (recommandé). Pour le trouver : transférer un message du canal à un bot d'info (ex. `@userinfobot` / `@RawDataBot`) ou appeler `getUpdates` après avoir publié un message dans le canal.
4. **Configurer le serveur** (`server/.env` ou variables d'environnement) :

   ```env
   STORAGE=telegram
   TELEGRAM_BOT_TOKEN=123456789:AAE...
   TELEGRAM_CHAT_ID=-1001234567890
   # TELEGRAM_PART_MB=15
   ```

5. **Vérifier** : `npm run telegram:check` (teste le bot, le canal, envoie un petit fichier, le relit et le supprime). Puis redémarrer le serveur : `npm start`. Le diagnostic dans Comut (Compte → Expérimental → Diagnostic) et `GET /api/health` (`"storage":"telegram"`) confirment le mode.

Fonctionnement interne (`server/telegram.js`) :

- **Envoi** : chaque fichier est envoyé dans le canal avec `sendDocument` (multipart). Avec `STORAGE=telegram`, le fichier est mis en mémoire le temps de l'envoi (d'où la limite par défaut de 200 Mo au lieu de 2 Go ; `MAX_UPLOAD_MB` permet de l'ajuster).
- **Découpage** : au-delà de `TELEGRAM_PART_MB` (15 Mo par défaut, max 19 Mo), le fichier est découpé en plusieurs messages numérotés (`partie 1/N`, `partie 2/N`…) pour rester sous la limite de téléchargement de l'API Bot (20 Mo). Un petit fichier = un seul message.
- **Lecture** : à la demande (`getFile` puis téléchargement `/file/bot<token>/<file_path>`), avec vérification d'intégrité SHA-256 et **cache mémoire LRU** (64 Mo) pour éviter de retélécharger les mêmes parties à chaque requête (vidéos, Shorts, musiques). Les réponses HTTP supportent `Range`, `HEAD`, `ETag`/`304` et `?dl=1`.
- **Suppression** : supprimer un média (ou le groupe) supprime les messages correspondants du canal (`deleteMessage`) ; s'ils sont déjà supprimés, l'erreur est ignorée.
- **Sécurité** : le jeton du bot n'est jamais écrit dans le dépôt, les logs ou les messages d'erreur ; les fichiers restent protégés par la clé HMAC du média et l'authentification Comut. Le canal doit rester **privé** (toute personne qui y a accès pourrait voir les fichiers).
- **Panne Telegram** : si l'API Bot est injoignable ou renvoie une erreur, l'API répond `502 STORAGE_ERROR` (message localisé) et aucun média n'est ajouté à la base.

## Structure

```
index.html              coquille de l'application (vues, overlays, feuilles)
manifest.webmanifest    manifeste PWA
sw.js                   service worker (cache « app shell », actif une fois en ligne)
icon.svg                icône de l'app
css/tokens.css          reset, cadre téléphone, variables des thèmes
css/ui.css              composants (boutons, champs, overlays, feuilles, toasts…)
css/screens.css         onboarding, groupes, médias, shorts, musique
css/screens2.css        compte, thèmes, panneau owner, lecteur, feuilles
css/v1.css              surcouche V1 bêta (animations, drapeau, profil, groupes, labo, ZIP, épingles, Shorts, lecteur docké, mode cloud)
js/i18n-fr|en|es|de.js  traductions (le contenu des utilisateurs reste en français)
js/core.js              état, persistance, thèmes, batterie, utilitaires
js/config.js            configuration du front (URL du backend, vide = auto / démo)
js/cloud.js             adaptateur du mode cloud (santé, auth, API, snapshot serveur, polling, stockage détecté)
js/zip.js               lecture d'archives ZIP + archive de démo (window.ComutZip)
js/render.js            rendu des écrans et des feuilles (médias cloud, covers, viewer, stockage Telegram)
js/owner.js             panneau owner
js/main.js              navigation et logique de l'application
server/index.js         serveur HTTP : API /api/*, CORS, fichiers statiques du front
server/api.js           routes REST (auth, groupes, médias, commentaires, profil…)
server/views.js         snapshots serveur (vue complète par utilisateur)
server/store.js         base JSON atomique + fichiers médias/avatars locaux
server/telegram.js      stockage distant Telegram (Bot API, parties, cache LRU, SHA-256)
server/telegram-check.js vérification du bot et du canal (npm run telegram:check)
server/util.js          helpers HTTP, validation, rate limiting, messages localisés
server/.env.example     variables d'environnement (toutes optionnelles)
tests/api.test.js       41 tests d'intégration du backend (node tests/api.test.js)
package.json            scripts npm (start, test, telegram:check)
Dockerfile              image du backend (Node 22 Alpine, volume /data)
docker-compose.yml      serveur auto-hébergé (build local ou image GHCR + volume)
.github/workflows/ci.yml CI (tests) + image Docker GHCR + déploiement SSH optionnel
```

## Mettre en ligne le front (GitHub Pages)

Pousser le dossier dans un dépôt, puis activer GitHub Pages (branche `main`, racine). Sans configuration, le site fonctionne en **mode démo** (aucune donnée envoyée) ; en HTTPS le service worker s'active et l'installation PWA devient possible (bouton « Installer l'application » dans Compte).

Pour brancher le front GitHub Pages sur un backend Comut distant, renseignez son URL dans `js/config.js` :

```js
window.COMUT_API = 'https://mon-comut.exemple.fr';
```

… ou testez ponctuellement avec `https://chevalier577pro.github.io/comut/?api=https://mon-comut.exemple.fr` (`?api=demo` force le mode démo). Côté backend, autorisez l'origine du front dans `ALLOW_ORIGINS` (ex. `https://chevalier577pro.github.io`).

## Lancer le backend en local

Prérequis : Node.js 18+ (22 recommandé). Aucune dépendance à installer.

```bash
npm start                       # démarre sur http://localhost:8787 (front + API)
PORT=9000 npm start             # autre port (PowerShell : $env:PORT='9000'; npm start)
npm test                        # 41 tests d'intégration du backend
npm run telegram:check          # vérifie le stockage Telegram (si configuré)
```

Le serveur sert **le front et l'API sur la même origine** : ouvrir `http://localhost:8787`, le mode cloud est détecté automatiquement (`/api/health` → `{ ok: true, service: "comut", storage: "disk" }`). Les données sont créées dans `server/data/` par défaut (`db.json`, `secret.txt`, `media/`, `avatars/`). Un fichier `server/.env` est chargé automatiquement au démarrage (sans écraser les variables déjà définies) — copiez `server/.env.example` vers `server/.env`.

Variables d'environnement (voir `server/.env.example`, toutes optionnelles) :

| Variable | Défaut | Rôle |
| --- | --- | --- |
| `PORT` / `HOST` | `8787` / `0.0.0.0` | écoute HTTP |
| `DATA_DIR` | `server/data` | dossier des données (volume persistant en production) |
| `MAX_UPLOAD_MB` | `2048` (disque) / `200` (Telegram) | taille maximale d'un fichier |
| `MAX_AVATAR_MB` | `1.5` | taille maximale d'une photo de profil (data URL décodée) |
| `SESSION_DAYS` | `30` | durée de validité d'une session |
| `ALLOW_ORIGINS` | `*` | origines CORS autorisées, séparées par des virgules |
| `TRUST_PROXY` | `0` | `1` derrière un reverse proxy (lit `X-Forwarded-For`) |
| `SERVE_CLIENT` | `1` | `0` pour servir uniquement l'API |
| `LOG` | `1` | journal minimal des requêtes API |
| `PUBLIC_URL` | vide | URL publique du backend (information) |
| `STORAGE` | `disk` | `disk` (dossier `DATA_DIR/media`) ou `telegram` |
| `TELEGRAM_BOT_TOKEN` | vide | jeton du bot (@BotFather), requis si `STORAGE=telegram` |
| `TELEGRAM_CHAT_ID` | vide | canal privé cible (`-100…`), requis si `STORAGE=telegram` |
| `TELEGRAM_PART_MB` | `15` | taille des parties Telegram en Mo (max 19) |
| `TELEGRAM_API_ROOT` | `https://api.telegram.org` | racine de l'API Bot (serveur Bot API local) |

## Docker

```bash
docker build -t comut .
docker run -d -p 127.0.0.1:8787:8787 -v comut_data:/data --env-file server/.env --name comut comut
```

L'image expose le port `8787`, sert le front et l'API, et attend un volume sur `/data` pour conserver les données (`db.json`, `secret.txt`, avatars et, en mode disque, les médias). Avec `STORAGE=telegram`, le volume ne contient plus que les comptes, métadonnées et avatars.

Ou avec Compose (build local ou image publiée sur GHCR) :

```bash
cp server/.env.example server/.env    # puis éditer ALLOW_ORIGINS, Telegram, etc.
docker compose up -d --build
```

## Déploiement automatique : GitHub Actions + GHCR (+ SSH)

Aucun hébergeur propriétaire n'est requis : le workflow `.github/workflows/ci.yml` fait tout depuis GitHub.

1. **À chaque push / pull request** : job `test` (Node 22) → vérifications syntaxiques + `npm test` (41 tests, dont le stockage Telegram simulé).
2. **Sur `main`** (ou lancement manuel) : job `docker` → construit l'image et la publie sur **GitHub Container Registry** :
   - `ghcr.io/chevalier577pro/comut:latest`
   - `ghcr.io/chevalier577pro/comut:sha-<commit>`
3. **Sur `main`, si les secrets SSH sont renseignés** : job `deploy` → se connecte en SSH au serveur, récupère la dernière image, remplace le conteneur `comut` et vérifie `/api/health`. Sans ces secrets, le job est ignoré avec une simple notice (l'image reste publiée sur GHCR).

### Préparer le serveur (VPS, machine perso, Oracle Cloud gratuit…)

Le serveur cible doit avoir Docker et un accès SSH par clé. Une seule fois :

```bash
sudo mkdir -p /opt/comut/server && sudo chown -R "$USER":"$USER" /opt/comut
# Créer /opt/comut/server/.env (ALLOW_ORIGINS=https://chevalier577pro.github.io, STORAGE, Telegram…)
docker volume create comut_data
```

Le conteneur est publié sur `127.0.0.1:8787` (pas d'exposition directe) : placez un reverse proxy HTTPS devant, par exemple **Caddy** :

```caddyfile
comut.exemple.fr {
    reverse_proxy 127.0.0.1:8787
}
```

(Caddy obtient automatiquement le certificat Let's Encrypt ; ouvrir les ports 80/443. Avec Nginx, transmettre `X-Forwarded-For` et activer `TRUST_PROXY=1`, déjà passé par le déploiement.)

### Secrets GitHub à renseigner

Dans le dépôt : **Settings → Secrets and variables → Actions → New repository secret** :

| Secret | Obligatoire | Rôle |
| --- | --- | --- |
| `DEPLOY_HOST` | oui pour déployer | IP ou nom d'hôte du serveur |
| `DEPLOY_USER` | oui pour déployer | utilisateur SSH (membre du groupe `docker`) |
| `DEPLOY_SSH_KEY` | oui pour déployer | clé privée SSH (le fichier `.pub` correspondant doit être dans `~/.ssh/authorized_keys` du serveur) |
| `DEPLOY_PORT` | non (défaut `22`) | port SSH |
| `DEPLOY_PATH` | non (défaut `/opt/comut`) | dossier contenant `server/.env` sur le serveur |

Notes :

- Le job `deploy` se connecte à GHCR avec le `GITHUB_TOKEN` du workflow pour tirer l'image. Si le paquet `comut` est privé et que le tirage échoue, rendez le paquet public (page du paquet → Package settings) ou utilisez un jeton personnel à la place dans le script de déploiement.
- Sur un hébergeur qui gère lui-même les conteneurs (Railway, Fly.io, Koyeb…), pointez simplement le service sur l'image `ghcr.io/chevalier577pro/comut:latest`, montez un volume sur `/data` et renseignez les mêmes variables d'environnement.
- **Sauvegardes** : sauvegardez le volume `comut_data` (ou `DATA_DIR`) — il contient `db.json`, `secret.txt` et `avatars/` (et les médias si `STORAGE=disk`). Avec Telegram, les fichiers médias sont dans le canal.

### Brancher le front GitHub Pages

Une fois le backend accessible en HTTPS (`https://comut.exemple.fr/api/health` → `ok: true`), mettre cette URL dans `js/config.js` :

```js
window.COMUT_API = 'https://comut.exemple.fr';
```

et s'assurer que `ALLOW_ORIGINS` côté serveur contient `https://chevalier577pro.github.io` (ou l'origine exacte du front). Commiter `js/config.js` suffit : GitHub Pages redéploie le front, qui bascule en mode cloud.

### Sécurité et sauvegardes

- Les mots de passe sont hachés (scrypt + sel), les jetons de session ne sont stockés que hachés côté serveur, les fichiers médias sont protégés par clé HMAC et nécessitent une session.
- `DATA_DIR` contient toutes les données : ne publiez jamais `server/data/` ni `server/.env` (déjà ignorés par `.gitignore` et `.dockerignore`).
- En production, placez le backend derrière HTTPS (Caddy/Nginx + `TRUST_PROXY=1`, ou l'hébergeur qui le fait automatiquement).
