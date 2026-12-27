const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const VAULT_FILENAME = 'vault.enc';
const INBOX_FILENAME = 'vault_inbox.enc';
const BACKUP_FORMAT_KZV = 'kyorenzu-vault-backup';
const BACKUP_FORMAT_JSON = 'kyorenzu-vault-json';
const CSV_HEADERS = [
  'mal_id',
  'title',
  'status',
  'score',
  'episodes_watched',
  'total_episodes',
  'year',
  'studio',
  'genres',
  'notes',
];
const SCRYPT_OPTS = { N: 16384, r: 8, p: 1 };
const RSA_OAEP_OPTS = {
  padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
  oaepHash: 'sha256',
};
const KEY_LEN = 32;
const SALT_LEN = 32;
const IV_LEN = 12;

function defaultVaultData() {
  return {
    items: [],
    settings: {
      autoLockMinutes: 10,
      lockNsfw: false,
    },
  };
}

function normalizeSettings(raw) {
  const autoLockMinutes = Number(raw && raw.autoLockMinutes);
  const validTimeout =
    Number.isFinite(autoLockMinutes) && autoLockMinutes >= 0
      ? Math.round(autoLockMinutes)
      : 10;
  return {
    autoLockMinutes: validTimeout,
    lockNsfw: Boolean(raw && raw.lockNsfw),
  };
}

function normalizeVaultData(raw) {
  const items = Array.isArray(raw && raw.items) ? raw.items : [];
  return {
    items,
    settings: normalizeSettings(raw && raw.settings),
  };
}

function deriveKey(password, salt) {
  return crypto.scryptSync(String(password), salt, KEY_LEN, SCRYPT_OPTS);
}

function generateDropBoxKeyPair() {
  return crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
}

function buildNormalizedItem(rawItem = {}, prev = {}) {
  const malId = Number(rawItem.mal_id ?? prev.mal_id);
  const nowIso = new Date().toISOString();

  const totalEps =
    rawItem.total_episodes !== undefined
      ? Number(rawItem.total_episodes) || 0
      : Number(prev.total_episodes) || 0;
  let episodesWatched =
    rawItem.episodes_watched !== undefined
      ? Math.max(0, Math.floor(Number(rawItem.episodes_watched) || 0))
      : Math.max(0, Math.floor(Number(prev.episodes_watched) || 0));
  if (totalEps > 0 && episodesWatched > totalEps) {
    episodesWatched = totalEps;
  }

  let status =
    rawItem.status !== undefined
      ? String(rawItem.status || 'Plan to Watch')
      : String(prev.status || 'Plan to Watch');
  if (totalEps > 0 && episodesWatched >= totalEps) {
    status = 'Completed';
  } else if (episodesWatched > 0 && status === 'Plan to Watch') {
    status = 'Watching';
  }

  const score =
    rawItem.score !== undefined
      ? Math.max(0, Math.min(10, Number(rawItem.score) || 0))
      : Math.max(0, Math.min(10, Number(prev.score) || 0));

  return {
    mal_id: malId,
    title: String(rawItem.title ?? prev.title ?? `Anime ${malId}`),
    title_original: rawItem.title_original ?? prev.title_original ?? null,
    title_english: rawItem.title_english ?? prev.title_english ?? '',
    cover_url: rawItem.cover_url ?? prev.cover_url ?? '',
    genres: rawItem.genres ?? prev.genres ?? '',
    studio: rawItem.studio ?? prev.studio ?? '',
    year: rawItem.year ?? prev.year ?? null,
    synopsis: rawItem.synopsis ?? prev.synopsis ?? '',
    global_score: rawItem.global_score ?? prev.global_score ?? null,
    total_episodes: totalEps || null,
    episodes_watched: episodesWatched,
    status,
    score,
    notes: rawItem.notes !== undefined ? String(rawItem.notes) : String(prev.notes || ''),
    added_at: prev.added_at || nowIso,
    updated_at: nowIso,
  };
}

