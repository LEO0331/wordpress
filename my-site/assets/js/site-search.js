(function () {
  'use strict';
  var panel = document.getElementById('site-search');
  var core = window.DiscoveryCore;
  if (!panel || !core || !window.fetch) return;
  var form = document.getElementById('site-search-form');
  var input = document.getElementById('site-search-input');
  var status = document.getElementById('site-search-status');
  var results = document.getElementById('site-search-results');
  var more = document.getElementById('site-search-more');
  var archive = panel.dataset.baseUrl.replace(/\/$/, '') + '/archive/';
  var base = panel.dataset.baseUrl.replace(/\/$/, '');
  var preparedPromise;
  var matches = [];
  var rendered = 0;
  var activeQuery = '';
  var request = 0;
  var batch = 20;

  function index() {
    if (!preparedPromise) {
      preparedPromise = fetch(panel.dataset.indexUrl, { credentials: 'same-origin' })
        .then(function (response) {
          if (!response.ok) throw new Error('Index unavailable');
          return response.json();
        }).then(function (entries) {
          if (!Array.isArray(entries)) throw new Error('Invalid index');
          return core.prepare(entries);
        }).catch(function (error) {
          preparedPromise = null;
          throw error;
        });
    }
    return preparedPromise;
  }

  function link(url) {
    // Index contains root-relative post paths. Reject unexpected origins.
    if (typeof url !== 'string' || !url.startsWith('/') || url.startsWith('//') || url.includes('\\')) return null;
    var target = new URL(base + url, window.location.origin);
    if (target.origin !== window.location.origin || (base && !target.pathname.startsWith(base + '/'))) return null;
    return target.pathname;
  }

  function addText(parent, tag, value, className) {
    var el = document.createElement(tag);
    if (className) el.className = className;
    el.textContent = value;
    parent.appendChild(el);
    return el;
  }

  function renderMore(moveFocus) {
    var firstLink;
    var fragment = document.createDocumentFragment();
    var end = Math.min(rendered + batch, matches.length);
    for (; rendered < end; rendered += 1) {
      var entry = matches[rendered];
      var href = link(entry.url);
      if (!href) continue;
      var li = document.createElement('li');
      addText(li, 'p', [entry.date].concat(entry.categories || []).join(' · '), 'meta');
      var heading = document.createElement('h2');
      var a = addText(heading, 'a', entry.title);
      a.href = href;
      if (!firstLink) firstLink = a;
      li.appendChild(heading);
      addText(li, 'p', core.snippet(entry.body, activeQuery, 160));
      fragment.appendChild(li);
    }
    results.appendChild(fragment);
    if (moveFocus && firstLink) firstLink.focus();
    more.hidden = rendered >= matches.length;
    if (matches.length) status.textContent = '找到 ' + matches.length + ' 篇文章，已顯示 ' + rendered + ' 篇。';
  }

  async function run(query) {
    var id = ++request;
    activeQuery = query.trim().slice(0, 200);
    results.replaceChildren();
    more.hidden = true;
    matches = [];
    rendered = 0;
    if (!activeQuery) {
      status.textContent = '輸入關鍵字以開始搜尋。';
      return;
    }
    status.textContent = '正在載入搜尋索引…';
    try {
      var prepared = await index();
      if (id !== request) return;
      matches = core.search(prepared, activeQuery);
      if (!matches.length) status.textContent = '找不到符合條件的文章，請試試其他關鍵字。';
      else renderMore();
    } catch (_) {
      if (id !== request) return;
      status.textContent = '搜尋暫時無法使用，請重試或瀏覽';
      var fallback = addText(status, 'a', '文章彙整');
      fallback.href = archive;
      status.append('。');
    }
  }

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    var url = new URL(window.location.href);
    var query = input.value.trim().slice(0, 200);
    if (query) url.searchParams.set('q', query);
    else url.searchParams.delete('q');
    try { window.history.replaceState(null, '', url); } catch (_) {}
    run(query);
  });
  more.addEventListener('click', function () { renderMore(true); });
  form.hidden = false;
  input.value = (new URLSearchParams(window.location.search).get('q') || '').slice(0, 200);
  run(input.value);
})();
