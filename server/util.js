/* ============================================================
   Comut — server/util.js
   Utilitaires HTTP, erreurs localisées, rate limiting, crypto
   ============================================================ */
'use strict';

const crypto = require('node:crypto');

const LANGS = ['fr', 'en', 'es', 'de'];

const MESSAGES = {
  BAD_REQUEST: {
    fr: 'Requête invalide.', en: 'Invalid request.', es: 'Solicitud no válida.', de: 'Ungültige Anfrage.'
  },
  UNAUTHENTICATED: {
    fr: 'Session expirée, reconnectez-vous.', en: 'Session expired, please log in again.',
    es: 'Sesión expirada, vuelve a iniciar sesión.', de: 'Sitzung abgelaufen, bitte erneut anmelden.'
  },
  FORBIDDEN: {
    fr: "Vous n'avez pas la permission de faire ça.", en: "You don't have permission to do that.",
    es: 'No tienes permiso para hacer eso.', de: 'Dazu hast du keine Berechtigung.'
  },
  NOT_FOUND: {
    fr: 'Élément introuvable.', en: 'Item not found.', es: 'Elemento no encontrado.', de: 'Nicht gefunden.'
  },
  PSEUDO_TAKEN: {
    fr: 'Ce pseudo est déjà pris.', en: 'This username is already taken.',
    es: 'Este nombre de usuario ya está en uso.', de: 'Dieser Name ist bereits vergeben.'
  },
  PSEUDO_INVALID: {
    fr: 'Pseudo : 3 à 24 caractères (lettres, chiffres, . _ -).',
    en: 'Username: 3 to 24 characters (letters, digits, . _ -).',
    es: 'Usuario: de 3 a 24 caracteres (letras, dígitos, . _ -).',
    de: 'Name: 3 bis 24 Zeichen (Buchstaben, Ziffern, . _ -).'
  },
  PSEUDO_RESERVED: {
    fr: 'Ce pseudo est réservé.', en: 'This username is reserved.', es: 'Este nombre está reservado.', de: 'Dieser Name ist reserviert.'
  },
  PASS_SHORT: {
    fr: 'Mot de passe : 8 caractères minimum.', en: 'Password: at least 8 characters.',
    es: 'Contraseña: mínimo 8 caracteres.', de: 'Passwort: mindestens 8 Zeichen.'
  },
  BAD_CREDENTIALS: {
    fr: 'Pseudo ou mot de passe incorrect.', en: 'Incorrect username or password.',
    es: 'Usuario o contraseña incorrectos.', de: 'Name oder Passwort ist falsch.'
  },
  CODE_INVALID: {
    fr: 'Le code doit contenir 9 caractères (ex. AT5D-T75H0).', en: 'The code must be 9 characters long (e.g. AT5D-T75H0).',
    es: 'El código debe tener 9 caracteres (ej. AT5D-T75H0).', de: 'Der Code muss 9 Zeichen haben (z. B. AT5D-T75H0).'
  },
  CODE_NOT_FOUND: {
    fr: 'Aucun groupe trouvé avec ce code.', en: 'No group found with this code.',
    es: 'No se encontró ningún grupo con ese código.', de: 'Keine Gruppe mit diesem Code gefunden.'
  },
  ALREADY_MEMBER: {
    fr: 'Vous êtes déjà membre de ce groupe.', en: 'You are already a member of this group.',
    es: 'Ya eres miembro de este grupo.', de: 'Du bist bereits Mitglied dieser Gruppe.'
  },
  NAME_INVALID: {
    fr: 'Nom de groupe : 2 à 40 caractères.', en: 'Group name: 2 to 40 characters.',
    es: 'Nombre del grupo: de 2 a 40 caracteres.', de: 'Gruppenname: 2 bis 40 Zeichen.'
  },
  TITLE_REQUIRED: {
    fr: 'Le titre est obligatoire (120 caractères max).', en: 'A title is required (120 characters max).',
    es: 'El título es obligatorio (máx. 120 caracteres).', de: 'Ein Titel ist erforderlich (max. 120 Zeichen).'
  },
  FILE_TOO_LARGE: {
    fr: 'Fichier trop volumineux (max {max} Mo).', en: 'File too large (max {max} MB).',
    es: 'Archivo demasiado grande (máx. {max} MB).', de: 'Datei zu groß (max. {max} MB).'
  },
  FILE_TYPE: {
    fr: "Format de fichier non pris en charge pour ce type.",
    en: 'File format not supported for this media type.',
    es: 'Formato de archivo no compatible con este tipo.',
    de: 'Dateiformat für diesen Medientyp nicht unterstützt.'
  },
  FILE_EMPTY: {
    fr: 'Le fichier est vide.', en: 'The file is empty.', es: 'El archivo está vacío.', de: 'Die Datei ist leer.'
  },
  SHARE_OFF: {
    fr: 'Le partage est désactivé par l’owner.', en: 'Sharing is disabled by the owner.',
    es: 'El owner ha desactivado el compartir.', de: 'Das Teilen wurde vom Owner deaktiviert.'
  },
  DOWNLOAD_OFF: {
    fr: 'Le téléchargement est désactivé par l’owner.', en: 'Downloading is disabled by the owner.',
    es: 'El owner ha desactivado la descarga.', de: 'Der Owner hat das Herunterladen deaktiviert.'
  },
  COMMENTS_OFF: {
    fr: 'Les commentaires sont désactivés par l’owner.', en: 'Comments are disabled by the owner.',
    es: 'El owner ha desactivado los comentarios.', de: 'Kommentare wurden vom Owner deaktiviert.'
  },
  MUTED: {
    fr: 'Vous êtes en sourdine dans ce groupe.', en: 'You are muted in this group.',
    es: 'Estás silenciado en este grupo.', de: 'Du bist in dieser Gruppe stummgeschaltet.'
  },
  TEXT_EMPTY: {
    fr: 'Le message est vide.', en: 'The message is empty.', es: 'El mensaje está vacío.', de: 'Die Nachricht ist leer.'
  },
  TEXT_TOO_LONG: {
    fr: 'Message trop long (max {max} caractères).', en: 'Message too long (max {max} characters).',
    es: 'Mensaje demasiado largo (máx. {max} caracteres).', de: 'Nachricht zu lang (max. {max} Zeichen).'
  },
  RATE_LIMITED: {
    fr: 'Trop de tentatives. Réessayez dans quelques minutes.', en: 'Too many attempts. Try again in a few minutes.',
    es: 'Demasiados intentos. Inténtalo de nuevo en unos minutos.', de: 'Zu viele Versuche. Bitte in ein paar Minuten erneut versuchen.'
  },
  PAYLOAD_TOO_LARGE: {
    fr: 'Données trop volumineuses.', en: 'Payload too large.', es: 'Datos demasiado grandes.', de: 'Daten zu groß.'
  },
  LAST_OWNER: {
    fr: 'Impossible de retirer le owner.', en: 'The owner cannot be removed.', es: 'No se puede quitar al owner.', de: 'Der Owner kann nicht entfernt werden.'
  },
  INTERNAL: {
    fr: 'Erreur serveur. Réessayez.', en: 'Server error. Please try again.', es: 'Error del servidor. Inténtalo de nuevo.', de: 'Serverfehler. Bitte erneut versuchen.'
  },
  STORAGE_ERROR: {
    fr: 'Stockage des médias momentanément indisponible. Réessayez.', en: 'Media storage is temporarily unavailable. Please try again.',
    es: 'Almacenamiento de medios temporalmente no disponible. Inténtalo de nuevo.', de: 'Medienspeicher vorübergehend nicht verfügbar. Bitte erneut versuchen.'
  },
  STORAGE_REQUIRED: {
    fr: "Ce backend n'a pas de stockage de fichiers configuré.", en: 'This backend has no file storage configured.',
    es: 'Este backend no tiene almacenamiento de archivos configurado.', de: 'Dieses Backend hat keinen Dateispeicher konfiguriert.'
  }
};

