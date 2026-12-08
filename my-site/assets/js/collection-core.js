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
    toggle: toggle, choose: choose, LIMIT: LIMIT };
});
