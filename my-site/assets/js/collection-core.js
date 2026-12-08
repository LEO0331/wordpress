/* Local reading collection and random discovery; no external dependencies. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.CollectionCore = api;
})(typeof globalThis === 'undefined' ? this : globalThis, function () {
  'use strict';
  var LIMIT = 500;
  var ORIGIN = 'https://archive.invalid';

  function canonicalPath(value) {
    if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') ||
        /[\\?#\u0000-\u001f\u007f]/.test(value) || /%(?:2f|5c|00)/i.test(value)) return null;
    try {
      var decoded = decodeURIComponent(value);
      if (decoded.split('/').some(part => part === '.' || part === '..')) return null;
      var target = new URL(value, ORIGIN);
      if (target.origin !== ORIGIN || target.pathname === '/') return null;
      return target.pathname.replace(/%[0-9a-f]{2}/gi, x => x.toUpperCase());
    } catch (_) { return null; }
  }

  function clean(entry) {
    if (!entry || typeof entry !== 'object') return null;
    var url = canonicalPath(entry.url);
    if (!url || typeof entry.title !== 'string' || !entry.title.trim()) return null;
    return { url: url, title: entry.title.slice(0, 1000),
      date: /^\d{4}-\d{2}-\d{2}$/.test(entry.date || '') ? entry.date : '',
      savedAt: Number.isFinite(entry.savedAt) ? entry.savedAt : 0 };
  }

  function parse(raw) {
    if (raw === null) return [];
    var values = JSON.parse(raw);
    if (!Array.isArray(values)) throw new Error('Invalid collection');
    var unique = new Map();
    values.forEach(function (value) {
      var item = clean(value);
      if (item && !unique.has(item.url) && unique.size < LIMIT) unique.set(item.url, item);
    });
    return Array.from(unique.values());
  }

  function key(base) {
    return 'leo-reading-collection:v1:' + (base || '/');
  }

  function load(storage, base) {
    return parse(storage.getItem(key(base)));
  }

  function toggle(storage, base, entry, now) {
    var item = clean(Object.assign({}, entry, { savedAt: now }));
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

  var BACKUP_FORMAT = 'leo-reading-collection';
  var MAX_BACKUP_BYTES = 4 * 1024 * 1024;

  function exportBackup(storage, base) {
    return JSON.stringify({ format: BACKUP_FORMAT, version: 1,
      items: load(storage, base) }, null, 2);
  }

  function importBackup(storage, base, raw) {
    // Validate the entire backup before writing anything. Existing bookmarks
    // and their metadata take precedence; imported entries only add new URLs.
    if (typeof raw !== 'string' || new TextEncoder().encode(raw).length > MAX_BACKUP_BYTES) {
      throw new Error('Invalid backup');
    }
    var backup;
    try { backup = JSON.parse(raw); } catch (_) { throw new Error('Invalid backup'); }
    if (!backup || backup.format !== BACKUP_FORMAT || backup.version !== 1 ||
        !Array.isArray(backup.items) || backup.items.length > LIMIT) throw new Error('Invalid backup');
    var incoming = backup.items.map(function (entry) {
      var item = clean(entry);
      if (!item || entry.title.length > 1000 || entry.url.length > 2000 ||
          /%(?:25|0[0-9a-f]|1[0-9a-f]|7f)/i.test(entry.url) ||
          typeof entry.date !== 'string' || (entry.date !== '' && !/^\d{4}-\d{2}-\d{2}$/.test(entry.date)) ||
          !Number.isFinite(entry.savedAt) || entry.savedAt < 0) {
        throw new Error('Invalid backup');
      }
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

  function choose(entries, scope, previous, count, random) {
    var unique = new Map();
    entries.forEach(function (entry) {
      var path = canonicalPath(entry.url);
      if (path && typeof entry.title === 'string' && entry.title.trim() &&
          /^\d{4}-\d{2}-\d{2}$/.test(entry.date || '') &&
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
