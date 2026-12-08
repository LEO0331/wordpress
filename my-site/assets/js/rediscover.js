(function () {
  'use strict';
  var panel = document.querySelector('[data-rediscover]');
  var core = window.CollectionCore;
  if (!panel || !core || !window.fetch) return;
  var list = document.getElementById('rediscover-list');
  var scope = document.getElementById('rediscover-scope');
  var controls = panel.querySelector('[data-rediscover-controls]');
  var button = panel.querySelector('[data-rediscover-next]');
  var status = panel.querySelector('[data-rediscover-status]');
  var base = panel.dataset.baseUrl.replace(/\/$/, '');
  var catalog;
  var previous = Array.from(list.querySelectorAll('a')).map(function (a) {
    return new URL(a.href).pathname.slice(base.length);
  });

  button.addEventListener('click', async function () {
    button.disabled = true;
    status.textContent = '正在挑選文章…';
    try {
      if (!catalog) {
        var response = await fetch(panel.dataset.catalogUrl, { credentials: 'same-origin' });
        if (!response.ok) throw new Error('Catalog unavailable');
        var data = await response.json();
        if (!Array.isArray(data)) throw new Error('Invalid catalog');
        catalog = data;
      }
      var picks = core.choose(catalog, scope.value, previous, 3, Math.random);
      if (!picks.length) { status.textContent = '沒有符合條件的文章。'; return; }
      var fragment = document.createDocumentFragment();
      picks.forEach(function (entry) {
        var li = document.createElement('li');
        var a = document.createElement('a');
        a.href = base + entry.url;
        a.textContent = entry.title;
        var date = document.createElement('span');
        date.textContent = entry.date;
        li.append(a, date);
        fragment.appendChild(li);
      });
      list.replaceChildren(fragment);
      previous = picks.map(entry => entry.url);
      status.textContent = '已更新 ' + picks.length + ' 篇文章。';
    } catch (_) {
      status.textContent = '暫時無法載入文章，請稍後重試或瀏覽文章彙整。';
    } finally { button.disabled = false; }
  });
  controls.hidden = false;
})();