function normalizeLang(l) {
  const s = String(l || '').slice(0, 2).toLowerCase();
  return LANGS.includes(s) ? s : 'fr';
}

function langOf(req, explicit) {
  if (explicit) return normalizeLang(explicit);
  return normalizeLang(req.headers['x-lang'] || (req.headers['accept-language'] || '').slice(0, 2));
}

class HttpError extends Error {
  constructor(status, code, params, lang) {
    super(code);
    this.status = status;
    this.code = code;
    this.params = params || null;
    this.lang = lang || null;
  }
}

function messageFor(code, lang, params) {
  const lang2 = normalizeLang(lang);
  let msg = (MESSAGES[code] && (MESSAGES[code][lang2] || MESSAGES[code].fr)) || MESSAGES.INTERNAL[lang2] || code;
  if (params) {
    for (const k of Object.keys(params)) msg = msg.replace(new RegExp('\\{' + k + '\\}', 'g'), String(params[k]));
  }
  return msg;
}

function errorBody(err, lang) {
  if (err instanceof HttpError) {
    return { status: err.status, body: { error: err.code, message: messageFor(err.code, err.lang || lang, err.params) } };
  }
  return { status: 500, body: { error: 'INTERNAL', message: messageFor('INTERNAL', lang) } };
}

/* ---------- Réponses ---------- */
function baseHeaders(extra) {
  return Object.assign({
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'X-Frame-Options': 'DENY'
  }, extra || {});
}

