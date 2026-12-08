(function () {
  'use strict';
  var form = document.getElementById('book-library-filters');
  var core = window.DiscoveryCore;
  if (!form || !core) return;
  var list = document.getElementById('book-archive-list');
  var query = document.getElementById('book-query');
  var category = document.getElementById('book-category');
  var year = document.getElementById('book-year');
  var sort = document.getElementById('book-sort');
  var status = document.getElementById('book-library-status');
  var empty = document.getElementById('book-library-empty');
  var books = Array.from(list.children).map(function (node) {
    return { node: node, title: node.dataset.title, date: node.dataset.date,
      categories: JSON.parse(node.dataset.categories), tags: JSON.parse(node.dataset.tags) };
  });
  var collator = new Intl.Collator('zh-Hant', { numeric: true });
  function options(select, values) {
    values.forEach(function (value) {
      var option = document.createElement('option');
      option.value = value;
      option.textContent = value;
      select.appendChild(option);
    });
  }
  var categories = Array.from(new Set(books.flatMap(book => book.categories))).sort(collator.compare);
  var years = Array.from(new Set(books.map(book => book.date.slice(0, 4)))).sort().reverse();
  options(category, categories);
  options(year, years);

  function restore() {
    var state = core.readBookFilters(window.location.search, categories, years);
    query.value = state.query;
    category.value = state.category;
    year.value = state.year;
    sort.value = state.sort;
  }

  function persist() {
    var url = new URL(window.location.href);
    url.search = core.writeBookFilters(url.search, {query:query.value, category:category.value, year:year.value, sort:sort.value});
    if (url.href !== window.location.href) {
      try { window.history.replaceState(window.history.state, '', url); } catch (_) {}
    }
  }

  function update() {
    var shown = core.filterBooks(books, { query: query.value, category: category.value,
      year: year.value, sort: sort.value });
    var visible = new Set(shown);
    books.forEach(function (book) { book.node.hidden = !visible.has(book); });
    // Move only when order differs; preserve focus on controls and native links.
    shown.forEach(function (book, i) {
      if (list.children[i] !== book.node) list.insertBefore(book.node, list.children[i] || null);
    });
    status.textContent = '顯示 ' + shown.length + ' / ' + books.length + ' 篇書評';
    empty.hidden = shown.length !== 0;
    persist();
  }

  form.addEventListener('submit', function (event) { event.preventDefault(); update(); });
  form.addEventListener('input', function (event) { if (event.target === query && !event.isComposing) update(); });
  query.addEventListener('compositionend', update);
  form.addEventListener('change', update);
  form.addEventListener('reset', function () { setTimeout(update, 0); });
  window.addEventListener('popstate', function () { restore(); update(); });
  restore();
  form.hidden = false;
  update();
})();
