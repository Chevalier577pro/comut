/* ============================================================
   Comut — zip.js
   Lecture d'archives ZIP (répertoire central) + archive de démo
   Aucune dépendance : les noms de fichiers sont classés par
   extension, puis triés dans photos / vidéos / musiques.
   ============================================================ */
(function () {
  const SIG_EOCD = 0x06054b50;
  const SIG_CENTRAL = 0x02014b50;
  const SIG_LOCAL = 0x04034b50;

  const EXT_KIND = {
    jpg: 'photo', jpeg: 'photo', png: 'photo', gif: 'photo', webp: 'photo',
    mp4: 'video', webm: 'video', mov: 'video',
    mp3: 'music', wav: 'music', ogg: 'music'
  };
  const JUNK = /(^|\/)(__MACOSX|\.DS_Store|Thumbs\.db)(\/|$)|(^|\/)\._/;

  function u16(v, o) { return v.getUint16(o, true); }
  function u32(v, o) { return v.getUint32(o, true); }

  function decodeName(bytes) {
    try { return new TextDecoder('utf-8').decode(bytes); }
    catch (e) { return String.fromCharCode.apply(null, bytes); }
  }

  function titleFrom(name) {
    const base = name.replace(/\\/g, '/').split('/').pop() || '';
    const dot = base.lastIndexOf('.');
    const raw = dot > 0 ? base.slice(0, dot) : base;
    const clean = raw.replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (!clean) return base || 'Sans titre';
    return clean.charAt(0).toUpperCase() + clean.slice(1);
  }

  /**
   * Analyse une archive ZIP et classe ses fichiers.
   * @param {ArrayBuffer|Uint8Array} buffer
   * @returns {{items: Array, ignored: Array, counts: {photo:number, video:number, music:number}}}
   */
  function parse(buffer) {
    const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const len = bytes.byteLength;
    if (len < 22) throw new Error('zip-error');

    // Recherche de l'EOCD (fin du répertoire central), en partant de la fin.
    let eocd = -1;
    const min = Math.max(0, len - 65557);
    for (let i = len - 22; i >= min; i--) {
      if (u32(view, i) === SIG_EOCD) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('zip-error');

    const total = u16(view, eocd + 10);
    const dirSize = u32(view, eocd + 12);
    const dirOff = u32(view, eocd + 16);
    if (dirOff === 0xFFFFFFFF || dirSize === 0xFFFFFFFF || total === 0xFFFF) throw new Error('zip-error');
    if (dirOff + dirSize > len) throw new Error('zip-error');

    const items = [];
    const ignored = [];
    const counts = { photo: 0, video: 0, music: 0 };
    let p = dirOff;
    let guard = 0;

    while (p + 46 <= dirOff + dirSize && guard < 5000) {
      guard++;
      if (u32(view, p) !== SIG_CENTRAL) break;
      const flags = u16(view, p + 8);
      const nameLen = u16(view, p + 28);
      const extraLen = u16(view, p + 30);
      const commentLen = u16(view, p + 32);
      const localOff = u32(view, p + 42);
      const bytesRaw = bytes.subarray(p + 46, p + 46 + nameLen);
      let name = decodeName(bytesRaw).replace(/\\/g, '/');
      p += 46 + nameLen + extraLen + commentLen;

      if (!name || name.endsWith('/')) continue; // dossier
      if (JUNK.test(name)) continue; // métadonnées système
      if ((flags & 0x800) === 0) {
        // Nom historique (CP437) : on tente de décoder proprement les accents UTF-8 fréquents.
        try {
          const utf = new TextDecoder('utf-8', { fatal: true }).decode(bytesRaw);
          if (utf && utf !== name) name = utf;
        } catch (e) { /* on garde le nom décodé */ }
      }
      // Vérifie que l'entrée locale pointe bien dans l'archive.
      if (localOff + 30 > len || u32(view, localOff) !== SIG_LOCAL) {
        ignored.push({ path: name, name: name.split('/').pop() });
        continue;
      }
      const base = name.split('/').pop();
      const dot = base.lastIndexOf('.');
      const ext = dot > 0 ? base.slice(dot + 1).toLowerCase() : '';
      const kind = EXT_KIND[ext];
      if (!kind) { ignored.push({ path: name, name: base }); continue; }
      counts[kind]++;
      items.push({ path: name, name: base, title: titleFrom(name), kind, ext, index: counts[kind] - 1 });
    }

    // Les médias sont regroupés par type (photos, vidéos, musiques).
    const order = { photo: 0, video: 1, music: 2 };
    items.sort((a, b) => (order[a.kind] - order[b.kind]) || (a.index - b.index));
    return { items, ignored, counts };
  }

  /* ---------- Archive de démo (ZIP stocké, valide) ---------- */
  let CRC_TABLE = null;
  function crc32(bytes) {
    if (!CRC_TABLE) {
      CRC_TABLE = new Uint32Array(256);
      for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
        CRC_TABLE[n] = c >>> 0;
      }
    }
    let crc = 0xFFFFFFFF;
    for (let i = 0; i < bytes.length; i++) crc = CRC_TABLE[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }

  const DEMO_ENTRIES = [
    ['photos/coucher-soleil.jpg', 'photo de démo — coucher de soleil'],
    ['videos/soiree-guitare.mp4', 'vidéo de démo — soirée guitare'],
    ['videos/descente-vtt.webm', 'vidéo de démo — descente en VTT'],
    ['musiques/basses-nocturnes.mp3', 'musique de démo — basses nocturnes'],
    ['musiques/melodie-du-dimanche.wav', 'musique de démo — mélodie du dimanche'],
    ['musiques/karaoke-endiable.ogg', 'musique de démo — karaoké endiablé'],
    ['musiques/minuit-sur-la-ville.mp3', 'musique de démo — minuit sur la ville'],
    ['notes.txt', 'Notes de voyage : fichiers incompatibles pour tester le tri.'],
    ['presentation.pdf', 'Document PDF factice (ignoré).'],
    ['__MACOSX/._coucher-soleil.jpg', 'métadonnée macOS (ignorée)']
  ];

  function demoZip() {
    const enc = new TextEncoder();
    const chunks = [];
    const central = [];
    let offset = 0;

    DEMO_ENTRIES.forEach(([path, text], idx) => {
      const nameBytes = enc.encode(path);
      const data = enc.encode(text + ' #' + (idx + 1));
      const crc = crc32(data);
      const local = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(local.buffer);
      lv.setUint32(0, SIG_LOCAL, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true); // noms UTF-8
      lv.setUint16(8, 0, true); // méthode : stocké
      lv.setUint16(10, 0, true); lv.setUint16(12, 0, true); // heure/date
      lv.setUint32(14, crc, true);
      lv.setUint32(18, data.length, true);
      lv.setUint32(22, data.length, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);
      local.set(nameBytes, 30);

      const cen = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(cen.buffer);
      cv.setUint32(0, SIG_CENTRAL, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, 0, true); cv.setUint16(14, 0, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, data.length, true);
      cv.setUint32(24, data.length, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true); cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true); cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      cen.set(nameBytes, 46);
      central.push(cen);

      chunks.push(local, data);
      offset += local.length + data.length;
    });

    const centralSize = central.reduce((n, c) => n + c.length, 0);
    const end = new Uint8Array(22);
    const ev = new DataView(end.buffer);
    ev.setUint32(0, SIG_EOCD, true);
    ev.setUint16(4, 0, true); ev.setUint16(6, 0, true);
    ev.setUint16(8, DEMO_ENTRIES.length, true);
    ev.setUint16(10, DEMO_ENTRIES.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);

    const total = offset + centralSize + end.length;
    const out = new Uint8Array(total);
    let pos = 0;
    chunks.forEach((c) => { out.set(c, pos); pos += c.length; });
    central.forEach((c) => { out.set(c, pos); pos += c.length; });
    out.set(end, pos);
    return out.buffer;
  }

  /* ---------- Extraction d'une entrée (envoi cloud des fichiers du ZIP) ---------- */
  async function extract(buffer, entryPath) {
    const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const len = bytes.byteLength;
    if (len < 22) throw new Error('zip-error');
    let eocd = -1;
    const min = Math.max(0, len - 65557);
    for (let i = len - 22; i >= min; i--) if (u32(view, i) === SIG_EOCD) { eocd = i; break; }
    if (eocd < 0) throw new Error('zip-error');
    let dirSize = u32(view, eocd + 12);
    let dirOff = u32(view, eocd + 16);
    if (dirOff === 0xFFFFFFFF || dirSize === 0xFFFFFFFF || dirOff + dirSize > len) throw new Error('zip-error');
    let p = dirOff, guard = 0;
    while (p + 46 <= dirOff + dirSize && guard < 5000) {
      guard++;
      if (u32(view, p) !== SIG_CENTRAL) break;
      const method = u16(view, p + 10);
      const compSize = u32(view, p + 20);
      const nameLen = u16(view, p + 28);
      const extraLen = u16(view, p + 30);
      const commentLen = u16(view, p + 32);
      const localOff = u32(view, p + 42);
      let name = decodeName(bytes.subarray(p + 46, p + 46 + nameLen)).replace(/\\/g, '/');
      p += 46 + nameLen + extraLen + commentLen;
      if (name !== entryPath) continue;
      if (localOff + 30 > len || u32(view, localOff) !== SIG_LOCAL) throw new Error('zip-error');
      const lNameLen = u16(view, localOff + 26);
      const lExtraLen = u16(view, localOff + 28);
      const start = localOff + 30 + lNameLen + lExtraLen;
      const end = start + compSize;
      if (end > len) throw new Error('zip-error');
      const data = bytes.subarray(start, end);
      if (method === 0) return new Blob([data]);
      if (method === 8 && typeof DecompressionStream !== 'undefined') {
        const ds = new DecompressionStream('deflate-raw');
        const ab = await new Response(new Blob([data]).stream().pipeThrough(ds)).arrayBuffer();
        return new Blob([ab]);
      }
      throw new Error('zip-method');
    }
    return null;
  }

  window.ComutZip = { parse, demoZip, extract };
})();