function mergeItemIntoList(items, rawItem, { preserveExistingProgress = false } = {}) {
  const malId = Number(rawItem.mal_id);
  const existingIdx = items.findIndex((i) => Number(i.mal_id) === malId);
  const prev = existingIdx !== -1 ? items[existingIdx] : {};

  let incoming = rawItem;
  if (preserveExistingProgress && existingIdx !== -1) {
    const prevWatched = Math.max(0, Math.floor(Number(prev.episodes_watched) || 0));
    const incWatched = Math.max(0, Math.floor(Number(rawItem.episodes_watched) || 0));
    const prevScore = Math.max(0, Math.min(10, Number(prev.score) || 0));
    const incScore = Math.max(0, Math.min(10, Number(rawItem.score) || 0));
    const prevNotes = String(prev.notes || '');
    const incNotes = String(rawItem.notes || '');

    incoming = {
      ...rawItem,
      episodes_watched: Math.max(prevWatched, incWatched),
      score: prevScore > 0 ? prevScore : incScore,
      notes: prevNotes.length > 0 ? prevNotes : incNotes,
      status: prev.status || rawItem.status || 'Plan to Watch',
    };
  }

  const merged = buildNormalizedItem(incoming, prev);
  if (existingIdx !== -1) {
    items[existingIdx] = merged;
  } else {
    items.unshift(merged);
  }
  return merged;
}

function encryptPayload(data, key, salt, lockNsfw, dropBox) {
  const iv = crypto.randomBytes(IV_LEN);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const payload = {
    items: data.items,
    settings: data.settings,
    dropBox,
  };
  const plaintext = Buffer.from(JSON.stringify(payload), 'utf8');
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    v: 2,
    kdf: 'scrypt',
    lockNsfw: Boolean(lockNsfw),
    dropBoxPublicKey: dropBox.publicKey,
    salt: salt.toString('base64'),
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    ciphertext: ciphertext.toString('base64'),
  };
}

function decryptEnvelope(envelope, key) {
  const iv = Buffer.from(envelope.iv, 'base64');
  const tag = Buffer.from(envelope.tag, 'base64');
  const ciphertext = Buffer.from(envelope.ciphertext, 'base64');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  const parsed = JSON.parse(plaintext.toString('utf8'));
  const dropBox =
    parsed && parsed.dropBox && parsed.dropBox.publicKey && parsed.dropBox.privateKey
      ? {
          publicKey: String(parsed.dropBox.publicKey),
          privateKey: String(parsed.dropBox.privateKey),
        }
      : null;
  return {
    data: normalizeVaultData(parsed),
    dropBox,
  };
}

function normalizeImportStatus(raw) {
  const s = String(raw || '').trim().toLowerCase().replace(/[_]+/g, ' ');
  if (s === 'watching') return 'Watching';
  if (s === 'completed') return 'Completed';
  if (s === 'dropped') return 'Dropped';
  if (s === 'on hold' || s === 'on-hold') return 'On-Hold';
  if (s === 'planned' || s === 'plan to watch') return 'Plan to Watch';
  return 'Plan to Watch';
}

function escapeCsvCell(val) {
  if (val === null || val === undefined) return '';
  const str = String(val);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function parseCsv(text) {
  const src = String(text || '').replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (src[i + 1] === '\n') i++;
      row.push(field);
      field = '';
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
    } else if (ch === '\n') {
      row.push(field);
      field = '';
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
    } else {
      field += ch;
    }
  }
  row.push(field);
  if (row.some((c) => c.length > 0)) rows.push(row);
  return rows;
}

