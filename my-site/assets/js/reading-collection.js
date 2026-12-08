(function () {
  'use strict';
  var core = window.CollectionCore;
  var panel = document.querySelector('[data-collection-base]');
  if (!core || !panel) return;
  var base = panel.dataset.collectionBase.replace(/\/$/, '');
  var buttons = Array.from(panel.querySelectorAll('[data-bookmark-url]'));
  var status = panel.querySelector('[data-collection-status]');
  var list = document.getElementById('collection-list');
  var count = document.getElementById('collection-count');
  var backupControls = panel.querySelector('[data-backup-controls]');
  var exportButton = panel.querySelector('[data-export-collection]');
  var importInput = panel.querySelector('[data-import-collection]');
  var importButton = panel.querySelector('[data-import-submit]');

  function message(text) { if (status) status.textContent = text; }

  function render(items, focusIndex) {
    var saved = new Set(items.map(item => item.url));
    buttons.forEach(function (button) {
      var url = core.canonicalPath(button.dataset.bookmarkUrl);
      if (!url) return;
      var active = saved.has(url);
      button.hidden = false;
      button.setAttribute('aria-pressed', String(active));
      // Keep the accessible name constant; aria-pressed conveys state.
      button.setAttribute('aria-label', '收藏：' + button.dataset.bookmarkTitle);
      button.textContent = '收藏';
    });
    if (!list) return;
    var fragment = document.createDocumentFragment();
    items.forEach(function (item) {
      var li = document.createElement('li');
      var heading = document.createElement('h2');
      var a = document.createElement('a');
      a.href = base + item.url;
      a.textContent = item.title;
      heading.appendChild(a);
      li.appendChild(heading);
      if (item.date) {
        var date = document.createElement('p');
        date.className = 'meta';
        date.textContent = item.date;
        li.appendChild(date);
      }
      var remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'bookmark-button';
      remove.textContent = '取消收藏';
      remove.setAttribute('aria-label', '取消收藏：' + item.title);
      remove.dataset.removeBookmark = item.url;
      li.appendChild(remove);
      fragment.appendChild(li);
    });
    list.replaceChildren(fragment);
    count.textContent = items.length ? '共 ' + items.length + ' 篇收藏' : '目前沒有收藏。';
    if (typeof focusIndex === 'number') {
      var next = list.children[Math.min(focusIndex, list.children.length - 1)];
      if (next) next.querySelector('button').focus();
      else { count.tabIndex = -1; count.focus(); }
    }
  }

  function refresh() {
    try {
      render(core.load(window.localStorage, base));
      message('');
      if (backupControls) backupControls.hidden = false;
    } catch (_) {
      message('目前無法讀取收藏，請確認瀏覽器允許網站儲存資料。');
    }
  }

  panel.addEventListener('click', function (event) {
    var button = event.target.closest('button[data-bookmark-url], button[data-remove-bookmark]');
    if (!button || !panel.contains(button)) return;
    try {
      var item;
      var focusIndex;
      if (button.dataset.removeBookmark) {
        var items = core.load(window.localStorage, base);
        item = items.find(value => value.url === button.dataset.removeBookmark);
        if (!item) { refresh(); return; }
        focusIndex = Array.from(list.children).indexOf(button.closest('li'));
      } else {
        item = { url: button.dataset.bookmarkUrl, title: button.dataset.bookmarkTitle, date: button.dataset.bookmarkDate };
      }
      var result = core.toggle(window.localStorage, base, item, Date.now());
      render(result.items, focusIndex);
      message(result.saved ? '已加入收藏。' : '已取消收藏。');
    } catch (error) {
      message(error.message === 'Collection full' ? '收藏已達上限（500 篇），請先移除部分文章。' :
        '無法儲存收藏，請確認瀏覽器允許網站儲存資料。');
    }
  });
  if (backupControls) {
    exportButton.addEventListener('click', function () {
      try {
        var text = core.exportBackup(window.localStorage, base);
        var url = URL.createObjectURL(new Blob([text], {type:'application/json'}));
        var link = document.createElement('a');
        link.href = url;
        link.download = 'leo-reading-collection.json';
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
        message('已建立收藏備份檔案。');
      } catch (_) { message('無法匯出收藏，請確認瀏覽器允許讀取網站資料。'); }
    });
    importInput.addEventListener('change', function () {
      importButton.disabled = !importInput.files.length;
    });
    importButton.addEventListener('click', async function () {
      var file = importInput.files[0];
      if (!file) return;
      importButton.disabled = true;
      importInput.disabled = true;
      try {
        if (file.size > core.MAX_BACKUP_BYTES) throw new Error('Invalid backup');
        var result = core.importBackup(window.localStorage, base, await file.text());
        render(result.items);
        message('已匯入 ' + result.added + ' 篇收藏；略過 ' + result.skipped + ' 篇重複收藏。');
      } catch (error) {
        message(error.message === 'Collection full' ? '匯入後將超過 500 篇上限，未變更原有收藏。' :
          '無法匯入：請確認備份檔案格式及瀏覽器儲存權限，原有收藏未變更。');
      } finally {
        importInput.value = '';
        importInput.disabled = false;
        importButton.disabled = true;
        importInput.focus();
      }
    });
  }
  window.addEventListener('storage', function (event) {
    if (event.key === core.key(base) || event.key === null) refresh();
  });
  refresh();
})();