function sendJson(res, status, obj, extraHeaders) {
  if (res.writableEnded) return;
  const body = JSON.stringify(obj);
  res.writeHead(status, baseHeaders(Object.assign({
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store'
  }, extraHeaders || {})));
  res.end(body);
}

function sendText(res, status, text, extraHeaders) {
  if (res.writableEnded) return;
  res.writeHead(status, baseHeaders(Object.assign({
    'Content-Type': 'text/plain; charset=utf-8',
    'Content-Length': Buffer.byteLength(text),
    'Cache-Control': 'no-store'
  }, extraHeaders || {})));
  res.end(text);
}

/* ---------- Lecture du corps ---------- */
function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let done = false;
    const fail = (err) => { if (!done) { done = true; req.removeAllListeners('data'); req.resume(); reject(err); } };
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { fail(new HttpError(413, 'PAYLOAD_TOO_LARGE')); return; }
      chunks.push(c);
    });
    req.on('end', () => { if (!done) { done = true; resolve(Buffer.concat(chunks)); } });
    req.on('error', (e) => fail(e));
    req.on('aborted', () => fail(new HttpError(400, 'BAD_REQUEST')));
  });
}

async function readJson(req, limit, lang) {
  const type = String(req.headers['content-type'] || '');
  if (type && !/^application\/json\b/i.test(type)) throw new HttpError(415, 'BAD_REQUEST', null, lang);
  const buf = await readBody(req, limit || 1024 * 1024);
  if (!buf.length) return {};
  try {
    const v = JSON.parse(buf.toString('utf8'));
    if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error('not-object');
    return v;
  } catch (e) {
    throw new HttpError(400, 'BAD_REQUEST', null, lang);
  }
}

/* ---------- Crypto ---------- */
const hashToken = (token) => crypto.createHash('sha256').update(String(token)).digest('hex');
const randomToken = () => crypto.randomBytes(32).toString('hex');
const randomId = (prefix, n) => prefix + crypto.randomBytes(n || 8).toString('hex');
const sha256 = (s) => crypto.createHash('sha256').update(s).digest();

function scryptHash(password, saltHex) {
  const salt = Buffer.from(saltHex, 'hex');
  return crypto.scryptSync(String(password), salt, 64).toString('hex');
}

function safeEqualHex(a, b) {
  try {
    const ba = Buffer.from(String(a), 'hex');
    const bb = Buffer.from(String(b), 'hex');
    return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
  } catch (e) { return false; }
}

function hmacHex(secret, data, len) {
  return crypto.createHmac('sha256', secret).update(data).digest('hex').slice(0, len || 32);
}

/* ---------- Rate limiting (fenêtre fixe, en mémoire) ---------- */
class RateLimiter {
  constructor() { this.buckets = new Map(); this.lastSweep = Date.now(); }
  hit(key, max, windowMs) {
    const now = Date.now();
    let b = this.buckets.get(key);
    if (!b || now >= b.reset) { b = { count: 0, reset: now + windowMs }; this.buckets.set(key, b); }
    b.count += 1;
    if (now - this.lastSweep > 60000) this.sweep(now);
    return { ok: b.count <= max, remaining: Math.max(0, max - b.count), retryAfter: Math.ceil((b.reset - now) / 1000) };
  }
  sweep(now) {
    this.lastSweep = now;
    for (const [k, b] of this.buckets) if (now >= b.reset) this.buckets.delete(k);
  }
}

function clientIp(req, trustProxy) {
  if (trustProxy) {
    const xf = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    if (xf) return xf;
  }
  return (req.socket && req.socket.remoteAddress) || 'unknown';
}

/* ---------- Divers ---------- */
function pick(list) { return list[Math.floor(Math.random() * list.length)]; }

function stripCode(s) {
  return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function cleanStr(v, max) {
  return String(v == null ? '' : v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, max);
}

module.exports = {
  LANGS, MESSAGES, HttpError, normalizeLang, langOf, messageFor, errorBody,
  baseHeaders, sendJson, sendText, readBody, readJson,
  hashToken, randomToken, randomId, sha256, scryptHash, safeEqualHex, hmacHex,
  RateLimiter, clientIp, pick, stripCode, cleanStr
};
