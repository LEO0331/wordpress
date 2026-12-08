(function () {
  'use strict';
  var content = document.querySelector('.post-content');
  var toc = document.querySelector('.article-toc');
  if (!content || !toc) return;
  var headings = Array.from(content.querySelectorAll('h2, h3')).filter(h => h.textContent.trim());
  if (headings.length < 3) return;
  var list = document.getElementById('article-toc-list');
  var used = new Set(Array.from(document.querySelectorAll('[id]')).map(el => el.id));
  headings.forEach(function (heading, index) {
    if (!heading.id) {
      var id = 'article-section-' + (index + 1);
      while (used.has(id)) id += '-section';
      heading.id = id;
      used.add(id);
    }
    heading.tabIndex = -1;
    var li = document.createElement('li');
    if (heading.tagName === 'H3') li.className = 'article-toc-subheading';
    var link = document.createElement('a');
    link.href = '#' + encodeURIComponent(heading.id);
    link.textContent = heading.textContent.trim();
    link.addEventListener('click', function () { heading.focus({preventScroll:true}); });
    li.appendChild(link);
    list.appendChild(li);
  });
  toc.hidden = false;
})();
