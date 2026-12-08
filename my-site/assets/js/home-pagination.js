/* Enhance static homepage lists without hiding content from no-JS readers. */
document.querySelectorAll('.js-load-more').forEach(function (button) {
  var list = document.getElementById(button.getAttribute('aria-controls'));
  if (!list || !list.querySelector('.paged-item.is-collapsed')) return;
  var batch = Number(list.dataset.batch) || 6;
  var status = document.createElement('p');
  status.className = 'visually-hidden';
  status.setAttribute('role', 'status');
  button.after(status);
  list.classList.add('home-pagination-ready');
  button.hidden = false;
  button.addEventListener('click', function () {
    var hidden = Array.from(list.querySelectorAll('.paged-item.is-collapsed')).slice(0, batch);
    hidden.forEach(item => item.classList.remove('is-collapsed'));
    var first = hidden[0] && hidden[0].querySelector('a[href]');
    if (first) first.focus();
    status.textContent = '已新增 ' + hidden.length + ' 篇文章。';
    if (!list.querySelector('.paged-item.is-collapsed')) button.hidden = true;
  });
});
