/* ============================================================
   Comut — server/telegram-check.js
   Vérifie la configuration du stockage Telegram (TELEGRAM_BOT_TOKEN,
   TELEGRAM_CHAT_ID) et envoie un petit fichier test dans le canal.
   Utilisation :
       node server/telegram-check.js
   (les variables peuvent venir de l'environnement ou de server/.env)
   ============================================================ */
'use strict';

const path = require('node:path');
const { loadDotEnv } = require('./index');
const { TelegramStorage } = require('./telegram');

(async () => {
  loadDotEnv(path.join(__dirname, '.env'));
  const token = process.env.TELEGRAM_BOT_TOKEN || '';
  const chatId = process.env.TELEGRAM_CHAT_ID || '';
  if (!token || !chatId) {
    console.error('❌ Renseignez TELEGRAM_BOT_TOKEN et TELEGRAM_CHAT_ID (environnement ou server/.env).');
    process.exit(1);
  }
  let tg;
  try {
    tg = new TelegramStorage({
      token, chatId,
      apiRoot: process.env.TELEGRAM_API_ROOT || undefined,
      partBytes: Math.floor(Number(process.env.TELEGRAM_PART_MB || 15) * 1048576)
    });
  } catch (e) {
    console.error('❌ ' + e.message);
    process.exit(1);
  }
  try {
    const info = await tg.check();
    console.log('✅ Bot : ' + info.bot + '  →  canal « ' + info.chat + ' » (' + info.type + ')');
    const payload = Buffer.from('Comut — test de stockage Telegram ' + new Date().toISOString() + '\n');
    const entry = await tg.put(payload, { kind: 'test', title: 'test de stockage', name: 'comut-test.txt', ext: 'txt' });
    console.log('✅ Envoi : ' + entry.parts.length + ' message(s), ' + entry.total + ' octets, sha ' + entry.sha.slice(0, 12) + '…');
    const back = await tg.getBuffer(entry);
    if (!back.equals(payload)) throw new Error('le fichier relu est différent de l’original');
    console.log('✅ Relecture : identique (' + back.length + ' octets)');
    await tg.remove(entry);
    console.log('✅ Nettoyage : message de test supprimé du canal');
    console.log('\nLe stockage Telegram est prêt : ajoutez STORAGE=telegram sur votre serveur.');
  } catch (e) {
    console.error('❌ ' + (e && e.message ? e.message : e));
    console.error('   Vérifiez le jeton du bot (@BotFather), que le bot est ADMIN du canal (ou membre autorisé), et TELEGRAM_CHAT_ID.');
    process.exit(1);
  }
})();
