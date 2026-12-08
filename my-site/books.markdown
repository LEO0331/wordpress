---
layout: page
title: 閱讀書庫
permalink: /books/
---

{% assign books = site.data.reading_discovery.books %}
<p>本站共收錄 {{ books.size }} 篇閱讀摘要與英文書評。透過主題與年份探索歷年閱讀筆記。</p>

<div id="book-library" class="discovery-panel" data-collection-base="{{ site.baseurl | escape }}">
  <p><a href="{{ '/collection/' | relative_url }}">查看個人收藏</a> · <a href="{{ '/stats/' | relative_url }}">閱讀統計</a></p>
  <p class="collection-message" data-collection-status role="status"></p>
  <form id="book-library-filters" class="book-library-filters" hidden>
    <div class="book-filter-search">
      <label for="book-query">搜尋書名或主題</label>
      <input id="book-query" type="search" maxlength="200" placeholder="例如：投資、心理學、ETF">
    </div>
    <div>
      <label for="book-category">主題分類</label>
      <select id="book-category"><option value="">全部分類</option></select>
    </div>
    <div>
      <label for="book-year">發佈年份</label>
      <select id="book-year"><option value="">全部年份</option></select>
    </div>
    <div>
      <label for="book-sort">排序</label>
      <select id="book-sort">
        <option value="newest">最新優先</option>
        <option value="oldest">最早優先</option>
        <option value="title">依書名</option>
      </select>
    </div>
    <button type="reset">清除條件</button>
  </form>
  <p id="book-library-status" class="discovery-status" role="status" aria-live="polite">共 {{ books.size }} 篇書評</p>
  <ul id="book-archive-list" class="book-library-grid">
    {% for book in books %}
      <li class="book-library-card" data-title="{{ book.book_title | escape }}" data-date="{{ book.date | date: '%Y-%m-%d' }}" data-categories="{{ book.categories | jsonify | escape }}" data-tags="{{ book.tags | jsonify | escape }}">
        <a class="reading-shelf-link" href="{{ book.url | relative_url | escape_once }}">
          <span class="reading-shelf-cover">
            {% if book.cover %}
              <img data-book-cover src="{{ book.cover | relative_url | escape_once }}" alt="" {% if forloop.index <= 2 %}loading="eager"{% if forloop.first %} fetchpriority="high"{% endif %}{% else %}loading="lazy"{% endif %} decoding="async" width="144" height="192">
            {% else %}
              <span class="reading-shelf-placeholder" aria-hidden="true">閱讀筆記</span>
            {% endif %}
          </span>
          <span class="reading-shelf-title">{{ book.book_title | escape_once }}</span>
          <span class="reading-shelf-topic">{{ book.categories | join: '、' | escape_once }}</span>
          <time class="reading-shelf-topic" datetime="{{ book.date | date: '%Y-%m-%d' }}">{{ book.date | date: '%Y-%m-%d' }}</time>
        </a>
        {% include bookmark-button.html post_url=book.url title=book.title date=book.date %}
      </li>
    {% endfor %}
  </ul>
  <p id="book-library-empty" hidden>沒有符合條件的書評，請調整搜尋或篩選條件。</p>
</div>

<script src="{{ '/assets/js/discovery-core.js' | relative_url }}" defer></script>
<script src="{{ '/assets/js/book-library.js' | relative_url }}" defer></script>

{% include collection-scripts.html %}
