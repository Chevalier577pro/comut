/* ============================================================
   Comut — config.js
   Configuration du front (facultatif).

   Sans configuration, l'application démarre en mode démo local
   (données fictives dans le navigateur, aucun serveur requis).

   Pour activer le backend Comut (dossier server/) :
   - Si le front est servi par le serveur Comut lui-même, la
     détection est automatique (aucune ligne à changer).
   - Si le front est hébergé séparément (ex. GitHub Pages),
     renseignez l'URL de votre backend ci-dessous :
         window.COMUT_API = 'https://mon-comut.onrender.com';
   - Pour tester ponctuellement sans modifier ce fichier :
         https://site/?api=https://mon-comut.onrender.com
     Pour forcer le mode démo hors-ligne : ?api=demo
   ============================================================ */
window.COMUT_API = window.COMUT_API || '';
