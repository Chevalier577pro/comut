# Comut — prototype du site (V1 bêta)

Prototype interactif (HTML / CSS / JS, sans build ni dépendance) pour prévisualiser le futur site **Comut** : partage de photos, vidéos, musiques et archives dans des groupes privés.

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
- **Stockage** : le concept prévoit Telegram (gratuit, illimité, 2 Go/fichier) — aucune donnée n'est réellement envoyée ici.

L'état de la démo est conservé dans le `localStorage` (clé `comut-demo-v1`) ; le bouton « Réinitialiser la démo » remet tout à zéro. La photo de profil est stockée localement sous forme de data URL.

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
css/v1.css              surcouche V1 bêta (animations, drapeau, profil, groupes, labo, ZIP, épingles, Shorts, lecteur docké)
js/i18n-fr|en|es|de.js  traductions (le contenu des utilisateurs reste en français)
js/core.js              état, persistance, thèmes, batterie, utilitaires
js/zip.js               lecture d'archives ZIP + archive de démo (window.ComutZip)
js/render.js            rendu des écrans et des feuilles
js/owner.js             panneau owner
js/main.js              navigation et logique de la démo
```

## Mettre en ligne (GitHub Pages)

Pousser le dossier tel quel dans un dépôt, puis activer GitHub Pages (branche `main`, racine). Le site fonctionne sans configuration ; en HTTPS le service worker s'active et l'installation PWA devient possible (bouton « Installer l'application » dans Compte).
