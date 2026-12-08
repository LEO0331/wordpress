---
layout: page
title: 個人收藏
permalink: /collection/
---

<p>將想重溫的文章與書評加入收藏。收藏僅儲存在目前瀏覽器，不需要帳號，也不會上傳至伺服器。</p>
<p>清除瀏覽器網站資料或更換裝置後，收藏可能不會保留。</p>

<div id="reading-collection" class="discovery-panel" data-collection-base="{{ site.baseurl | escape }}" data-collection-page>
  <p data-collection-status class="collection-message" role="status">請啟用 JavaScript 使用個人收藏。</p>
  <p id="collection-count" class="discovery-status" role="status"></p>
  <ul id="collection-list" class="category-posts"></ul>
  <p><a href="{{ '/books/' | relative_url }}">探索閱讀書庫</a> · <a href="{{ '/archive/' | relative_url }}">瀏覽文章彙整</a></p>
</div>

{% include collection-scripts.html %}