function decodeXmlEntities(str) {
  return String(str || '').replace(
    /&(lt|gt|quot|apos|amp|#x[0-9a-fA-F]+|#[0-9]+);/g,
    (match, ent) => {
      if (ent === 'lt') return '<';
      if (ent === 'gt') return '>';
      if (ent === 'quot') return '"';
      if (ent === 'apos') return "'";
      if (ent === 'amp') return '&';
      if (ent.startsWith('#x')) return String.fromCodePoint(parseInt(ent.slice(2), 16));
      if (ent.startsWith('#')) return String.fromCodePoint(parseInt(ent.slice(1), 10));
      return match;
    }
  );
}

function extractXmlTag(block, tagName) {
  const re = new RegExp(`<${tagName}\\b[^>]*>([\\s\\S]*?)</${tagName}>`, 'i');
  const m = block.match(re);
  if (!m) return '';
  const inner = m[1].trim();
  const cdataMatch = inner.match(/^<!\[CDATA\[([\s\S]*?)\]\]>$/);
  if (cdataMatch) {
    return cdataMatch[1];
  }
  return decodeXmlEntities(inner);
}

function parseMalXml(xmlText) {
  const cleaned = String(xmlText || '').replace(/<!--[\s\S]*?-->/g, '');
  const items = [];
  const animeRe = /<anime\b[^>]*>([\s\S]*?)<\/anime>/gi;
  let m;
  while ((m = animeRe.exec(cleaned)) !== null) {
    const block = m[1];
    const malId = Number(extractXmlTag(block, 'series_animedb_id'));
    if (!Number.isFinite(malId) || malId <= 0) continue;
    const title = extractXmlTag(block, 'series_title').trim();
    const totalEpisodesRaw = Number(extractXmlTag(block, 'series_episodes'));
    const watchedRaw = Number(extractXmlTag(block, 'my_watched_episodes'));
    const scoreRaw = Number(extractXmlTag(block, 'my_score'));
    const statusRaw = extractXmlTag(block, 'my_status');
    const comments = extractXmlTag(block, 'my_comments');

    items.push({
      mal_id: malId,
      title: title || `Anime ${malId}`,
      total_episodes: Number.isFinite(totalEpisodesRaw) && totalEpisodesRaw > 0 ? totalEpisodesRaw : null,
      episodes_watched: Number.isFinite(watchedRaw) && watchedRaw >= 0 ? Math.floor(watchedRaw) : 0,
      score: Number.isFinite(scoreRaw) && scoreRaw >= 0 ? scoreRaw : 0,
      status: normalizeImportStatus(statusRaw),
      notes: comments || '',
    });
  }
  return items;
}

function csvToItems(csvText) {
  const rows = parseCsv(csvText);
  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.trim().toLowerCase());
  const idx = (names) => {
    for (const n of names) {
      const found = headers.indexOf(n);
      if (found !== -1) return found;
    }
    return -1;
  };

  const malIdIdx = idx(['mal_id', 'id', 'series_animedb_id']);
  if (malIdIdx === -1) return [];
  const titleIdx = idx(['title', 'title_english', 'series_title']);
  const statusIdx = idx(['status', 'my_status']);
  const scoreIdx = idx(['score', 'my_score']);
  const watchedIdx = idx(['episodes_watched', 'watched', 'my_watched_episodes']);
  const totalIdx = idx(['total_episodes', 'episodes', 'series_episodes']);
  const yearIdx = idx(['year']);
  const studioIdx = idx(['studio']);
  const genresIdx = idx(['genres']);
  const notesIdx = idx(['notes', 'my_comments']);

  const items = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const malId = Number(r[malIdIdx]);
    if (!Number.isFinite(malId) || malId <= 0) continue;
    const item = { mal_id: malId };
    if (titleIdx !== -1 && r[titleIdx] !== undefined && r[titleIdx].trim() !== '') {
      item.title = r[titleIdx].trim();
    }
    if (statusIdx !== -1 && r[statusIdx] !== undefined) {
      item.status = normalizeImportStatus(r[statusIdx]);
    }
    if (scoreIdx !== -1 && r[scoreIdx] !== undefined && r[scoreIdx].trim() !== '') {
      const sc = Number(r[scoreIdx]);
      if (Number.isFinite(sc)) item.score = sc;
    }
    if (watchedIdx !== -1 && r[watchedIdx] !== undefined && r[watchedIdx].trim() !== '') {
      const ew = Number(r[watchedIdx]);
      if (Number.isFinite(ew)) item.episodes_watched = Math.max(0, Math.floor(ew));
    }
    if (totalIdx !== -1 && r[totalIdx] !== undefined && r[totalIdx].trim() !== '') {
      const te = Number(r[totalIdx]);
      if (Number.isFinite(te) && te > 0) item.total_episodes = Math.floor(te);
    }
    if (yearIdx !== -1 && r[yearIdx] !== undefined && r[yearIdx].trim() !== '') {
      const y = r[yearIdx].trim();
      item.year = /^\d+$/.test(y) ? Number(y) : y;
    }
    if (studioIdx !== -1 && r[studioIdx] !== undefined) item.studio = r[studioIdx];
    if (genresIdx !== -1 && r[genresIdx] !== undefined) item.genres = r[genresIdx];
    if (notesIdx !== -1 && r[notesIdx] !== undefined) item.notes = r[notesIdx];
    items.push(item);
  }
  return items;
}

function jsonToItems(parsed) {
  if (Array.isArray(parsed)) return parsed;
  if (parsed && Array.isArray(parsed.items)) return parsed.items;
  return [];
}

