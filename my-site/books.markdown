---
layout: page
title: 閱讀書架
permalink: /books/
---

{% assign books = site.data.reading_discovery.books %}
<p>本站共收錄 {{ books.size }} 篇閱讀摘要與英文書評，依發佈日期由新到舊排列。</p>

<ul id="book-archive-list" class="category-posts">
  {% for book in books %}
    <li>
      <span class="meta">{{ book.date | date: "%Y-%m-%d" }}{% if book.categories.size > 0 %} · {{ book.categories | join: '、' | escape_once }}{% endif %}</span>
      <h2><a href="{{ book.url | relative_url | escape_once }}">{{ book.book_title | escape_once }}</a></h2>
    </li>
  {% endfor %}
</ul>
