# Comut — prototype du site (V1 bêta) + backend

Prototype interactif (HTML / CSS / JS, sans build ni dépendance) pour prévisualiser le futur site **Comut** : partage de photos, vidéos, musiques et archives dans des groupes privés.

Deux modes de fonctionnement :

- **Mode démo** (par défaut sans backend) : tout est simulé dans le navigateur (`localStorage`), aucune donnée ne quitte l'appareil.
- **Mode cloud** (backend Node.js fourni dans `server/`) : comptes, groupes, médias, commentaires, likes, favoris, réglages owner et photos de profil sont réellement stockés et servis par le serveur. Le front bascule automatiquement en mode cloud quand il est servi par le backend, ou via `js/config.js` / `?api=`.

## Ouvrir le prototype

Double-clique sur `index.html` (aucun serveur nécessaire).
Sur ordinateur, un panneau « Aperçu interactif » à gauche permet de sauter directement à chaque écran ; sur mobile (≤ 760 px), l'app occupe tout l'écran.

Astuce : on peut aussi ouvrir un écran précis avec l'ancre : `#onb-lang`, `#tuto`, `#auth`, `#group`, `#media`, `#shorts`, `#music`, `#account`, `#themes`, `#owner`, `#upload`, `#viewer`, `#comments`, `#profile`.

## Ce qui est simulé

- **Onboarding** : choix de la langue (FR par défaut, EN, ES, DE), tutoriel en 4 étapes animées (transition directionnelle à chaque « Suivant », retour possible, mention de l'installation depuis Compte), connexion / inscription avec vérification anti-robot (maintenir le bouton jusqu'au bout, ~1 s).
- **Groupes** : créer un groupe (on devient owner), en rejoindre un avec un code à 9 caractères (`AT5D-T75H0` pour « Les Copains »), écran d'attente puis approbation démo. La carte de groupe du Compte affiche le rôle, le nombre de membres et le code complet, avec « Gérer », « Copier » (copie le code sans changer de groupe actif) et « Ouvrir » (bouton plein) pour le groupe inactif.
- **Application** : 4 onglets avec transitions animées et contenus en cascade.
  - **Médias** : recherche, filtres (Tout, Photos, Vidéos, **Favoris**, Populaires), grille ; message épinglé en haut (1 seul, owner ou admin autorisé), médias épinglés remontés en premier avec pastille ; avatars photo pris en charge. Chaque média porte une **étoile Favori** (elle passe en or) ; la puce « Favoris » filtre les médias aimés (les plus récents en premier) avec un état vide dédié.
  - **Shorts** : défilement vertical ; **tap simple = pause / reprise**, **double-tap = j'aime + cœur animé**, **appui long = lecture ×2 tant que le doigt reste posé, retour à ×1 au relâchement** ; commentaires, partage selon l'owner, **étoile Favori** dans la colonne d'actions. Plus de bouton ×2.
  - **Musique** : bouton **Aléatoire** (icône) à côté de « Tout lire », **étoile Favori** sur chaque piste, lecteur docké au-dessus de la barre de navigation (la liste défile indépendamment).
  - **Compte** : profil (emoji **ou photo importée**, recadrée en carré ~288 px, 5 Mo max), bio, statut, groupes, réglages (apparence, langue, membres, publication, notifications, tutoriel, expérimental, à propos, déconnexion). **L'installation de l'application se trouve ici** (plus dans Expérimental).
- **Panneau owner** : demandes, membres (admin, sourdine, exclusion), permissions des admins (membres / médias / groupe), réglages : code, partage des Shorts, commentaires, approbation, **téléchargement autorisé (oui par défaut)**. Quand le téléchargement est désactivé, le bouton du lecteur reste visible mais grisé et refuse l'action avec un message.
- **Publication** : onglets Photo / Vidéo / Musique / **ZIP** ; la ligne « Formats acceptés » suit le type sélectionné (JPG, PNG, GIF, WEBP · MP4, WEBM, MOV · MP3, WAV, OGG).
  - **ZIP** : l'archive est lue dans le navigateur (sans librairie), analysée puis triée automatiquement (photos, vidéos, musiques) ; les fichiers incompatibles et les fichiers système (`__MACOSX`, `.DS_Store`, `Thumbs.db`, `._*`) sont ignorés et listés ; **une confirmation est toujours demandée** avant l'envoi (rapport : compteurs, titres détectés, fichiers ignorés). Une archive de démo est fournie (1 photo, 2 vidéos, 4 musiques, 2 fichiers ignorés).