function detectBackupFormat(filePath, rawText) {
  const ext = path.extname(String(filePath || '')).toLowerCase();
  const trimmed = String(rawText || '').replace(/^\uFEFF/, '').trim();
  if (ext === '.kzv') return 'kzv';
  if (ext === '.xml') return 'xml';
  if (ext === '.csv') return 'csv';
  if (ext === '.json') {
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && parsed.format === BACKUP_FORMAT_KZV && parsed.salt && parsed.iv && parsed.tag && parsed.ciphertext) {
        return 'kzv';
      }
    } catch {
      // fall through
    }
    return 'json';
  }
  if (trimmed.startsWith('<')) return 'xml';
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && parsed.format === BACKUP_FORMAT_KZV && parsed.salt && parsed.iv && parsed.tag && parsed.ciphertext) {
        return 'kzv';
      }
    } catch {
      // fall through
    }
    return 'json';
  }
  return 'csv';
}

function writeTextAtomic(filePath, content) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.tmp`;
  fs.writeFileSync(tmpPath, content, { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmpPath, filePath);
  try {
    fs.chmodSync(filePath, 0o600);
  } catch {
    // ignore on platforms without POSIX chmod
  }
}

function createVaultManager({ userDataPath }) {
  const vaultPath = path.join(userDataPath, VAULT_FILENAME);
  const inboxPath = path.join(userDataPath, INBOX_FILENAME);
  let unlockedKey = null;
  let unlockedSalt = null;
  let unlockedData = null;
  let unlockedDropBox = null;

  function readEnvelope() {
    if (!fs.existsSync(vaultPath)) return null;
    try {
      const raw = fs.readFileSync(vaultPath, 'utf8');
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.salt || !parsed.iv || !parsed.tag || !parsed.ciphertext) {
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  }

  function readInboxEntries() {
    if (!fs.existsSync(inboxPath)) return [];
    try {
      const raw = fs.readFileSync(inboxPath, 'utf8');
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function writeJsonAtomic(filePath, obj) {
    writeTextAtomic(filePath, JSON.stringify(obj));
  }

  function persistCurrent() {
    if (!unlockedKey || !unlockedSalt || !unlockedData || !unlockedDropBox) {
      throw new Error('Vault is locked.');
    }
    const envelope = encryptPayload(
      unlockedData,
      unlockedKey,
      unlockedSalt,
      unlockedData.settings.lockNsfw,
      unlockedDropBox
    );
    writeJsonAtomic(vaultPath, envelope);
  }

  function getStatus() {
    const envelope = readEnvelope();
    const configured = Boolean(envelope);
    const unlocked = Boolean(unlockedKey && unlockedData);
    return {
      configured,
      unlocked,
      lockNsfw: unlocked
        ? Boolean(unlockedData.settings.lockNsfw)
        : Boolean(envelope && envelope.lockNsfw),
      itemCount: unlocked ? unlockedData.items.length : null,
      settings: unlocked ? { ...unlockedData.settings } : null,
    };
  }

  function cloneData() {
    if (!unlockedData) return null;
    return {
      items: unlockedData.items.map((item) => ({ ...item })),
      settings: { ...unlockedData.settings },
    };
  }

  function lock() {
    if (unlockedKey) {
      unlockedKey.fill(0);
    }
    unlockedKey = null;
    unlockedSalt = null;
    unlockedData = null;
    unlockedDropBox = null;
    return { ok: true, status: getStatus() };
  }

  function setup({ password, settings } = {}) {
    if (readEnvelope()) {
      return { ok: false, error: 'Vault is already configured.', status: getStatus() };
    }
    const pw = String(password || '');
    if (pw.length < 4) {
      return { ok: false, error: 'Password must be at least 4 characters.', status: getStatus() };
    }
    const salt = crypto.randomBytes(SALT_LEN);
    const key = deriveKey(pw, salt);
    const data = defaultVaultData();
    if (settings) {
      data.settings = normalizeSettings(settings);
    }
    unlockedKey = key;
    unlockedSalt = salt;
    unlockedData = data;
    unlockedDropBox = generateDropBoxKeyPair();
    try {
      persistCurrent();
    } catch (err) {
      lock();
      return { ok: false, error: err && err.message ? err.message : String(err), status: getStatus() };
    }
    return { ok: true, status: getStatus(), data: cloneData() };
  }

  function unlock({ password } = {}) {
    const envelope = readEnvelope();
    if (!envelope) {
      return { ok: false, error: 'Vault has not been set up yet.', status: getStatus() };
    }
    const pw = String(password || '');
    const salt = Buffer.from(envelope.salt, 'base64');
    let key;
    try {
      key = deriveKey(pw, salt);
      const { data, dropBox } = decryptEnvelope(envelope, key);
      if (unlockedKey) unlockedKey.fill(0);
      unlockedKey = key;
      unlockedSalt = salt;
      unlockedData = data;

      let needsPersist = false;
      if (!dropBox || !dropBox.publicKey || !dropBox.privateKey || !envelope.dropBoxPublicKey) {
        unlockedDropBox = generateDropBoxKeyPair();
        needsPersist = true;
      } else {
        unlockedDropBox = dropBox;
      }

      let mergedDropCount = 0;
      const hasInboxFile = fs.existsSync(inboxPath);
      if (hasInboxFile) {
        const entries = readInboxEntries();
        for (const entry of entries) {
          if (!entry || !entry.encryptedKey || !entry.iv || !entry.tag || !entry.ciphertext) {
            continue;
          }
          let dataKey = null;
          try {
            dataKey = crypto.privateDecrypt(
              { key: unlockedDropBox.privateKey, ...RSA_OAEP_OPTS },
              Buffer.from(entry.encryptedKey, 'base64')
            );
            const decipher = crypto.createDecipheriv(
              'aes-256-gcm',
              dataKey,
              Buffer.from(entry.iv, 'base64')
            );
            decipher.setAuthTag(Buffer.from(entry.tag, 'base64'));
            const plaintext = Buffer.concat([
              decipher.update(Buffer.from(entry.ciphertext, 'base64')),
              decipher.final(),
            ]);
            const item = JSON.parse(plaintext.toString('utf8'));
            const malId = Number(item && item.mal_id);
            if (Number.isFinite(malId) && malId > 0) {
              mergeItemIntoList(unlockedData.items, item, { preserveExistingProgress: true });
              mergedDropCount++;
            }
          } catch {
            // skip malformed/corrupt entry without failing unlock
          } finally {
            if (dataKey) dataKey.fill(0);
          }
        }
      }

      if (needsPersist || mergedDropCount > 0) {
        persistCurrent();
      }
      if (hasInboxFile) {
        try {
          if (fs.existsSync(inboxPath)) fs.unlinkSync(inboxPath);
        } catch {
          // ignore cleanup failure
        }
      }

      return { ok: true, status: getStatus(), data: cloneData(), mergedDropCount };
    } catch {
      if (key) key.fill(0);
      lock();
      return { ok: false, error: 'Incorrect password.', status: getStatus() };
    }
  }

  function getData() {
    if (!unlockedKey || !unlockedData) {
      return { ok: false, error: 'Vault is locked.', status: getStatus() };
    }
    return { ok: true, status: getStatus(), data: cloneData() };
  }

  function upsertItem(rawItem = {}) {
    if (!unlockedKey || !unlockedData) {
      return { ok: false, error: 'Vault is locked.', status: getStatus() };
    }
    const malId = Number(rawItem.mal_id);
    if (!Number.isFinite(malId) || malId <= 0) {
      return { ok: false, error: 'Invalid anime ID.', status: getStatus() };
    }

    mergeItemIntoList(unlockedData.items, rawItem, { preserveExistingProgress: false });
    persistCurrent();
    return { ok: true, status: getStatus(), data: cloneData() };
  }

  function stashItem(rawItem = {}) {
    const malId = Number(rawItem.mal_id);
    if (!Number.isFinite(malId) || malId <= 0) {
      return { ok: false, error: 'Invalid anime ID.', status: getStatus() };
    }

    if (unlockedKey && unlockedData) {
      const res = upsertItem(rawItem);
      return { ...res, mode: 'direct' };
    }

    const envelope = readEnvelope();
    if (!envelope) {
      return { ok: false, notConfigured: true, error: 'Vault is not configured.', status: getStatus() };
    }
    if (!envelope.dropBoxPublicKey) {
      return {
        ok: false,
        needsUpgrade: true,
        error: 'Unlock vault once to enable locked drop-box.',
        status: getStatus(),
      };
    }

    const normalized = buildNormalizedItem(rawItem);
    const dataKey = crypto.randomBytes(KEY_LEN);
    let sealedEntry;
    try {
      const iv = crypto.randomBytes(IV_LEN);
      const cipher = crypto.createCipheriv('aes-256-gcm', dataKey, iv);
      const plaintext = Buffer.from(JSON.stringify(normalized), 'utf8');
      const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
      const tag = cipher.getAuthTag();
      const encryptedKey = crypto.publicEncrypt(
        { key: envelope.dropBoxPublicKey, ...RSA_OAEP_OPTS },
        dataKey
      );
      sealedEntry = {
        v: 1,
        encryptedKey: encryptedKey.toString('base64'),
        iv: iv.toString('base64'),
        tag: tag.toString('base64'),
        ciphertext: ciphertext.toString('base64'),
      };
    } finally {
      dataKey.fill(0);
    }

    const entries = readInboxEntries();
    entries.push(sealedEntry);
    writeJsonAtomic(inboxPath, entries);
    return { ok: true, mode: 'dropbox', status: getStatus() };
  }

  function removeItem({ mal_id } = {}) {
    if (!unlockedKey || !unlockedData) {
      return { ok: false, error: 'Vault is locked.', status: getStatus() };
    }
    const targetId = Number(mal_id);
    unlockedData.items = unlockedData.items.filter((i) => Number(i.mal_id) !== targetId);
    persistCurrent();
    return { ok: true, status: getStatus(), data: cloneData() };
  }

  function updateSettings(nextSettings = {}) {
    if (!unlockedKey || !unlockedData) {
      return { ok: false, error: 'Vault is locked.', status: getStatus() };
    }
    unlockedData.settings = normalizeSettings({
      ...unlockedData.settings,
      ...nextSettings,
    });
    persistCurrent();
    return { ok: true, status: getStatus(), data: cloneData() };
  }

  function changePassword({ currentPassword, newPassword } = {}) {
    if (!unlockedKey || !unlockedData || !unlockedSalt) {
      return { ok: false, error: 'Vault is locked.', status: getStatus() };
    }
    const curPw = String(currentPassword || '');
    const nextPw = String(newPassword || '');
    if (nextPw.length < 4) {
      return { ok: false, error: 'New password must be at least 4 characters.', status: getStatus() };
    }
    const verifyKey = deriveKey(curPw, unlockedSalt);
    let matches = false;
    try {
      matches =
        verifyKey.length === unlockedKey.length &&
        crypto.timingSafeEqual(verifyKey, unlockedKey);
    } finally {
      verifyKey.fill(0);
    }
    if (!matches) {
      return { ok: false, error: 'Current password is incorrect.', status: getStatus() };
    }
    const newSalt = crypto.randomBytes(SALT_LEN);
    const newKey = deriveKey(nextPw, newSalt);
    unlockedKey.fill(0);
    unlockedKey = newKey;
    unlockedSalt = newSalt;
    persistCurrent();
    return { ok: true, status: getStatus() };
  }

  function reset({ password, force = false } = {}) {
    const envelope = readEnvelope();
    if (!envelope) {
      lock();
      return { ok: true, status: getStatus() };
    }
    if (!force) {
      const salt = Buffer.from(envelope.salt, 'base64');
      let key;
      try {
        key = deriveKey(String(password || ''), salt);
        decryptEnvelope(envelope, key);
      } catch {
        return { ok: false, error: 'Incorrect password.', status: getStatus() };
      } finally {
        if (key) key.fill(0);
      }
    }
    try {
      if (fs.existsSync(vaultPath)) {
        fs.unlinkSync(vaultPath);
      }
      if (fs.existsSync(inboxPath)) {
        fs.unlinkSync(inboxPath);
      }
    } catch (err) {
      return { ok: false, error: err && err.message ? err.message : String(err), status: getStatus() };
    }
    lock();
    return { ok: true, status: getStatus() };
  }

  function exportBackupPayload(format = 'kzv') {
    if (!unlockedKey || !unlockedData || !unlockedSalt) {
      return { ok: false, error: 'Vault is locked.', status: getStatus() };
    }
    const fmt = String(format || 'kzv').toLowerCase();
    const exportedAt = new Date().toISOString();

    if (fmt === 'kzv') {
      const iv = crypto.randomBytes(IV_LEN);
      const cipher = crypto.createCipheriv('aes-256-gcm', unlockedKey, iv);
      const payload = {
        items: unlockedData.items.map((item) => ({ ...item })),
        settings: { ...unlockedData.settings },
      };
      const plaintext = Buffer.from(JSON.stringify(payload), 'utf8');
      const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
      const tag = cipher.getAuthTag();
      const envelope = {
        format: BACKUP_FORMAT_KZV,
        v: 1,
        kdf: 'scrypt',
        exported_at: exportedAt,
        salt: unlockedSalt.toString('base64'),
        iv: iv.toString('base64'),
        tag: tag.toString('base64'),
        ciphertext: ciphertext.toString('base64'),
      };
      return {
        ok: true,
        format: 'kzv',
        content: JSON.stringify(envelope),
        count: unlockedData.items.length,
      };
    }

    if (fmt === 'json') {
      const obj = {
        format: BACKUP_FORMAT_JSON,
        v: 1,
        exported_at: exportedAt,
        items: cloneData().items,
      };
      return {
        ok: true,
        format: 'json',
        content: JSON.stringify(obj, null, 2),
        count: unlockedData.items.length,
      };
    }

    if (fmt === 'csv') {
      const lines = [CSV_HEADERS.join(',')];
      for (const item of unlockedData.items) {
        lines.push(
          [
            item.mal_id,
            item.title,
            item.status,
            item.score,
            item.episodes_watched,
            item.total_episodes ?? '',
            item.year ?? '',
            item.studio ?? '',
            item.genres ?? '',
            item.notes ?? '',
          ]
            .map(escapeCsvCell)
            .join(',')
        );
      }
      return {
        ok: true,
        format: 'csv',
        content: lines.join('\n') + '\n',
        count: unlockedData.items.length,
      };
    }

    return { ok: false, error: `Unsupported export format: ${fmt}`, status: getStatus() };
  }

  function exportToFile({ filePath, format = 'kzv' } = {}) {
    if (!unlockedKey || !unlockedData || !unlockedSalt) {
      return { ok: false, error: 'Vault is locked.', status: getStatus() };
    }
    if (!filePath || typeof filePath !== 'string') {
      return { ok: false, error: 'Invalid destination path.', status: getStatus() };
    }
    const built = exportBackupPayload(format);
    if (!built.ok) return built;
    try {
      writeTextAtomic(filePath, built.content);
      return {
        ok: true,
        filePath,
        format: built.format,
        count: built.count,
      };
    } catch (err) {
      return { ok: false, error: err && err.message ? err.message : String(err), status: getStatus() };
    }
  }

  function inspectBackupFile({ filePath } = {}) {
    if (!unlockedKey || !unlockedData || !unlockedSalt) {
      return { ok: false, error: 'Vault is locked.', status: getStatus() };
    }
    if (!filePath || typeof filePath !== 'string') {
      return { ok: false, error: 'Invalid file path.', status: getStatus() };
    }
    let raw;
    try {
      raw = fs.readFileSync(filePath, 'utf8');
    } catch (err) {
      return { ok: false, error: err && err.message ? err.message : String(err), status: getStatus() };
    }
    const format = detectBackupFormat(filePath, raw);
    if (format === 'kzv') {
      try {
        const parsed = JSON.parse(raw.replace(/^\uFEFF/, ''));
        if (!parsed || !parsed.salt || !parsed.iv || !parsed.tag || !parsed.ciphertext) {
          return { ok: false, error: 'Invalid encrypted backup file.', status: getStatus() };
        }
        const currentSaltB64 = unlockedSalt.toString('base64');
        return {
          ok: true,
          format: 'kzv',
          needsPassword: parsed.salt !== currentSaltB64,
          exportedAt: parsed.exported_at || null,
        };
      } catch {
        return { ok: false, error: 'Invalid encrypted backup file.', status: getStatus() };
      }
    }
    return { ok: true, format, needsPassword: false, exportedAt: null };
  }

  function importFromFile({ filePath, mode = 'merge', password = '' } = {}) {
    if (!unlockedKey || !unlockedData || !unlockedSalt) {
      return { ok: false, error: 'Vault is locked.', status: getStatus() };
    }
    if (!filePath || typeof filePath !== 'string') {
      return { ok: false, error: 'Invalid file path.', status: getStatus() };
    }
    const importMode = mode === 'replace' ? 'replace' : 'merge';

    let raw;
    try {
      raw = fs.readFileSync(filePath, 'utf8');
    } catch (err) {
      return { ok: false, error: err && err.message ? err.message : String(err), status: getStatus() };
    }

    const format = detectBackupFormat(filePath, raw);
    let rawItems = [];

    if (format === 'kzv') {
      let parsed;
      try {
        parsed = JSON.parse(raw.replace(/^\uFEFF/, ''));
      } catch {
        return { ok: false, error: 'Invalid encrypted backup file.', status: getStatus() };
      }
      if (!parsed || !parsed.salt || !parsed.iv || !parsed.tag || !parsed.ciphertext) {
        return { ok: false, error: 'Invalid encrypted backup file.', status: getStatus() };
      }
      const sameSalt = parsed.salt === unlockedSalt.toString('base64');
      const pw = String(password || '');
      let derivedKey = null;
      let keyToUse = null;
      if (sameSalt && !pw) {
        keyToUse = unlockedKey;
      } else if (pw) {
        derivedKey = deriveKey(pw, Buffer.from(parsed.salt, 'base64'));
        keyToUse = derivedKey;
      } else {
        return {
          ok: false,
          needsPassword: true,
          error: 'Enter the password used when this backup was created.',
          status: getStatus(),
        };
      }
      try {
        const iv = Buffer.from(parsed.iv, 'base64');
        const tag = Buffer.from(parsed.tag, 'base64');
        const ciphertext = Buffer.from(parsed.ciphertext, 'base64');
        const decipher = crypto.createDecipheriv('aes-256-gcm', keyToUse, iv);
        decipher.setAuthTag(tag);
        const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
        const decrypted = JSON.parse(plaintext.toString('utf8'));
        rawItems = jsonToItems(decrypted);
      } catch {
        return {
          ok: false,
          needsPassword: true,
          error: 'Incorrect backup password.',
          status: getStatus(),
        };
      } finally {
        if (derivedKey) derivedKey.fill(0);
      }
    } else if (format === 'json') {
      try {
        const parsed = JSON.parse(raw.replace(/^\uFEFF/, ''));
        rawItems = jsonToItems(parsed);
      } catch {
        return { ok: false, error: 'Invalid JSON file.', status: getStatus() };
      }
    } else if (format === 'csv') {
      rawItems = csvToItems(raw);
    } else if (format === 'xml') {
      rawItems = parseMalXml(raw);
    } else {
      return { ok: false, error: `Unsupported import format: ${format}`, status: getStatus() };
    }

    const validItems = [];
    for (const item of rawItems) {
      if (!item || typeof item !== 'object') continue;
      const malId = Number(item.mal_id);
      if (!Number.isFinite(malId) || malId <= 0) continue;
      validItems.push({
        ...item,
        mal_id: malId,
        status: normalizeImportStatus(item.status),
      });
    }

    if (validItems.length === 0) {
      return { ok: false, error: 'No valid anime entries found in file.', status: getStatus() };
    }

    let added = 0;
    let updated = 0;

    if (importMode === 'replace') {
      const nextItems = [];
      const seen = new Set();
      for (const item of validItems) {
        if (seen.has(item.mal_id)) {
          const existingIdx = nextItems.findIndex((x) => x.mal_id === item.mal_id);
          if (existingIdx !== -1) {
            nextItems[existingIdx] = buildNormalizedItem(item, nextItems[existingIdx]);
          }
          continue;
        }
        seen.add(item.mal_id);
        nextItems.push(buildNormalizedItem(item));
      }
      unlockedData.items = nextItems;
      added = nextItems.length;
    } else {
      for (const item of validItems) {
        const exists = unlockedData.items.some((i) => Number(i.mal_id) === item.mal_id);
        if (exists) {
          updated++;
        } else {
          added++;
        }
        mergeItemIntoList(unlockedData.items, item, { preserveExistingProgress: true });
      }
    }

    persistCurrent();
    return {
      ok: true,
      format,
      mode: importMode,
      added,
      updated,
      total: unlockedData.items.length,
      status: getStatus(),
      data: cloneData(),
    };
  }

  return {
    vaultPath,
    inboxPath,
    getStatus,
    setup,
    unlock,
    lock,
    getData,
    upsertItem,
    stashItem,
    removeItem,
    updateSettings,
    changePassword,
    reset,
    exportToFile,
    inspectBackupFile,
    importFromFile,
  };
}

module.exports = {
  createVaultManager,
};
