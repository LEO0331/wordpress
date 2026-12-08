---
layout: page
title: 全站搜尋
permalink: /search/
---

<p>搜尋本站文章的標題、內文、分類與標籤，支援中文及英文關鍵字。</p>

<div class="discovery-panel" id="site-search" data-index-url="{{ '/search-index.json' | relative_url }}" data-base-url="{{ site.baseurl | escape }}">
  <form id="site-search-form" role="search" action="{{ '/search/' | relative_url }}" method="get" hidden>
    <label for="site-search-input">搜尋文章</label>
    <div class="discovery-search-row">
      <input id="site-search-input" name="q" type="search" maxlength="200" placeholder="例如：投資 ETF、原子習慣" autocomplete="off">
      <button type="submit">搜尋</button>
    </div>
  </form>
  <p id="site-search-status" class="discovery-status" role="status" aria-live="polite">可透過<a href="{{ '/archive/' | relative_url }}">文章彙整</a>或<a href="{{ '/categories/' | relative_url }}">文章分類</a>瀏覽所有文章。</p>
  <ul id="site-search-results" class="category-posts"></ul>
  <button type="button" id="site-search-more" hidden>載入更多搜尋結果</button>
</div>

<script src="{{ '/assets/js/discovery-core.js' | relative_url }}" defer></script>
<script src="{{ '/assets/js/site-search.js' | relative_url }}" defer></script>