- **Épinglage et favoris** : médias (grille ou lecteur) et commentaires (feuille commentaires) épinglables par l'owner et les admins ayant la permission « médias » ; les éléments épinglés passent en premier. Un seul message texte épinglé par groupe, affiché en haut de l'onglet Médias. Dans le lecteur, les boutons « Favori » et « Épingler le média » sont alignés dans une rangée d'outils sous la description. Le favori est un état de démo par média (comme les likes), stocké localement.
- **Thèmes** : 9 thèmes (Clair par défaut) + thème sombre automatique en mode économie de batterie (simulable dans l'onglet Thèmes ou via la batterie réelle si le navigateur l'expose), forçage manuel du sombre.
- **Expérimental / avancé** : économie de données, cache hors-ligne, réduction des animations, vider le cache, infos Telegram, diagnostic.
- **Stockage** : en mode démo, le concept prévoit Telegram (gratuit, illimité, 2 Go/fichier) — aucune donnée n'est réellement envoyée. En mode cloud, les fichiers sont stockés sur votre propre serveur Comut (disque local ou volume persistant de l'hébergeur).

L'état de la démo est conservé dans le `localStorage` (clé `comut-demo-v1`) ; le bouton « Réinitialiser la démo » remet tout à zéro. La photo de profil est stockée localement sous forme de data URL.

## Mode cloud (backend réel)

Quand le backend est détecté, le bandeau « démo » et le panneau « Aperçu interactif » disparaissent et l'application utilise l'API `/api/*` :

