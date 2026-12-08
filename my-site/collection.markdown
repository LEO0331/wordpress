---
layout: page
title: 個人收藏
permalink: /collection/
---

<p>將想重溫的文章與書評加入收藏。收藏僅儲存在目前瀏覽器，不需要帳號，也不會上傳至伺服器。</p>
<p>清除瀏覽器網站資料或更換裝置前，建議匯出 JSON 備份；可在其他瀏覽器匯入，並保留原有收藏。</p>

<div id="reading-collection" class="discovery-panel" data-collection-base="{{ site.baseurl | escape }}" data-collection-page>
  <p data-collection-status class="collection-message" role="status">請啟用 JavaScript 使用個人收藏。</p>
  <section class="collection-backup" data-backup-controls hidden aria-labelledby="collection-backup-title">
    <h2 id="collection-backup-title">收藏備份與還原</h2>
    <p id="collection-backup-help">備份只包含收藏的文章標題、網址與日期。匯入會合併收藏並略過重複項目，不會覆蓋現有收藏。檔案不會上傳。</p>
    <button type="button" data-export-collection>匯出收藏 JSON</button>
    <div class="collection-import">
      <label for="collection-import-file">選擇收藏備份檔案（JSON）</label>
      <input id="collection-import-file" type="file" accept=".json,application/json" data-import-collection aria-describedby="collection-backup-help">
      <button type="button" data-import-submit disabled>合併匯入收藏</button>
    </div>
  </section>
  <p id="collection-count" class="discovery-status" role="status"></p>
  <ul id="collection-list" class="category-posts"></ul>
  <p><a href="{{ '/books/' | relative_url }}">探索閱讀書庫</a> · <a href="{{ '/archive/' | relative_url }}">瀏覽文章彙整</a></p>
</div>

{% include collection-scripts.html %}
