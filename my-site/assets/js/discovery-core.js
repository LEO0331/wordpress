/* Shared, dependency-free search and filter logic. */
(/** @template T @param {typeof globalThis} root @param {() => T} factory */ function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiscoveryCore = api;
})(globalThis, function () {
  'use strict';

  /** @typedef {{title: string, date: string, categories?: string[], tags?: string[], body?: string, url?: string}} ArticleFields */
  /** @typedef {{title: string, topics: string, body: string}} NormalizedFields */
  /** @typedef {'newest' | 'oldest' | 'title'} SortOrder */
  /** @typedef {{query: string, category: string, year: string, sort: SortOrder}} BookFilters */

  /** @param {unknown} value */
  function normalize(value) {
    return String(value == null ? '' : value).normalize('NFKC').toLowerCase().trim();
  }

  /** @param {unknown} query */
  function tokens(query) {
    return Array.from(new Set(normalize(query).split(/\s+/).filter(Boolean)));
  }

  /** @param {ArticleFields} entry @returns {NormalizedFields} */
  function fields(entry) {
    return {
      title: normalize(entry.title),
      topics: normalize((/** @type {string[]} */ ([])).concat(entry.categories || [], entry.tags || []).join(' ')),
      body: normalize(entry.body)
    };
  }

  /** @param {ArticleFields} a @param {ArticleFields} b */
  function dateCompare(a, b) {
    return String(b.date).localeCompare(String(a.date));
  }

  /** @template {ArticleFields} T @param {T[]} entries */
  function prepare(entries) {
    return entries.map(function (entry) { return { entry: entry, fields: fields(entry) }; });
  }

  /** @template {ArticleFields} T @param {{entry: T, fields: NormalizedFields}[]} prepared @param {unknown} query @returns {T[]} */
  function search(prepared, query) {
    var words = tokens(query);
    if (!words.length) return [];
    var phrase = words.join(' ');
    return prepared.map(function (item) {
      var f = item.fields;
      var score = 0;
      for (var word of words) {
        // Count each query token once, using its strongest matching field.
        // Repeated metadata or body mentions must not inflate relevance.
        var weight = f.title.includes(word) ? 12 :
          f.topics.includes(word) ? 5 : f.body.includes(word) ? 1 : 0;
        if (!weight) return null;
        score += weight;
      }
      if (f.title.includes(phrase)) score += 8;
      if (f.title === phrase) score += 10;
      return { entry: item.entry, score: score };
    }).filter(item => item !== null).sort(function (a, b) {
      return b.score - a.score || dateCompare(a.entry, b.entry) ||
        String(a.entry.url).localeCompare(String(b.entry.url));
    }).map(function (item) { return item.entry; });
  }

  /** @param {unknown} body @param {unknown} query @param {number} [length] */
  function snippet(body, query, length) {
    var chars = Array.from(String(body || ''));
    var limit = length || 150;
    var words = tokens(query);
    // Locate a matching window in original characters (normalization may
    // change lengths, so avoid using normalized string offsets directly).
    var start = 0;
    var found = -1;
    for (var i = 0; i < chars.length; i += 1) {
      var window = normalize(chars.slice(i, i + Math.max(1, ...words.map(w => Array.from(w).length)) + 4).join(''));
      if (words.some(word => window.startsWith(word))) { found = i; break; }
    }
    if (found > 35) start = found - 35;
    return (start ? '…' : '') + chars.slice(start, start + limit).join('') +
      (start + limit < chars.length ? '…' : '');
  }

  /** @template {ArticleFields} T @param {T[]} books @param {BookFilters} options @returns {T[]} */
  function filterBooks(books, options) {
    var words = tokens(options.query);
    var matches = books.filter(function (book) {
      if (options.category && !(book.categories || []).includes(options.category)) return false;
      if (options.year && String(book.date).slice(0, 4) !== options.year) return false;
      var f = fields(book);
      var haystack = f.title + ' ' + f.topics + ' ' + book.date;
      return words.every(word => haystack.includes(word));
    });
    var collator = new Intl.Collator('zh-Hant', { numeric: true, sensitivity: 'base' });
    return matches.sort(function (a, b) {
      if (options.sort === 'oldest') return -dateCompare(a, b) || collator.compare(a.title, b.title);
      if (options.sort === 'title') return collator.compare(a.title, b.title) || dateCompare(a, b);
      return dateCompare(a, b) || collator.compare(a.title, b.title);
    });
  }

  /** @param {string} search @param {string[]} categories @param {string[]} years @returns {BookFilters} */
  function readBookFilters(search, categories, years) {
    var params = new URLSearchParams(search);
    var category = params.get('category') || '';
    var year = params.get('year') || '';
    var sort = params.get('sort') || 'newest';
    return {
      query: (params.get('q') || '').slice(0, 200),
      category: categories.includes(category) ? category : '',
      year: years.includes(year) ? year : '',
      sort: sort === 'oldest' || sort === 'title' ? sort : 'newest'
    };
  }

  /** @param {string} search @param {BookFilters} state */
  function writeBookFilters(search, state) {
    var params = new URLSearchParams(search);
    [['q', state.query], ['category', state.category], ['year', state.year],
      ['sort', state.sort === 'newest' ? '' : state.sort]].forEach(function (pair) {
      if (pair[1]) params.set(pair[0], pair[1]);
      else params.delete(pair[0]);
    });
    return params.toString();
  }

  return { readBookFilters: readBookFilters, writeBookFilters: writeBookFilters,
    normalize: normalize, tokens: tokens, prepare: prepare, search: search,
    snippet: snippet, filterBooks: filterBooks };
});
