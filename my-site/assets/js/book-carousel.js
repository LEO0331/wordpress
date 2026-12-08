// Progressive enhancement: the native scrollable list works without JS.
document.querySelectorAll('[data-book-carousel]').forEach(function (shelf) {
  var track = shelf.querySelector('.reading-shelf-track');
  var controls = shelf.querySelector('.reading-shelf-controls');
  var prev = shelf.querySelector('[data-carousel-prev]');
  var next = shelf.querySelector('[data-carousel-next]');
  if (!track || !controls || !prev || !next || !track.scrollBy) return;

  function update() {
    var max = Math.max(0, track.scrollWidth - track.clientWidth);
    controls.hidden = max <= 1;
    prev.setAttribute('aria-disabled', String(track.scrollLeft <= 1));
    next.setAttribute('aria-disabled', String(track.scrollLeft >= max - 1));
  }

  function move(direction, button) {
    if (button.getAttribute('aria-disabled') === 'true') return;
    var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    track.scrollBy({ left: direction * track.clientWidth, behavior: reduced ? 'instant' : 'smooth' });
  }

  prev.addEventListener('click', function () { move(-1, prev); });
  next.addEventListener('click', function () { move(1, next); });
  track.addEventListener('scroll', update, { passive: true });
  window.addEventListener('resize', update);
  if (typeof ResizeObserver !== 'undefined') {
    var observer = new ResizeObserver(update);
    observer.observe(track);
  }
  update();
});