- **Comptes** : inscription / connexion (pseudo 3–24 caractères, mot de passe ≥ 8 caractères haché avec scrypt), session par jeton `Bearer` stocké à part (`localStorage.comut-cloud-token`), déconnexion, session expirée → retour à l'écran de connexion.
- **Groupes** : création (code `XXXX-XXXXX`), rejoindre avec un code (approbation owner ou entrée directe selon le réglage), demandes en attente, annulation, approbation/refus, quitter, supprimer (owner).
- **Médias** : envoi réel de photos, vidéos, musiques et archives ZIP (l'archive est lue dans le navigateur puis chaque média est envoyé), stockage dans `DATA_DIR/media/<groupe>/<média>.<ext>`, lecture en streaming (Range supporté pour les vidéos/audios), téléchargement `?dl=1`, protection des fichiers par clé HMAC et jeton de session.
- **Social** : likes, favoris, commentaires, nombre de partages, épinglage des médias et commentaires (owner ou admin avec permission `media`), message épinglé du groupe, avatars photo visibles sur les médias et commentaires.
- **Panneau owner** : demandes, membres (promouvoir admin, sourdine, exclure), permissions des admins (`members`, `media`, `group`), réglages du groupe (partage des Shorts, téléchargement, commentaires, approbation des nouveaux membres), régénération du code d'invitation. Les réglages sont appliqués côté serveur.
- **Profil** : pseudo, emoji/couleur ou photo (data URL redimensionnée, envoyée et stockée dans `DATA_DIR/avatars/`), bio, statut, langue. Les préférences d'affichage (thème, animations, etc.) restent locales au navigateur.
- **Langues** : les messages d'erreur de l'API sont localisés (FR/EN/ES/DE) via l'en-tête `X-Lang`.
- **Robustesse** : base `DATA_DIR/db.json` écrite de façon atomique, limitation de débit (connexion, inscription, upload, API), validation des types de fichiers (magic bytes), CORS configurable, en-têtes de sécurité de base, aucune dépendance npm.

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
js/cloud.js             adaptateur du mode cloud (santé, auth, API, snapshot serveur, polling)
js/zip.js               lecture d'archives ZIP + archive de démo (window.ComutZip)
js/render.js            rendu des écrans et des feuilles (médias cloud, covers, viewer)
js/owner.js             panneau owner
js/main.js              navigation et logique de l'application
server/index.js         serveur HTTP : API /api/*, CORS, fichiers statiques du front
server/api.js           routes REST (auth, groupes, médias, commentaires, profil…)
server/views.js         snapshots serveur (vue complète par utilisateur)
server/store.js         base JSON atomique + fichiers médias/avatars
server/util.js          helpers HTTP, validation, rate limiting, messages localisés
server/.env.example     variables d'environnement (toutes optionnelles)
tests/api.test.js       39 tests d'intégration du backend (node tests/api.test.js)
package.json            scripts npm (start, test)
Dockerfile              image du backend (Node 22 Alpine, volume /data)
render.yaml             blueprint Render.com (service web + disque persistant option)
```

## Mettre en ligne le front (GitHub Pages)

Pousser le dossier tel quel dans un dépôt, puis activer GitHub Pages (branche `main`, racine). Sans configuration, le site fonctionne en **mode démo** (aucune donnée envoyée) ; en HTTPS le service worker s'active et l'installation PWA devient possible (bouton « Installer l'application » dans Compte).

Pour brancher le front GitHub Pages sur un backend Comut distant, renseignez son URL dans `js/config.js` :

```js
window.COMUT_API = 'https://mon-comut.onrender.com';
```

… ou testez ponctuellement avec `https://chevalier577pro.github.io/comut/?api=https://mon-comut.onrender.com` (`?api=demo` force le mode démo). Côté backend, autorisez l'origine du front dans `ALLOW_ORIGINS` (ex. `https://chevalier577pro.github.io`).

## Lancer le backend

Prérequis : Node.js 18+ (22 recommandé). Aucune dépendance à installer.

```bash
npm start                       # démarre sur http://localhost:8787 (front + API)
PORT=9000 npm start             # autre port
npm test                        # 39 tests d'intégration du backend
```

Le serveur sert alors **le front et l'API sur la même origine** : ouvrir `http://localhost:8787`, le mode cloud est détecté automatiquement (`/api/health` → `{ ok: true, service: "comut" }`). Les données sont créées dans `server/data/` par défaut (`db.json`, `secret.txt`, `media/`, `avatars/`).

Variables d'environnement (voir `server/.env.example`, toutes optionnelles) :

| Variable | Défaut | Rôle |
| --- | --- | --- |
| `PORT` / `HOST` | `8787` / `0.0.0.0` | écoute HTTP |
| `DATA_DIR` | `server/data` | dossier des données (volume persistant en production) |
| `MAX_UPLOAD_MB` | `2048` | taille maximale d'un fichier (2 Go, concept Telegram) |
| `MAX_AVATAR_MB` | `1.5` | taille maximale d'une photo de profil (data URL décodée) |
| `SESSION_DAYS` | `30` | durée de validité d'une session |
| `ALLOW_ORIGINS` | `*` | origines CORS autorisées, séparées par des virgules |
| `TRUST_PROXY` | `0` | `1` derrière Render/Railway/Nginx (lit `X-Forwarded-For`) |
| `SERVE_CLIENT` | `1` | `0` pour servir uniquement l'API |
| `LOG` | `1` | journal minimal des requêtes API |
| `PUBLIC_URL` | vide | URL publique du backend (information) |

Avec Node ≥ 20.6, vous pouvez aussi mettre ces variables dans `server/.env` puis lancer `node --env-file=server/.env server/index.js`.

### Docker

```bash
docker build -t comut .
docker run -d -p 8787:8787 -v comut_data:/data --name comut comut
```

L'image expose le port `8787`, sert le front et l'API, et attend un volume sur `/data` pour conserver les données.

### Héberger le backend (Render, Railway, Fly.io, VPS…)

Le backend est un simple processus Node sans dépendance ; n'importe quel hébergeur Node/Docker convient. Avec **Render.com** :

1. Pousser ce dépôt sur GitHub, puis dans Render : **New → Blueprint** et sélectionner le dépôt (le fichier `render.yaml` est détecté).
2. Ajouter un **disque persistant** monté sur `/data` (obligatoire en production : sans disque, le système de fichiers est éphémère et les données sont perdues à chaque redéploiement).
3. Renseigner `ALLOW_ORIGINS` avec l'origine exacte de votre front (ex. `https://chevalier577pro.github.io`) et `PUBLIC_URL` avec l'URL Render du service.
4. Une fois le service en ligne, vérifier `https://<service>.onrender.com/api/health`, puis reporter cette URL dans `js/config.js` du front (ou ouvrir le front avec `?api=…`).

> **Important** : le backend n'est pas déployé automatiquement — il doit être hébergé quelque part (compte Render/Railway/Fly/VPS ou machine personnelle exposée). Tant qu'il n'est pas hébergé, le site GitHub Pages reste en mode démo.

### Sécurité et sauvegardes

- Les mots de passe sont hachés (scrypt + sel), les jetons de session ne sont stockés que hachés côté serveur, les fichiers médias sont protégés par clé HMAC et nécessitent une session.
- `DATA_DIR` contient toutes les données : sauvegardez ce dossier (en particulier `db.json`, `secret.txt`, `media/`, `avatars/`). Ne publiez jamais `server/data/` ni `server/.env` (déjà ignorés par `.gitignore` et `.dockerignore`).
- En production, placez le backend derrière HTTPS (Render/Railway/Fly le font automatiquement ; sur un VPS, utilisez Nginx/Caddy en reverse proxy avec `TRUST_PROXY=1`).
