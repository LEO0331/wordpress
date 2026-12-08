---
layout: page
title: 文章彙整
permalink: /archive/
---

<p>這裡整理本站所有文章，依發佈日期由新到舊排列，方便快速查閱。<a href="{{ '/stats/' | relative_url }}">查看歷年閱讀統計</a>。</p>

{% assign wordpress_sync = site.data.wordpress_sync %}
{% if wordpress_sync.checked_at %}
<p class="post-meta">最近一次 WordPress 更新檢查：<time datetime="{{ wordpress_sync.checked_at | escape }}">{{ wordpress_sync.checked_at | date: "%Y-%m-%d %H:%M" }}</time>（台北時間），來源共有 {{ wordpress_sync.published_posts }} 篇已發佈文章。</p>
{% endif %}

<ul class="post-list">
  {% for post in site.posts %}
    <li>
      <span class="post-meta">{{ post.date | date: "%Y-%m-%d" }}</span>
      <h2>
        <a class="post-link" href="{{ post.url | relative_url | escape_once }}">{{ post.title | escape_once }}</a>
      </h2>
    </li>
  {% endfor %}
</ul>
