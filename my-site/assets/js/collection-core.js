/* Local reading collection and random discovery; no external dependencies. */
(/** @template T @param {typeof globalThis} root @param {() => T} factory */ function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.CollectionCore = api;
})(globalThis, function () {
  'use strict';
  /** @typedef {{url: string, title: string, date: string, savedAt: number}} Bookmark */
  /** @typedef {{url?: unknown, title?: unknown, date?: unknown, savedAt?: unknown}} BookmarkInput */
  /** @typedef {{url: string, title: string, date: string, book: boolean}} CatalogEntry */
  /** @typedef {Pick<Storage, 'getItem' | 'setItem'>} BookmarkStorage */
  /** @typedef {{format: 'leo-reading-collection', version: 1, items: Bookmark[]}} CollectionBackup */
  const LIMIT = 500;
  const MAX_PATH_LENGTH = 2000;
  const MAX_TITLE_LENGTH = 1000;
  const ORIGIN = 'https://archive.invalid';

  /**
   * Inspect one decoded segment and any nested ASCII escapes. A literal
   * percent in a legacy filename is valid; encoded separators, controls
   * and dot segments are not, including at further decoding layers.
   * @param {string} segment
   */
  function safeSegment(segment) {
    var decoded = decodeURIComponent(segment);
    for (var depth = 0; depth < 8; depth += 1) {
      if (decoded === '.' || decoded === '..' || /[\/\\\u0000-\u001f\u007f]/.test(decoded)) return false;
      var next = decoded.replace(/%([0-7][0-9a-f])/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
      if (next === decoded) return true;
      decoded = next;
    }
    // Fail closed on excessive nested escapes.
    return false;
  }

  /** @param {unknown} value @returns {string | null} */
  function canonicalPath(value) {
    if (typeof value !== 'string' || value.length > MAX_PATH_LENGTH ||
        !value.startsWith('/') || value.startsWith('//') ||
        /[\\?#\u0000-\u001f\u007f]/.test(value)) return null;
    try {
      if (!value.split('/').every(safeSegment)) return null;
      var target = new URL(value, ORIGIN);
      if (target.origin !== ORIGIN || target.pathname === '/' || target.pathname.length > MAX_PATH_LENGTH) return null;
      return target.pathname.replace(/%[0-9a-f]{2}/gi, x => x.toUpperCase());
    } catch (_) { return null; }
  }

  /** @param {unknown} value @returns {value is string} */
  function validDate(value) {
    if (typeof value !== 'string') return false;
    if (value === '') return true;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    var date = new Date(value + 'T00:00:00Z');
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }

  /**
   * One record contract for storage, toggles and backup imports.
   * Legacy storage may normalize missing/invalid metadata; explicit imports
   * reject invalid metadata before any write. Safe URL encodings may normalize.
   * @param {unknown} value
   * @param {boolean} [strict]
   * @returns {Bookmark | null}
   */
  function clean(value, strict = false) {
    if (!value || typeof value !== 'object') return null;
    var entry = /** @type {BookmarkInput} */ (value);
    var url = canonicalPath(entry.url);
    if (!url || typeof entry.title !== 'string' || !entry.title.trim()) return null;
    var title = entry.title.slice(0, MAX_TITLE_LENGTH);
    if (!title.trim()) title = entry.title.trim().slice(0, MAX_TITLE_LENGTH);
    var date = validDate(entry.date) ? entry.date : '';
    var savedAt = typeof entry.savedAt === 'number' && Number.isFinite(entry.savedAt) && entry.savedAt >= 0
      ? entry.savedAt : 0;
    if (strict && (title !== entry.title || date !== entry.date || savedAt !== entry.savedAt)) return null;
    return { url: url, title: title, date: date, savedAt: savedAt };
  }

  /** @param {string | null} raw @returns {Bookmark[]} */
  function parse(raw) {
    if (raw === null) return [];
    /** @type {unknown} */
    var values = JSON.parse(raw);
    if (!Array.isArray(values)) throw new Error('Invalid collection');
    /** @type {Map<string, Bookmark>} */
    var unique = new Map();
    values.forEach(function (value) {
      var item = clean(value);
      if (item && !unique.has(item.url) && unique.size < LIMIT) unique.set(item.url, item);
    });
    return Array.from(unique.values());
  }

  /** @param {string} base */
  function key(base) {
    return 'leo-reading-collection:v1:' + (base || '/');
  }

  /** @param {BookmarkStorage} storage @param {string} base */
  function load(storage, base) {
    return parse(storage.getItem(key(base)));
  }

  /** @param {BookmarkStorage} storage @param {string} base @param {BookmarkInput} entry @param {number} now */
  function toggle(storage, base, entry, now) {
    const item = clean(Object.assign({}, entry, { savedAt: now }));
    if (!item) throw new Error('Invalid article');
    // Read current storage on each operation to keep tabs in sync.
    var items = load(storage, base);
    var exists = items.some(value => value.url === item.url);
    if (exists) items = items.filter(value => value.url !== item.url);
    else {
      if (items.length >= LIMIT) throw new Error('Collection full');
      items.unshift(item);
    }
    storage.setItem(key(base), JSON.stringify(items));
    return { items: items, saved: !exists };
  }

  const BACKUP_FORMAT = 'leo-reading-collection';
  var MAX_BACKUP_BYTES = 4 * 1024 * 1024;

  /** @param {BookmarkStorage} storage @param {string} base */
  function exportBackup(storage, base) {
    /** @type {CollectionBackup} */
    var backup = { format: BACKUP_FORMAT, version: 1, items: load(storage, base) };
    return JSON.stringify(backup, null, 2);
  }

  /** @param {BookmarkStorage} storage @param {string} base @param {unknown} raw */
  function importBackup(storage, base, raw) {
    // Validate the entire backup before writing anything. Existing bookmarks
    // and their metadata take precedence; imported entries only add new URLs.
    if (typeof raw !== 'string' || new TextEncoder().encode(raw).length > MAX_BACKUP_BYTES) {
      throw new Error('Invalid backup');
    }
    /** @type {unknown} */
    var decoded;
    try { decoded = JSON.parse(raw); } catch (_) { throw new Error('Invalid backup'); }
    if (!decoded || typeof decoded !== 'object') throw new Error('Invalid backup');
    var backup = /** @type {{format?: unknown, version?: unknown, items?: unknown}} */ (decoded);
    if (backup.format !== BACKUP_FORMAT || backup.version !== 1 ||
        !Array.isArray(backup.items) || backup.items.length > LIMIT) throw new Error('Invalid backup');
    var incoming = backup.items.map(function (value) {
      var item = clean(value, true);
      if (!item) throw new Error('Invalid backup');
      return item;
    });
    var items = load(storage, base);
    var seen = new Set(items.map(item => item.url));
    var added = 0;
    incoming.forEach(function (item) {
      if (!seen.has(item.url)) {
        seen.add(item.url);
        items.push(item);
        added += 1;
      }
    });
    if (items.length > LIMIT) throw new Error('Collection full');
    if (added) storage.setItem(key(base), JSON.stringify(items));
    return { items: items, added: added, skipped: incoming.length - added };
  }

  /** @param {CatalogEntry[]} entries @param {'all' | 'books'} scope @param {string[]} previous @param {number} count @param {() => number} random */
  function choose(entries, scope, previous, count, random) {
    /** @type {Map<string, CatalogEntry>} */
    var unique = new Map();
    entries.forEach(function (entry) {
      var path = canonicalPath(entry.url);
      if (path && typeof entry.title === 'string' && entry.title.trim() &&
          validDate(entry.date) && entry.date !== '' &&
          (scope !== 'books' || entry.book === true)) unique.set(path, Object.assign({}, entry, {url:path}));
    });
    var all = Array.from(unique.values()).sort((a,b) => b.date.localeCompare(a.date));
    // Prefer older half of the archive, but retain small archives.
    var pool = all.length >= count * 2 ? all.slice(Math.floor(all.length / 2)) : all;
    var excluded = new Set(previous.map(canonicalPath));
    var fresh = pool.filter(entry => !excluded.has(entry.url));
    if (fresh.length < count) fresh = pool;
    for (var i = fresh.length - 1; i > 0; i -= 1) {
      var j = Math.floor(random() * (i + 1));
      var swap = fresh[i]; fresh[i] = fresh[j]; fresh[j] = swap;
    }
    return fresh.slice(0, count);
  }

  return { canonicalPath: canonicalPath, parse: parse, key: key, load: load,
    toggle: toggle, choose: choose, exportBackup: exportBackup, importBackup: importBackup,
    MAX_BACKUP_BYTES: MAX_BACKUP_BYTES, LIMIT: LIMIT };
});
