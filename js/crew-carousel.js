(function () {
  Promise.resolve(window.scalewiseHomepageReady).then(function () {
    if (window.scalewiseCrewLayout !== 'carousel') return;
    var grid = document.querySelector('.test-crew-grid');
    if (!grid) return;
    var cards = Array.from(grid.querySelectorAll('.test-crew-card')).filter(function (card) {
      return !card.hidden;
    });
    if (cards.length <= 2) return;

    grid.classList.add('crew-carousel');
    var controls = document.createElement('div');
    controls.className = 'crew-carousel-controls';
    var previous = document.createElement('button');
    previous.type = 'button';
    previous.className = 'crew-previous';
    previous.title = 'Previous animal';
    previous.setAttribute('aria-label', 'Previous animal');
    var position = document.createElement('span');
    var next = document.createElement('button');
    next.type = 'button';
    next.className = 'crew-next';
    next.title = 'Next animal';
    next.setAttribute('aria-label', 'Next animal');
    var pause = document.createElement('button');
    var seconds = window.scalewiseCrewCarouselSeconds === undefined ? 5 : window.scalewiseCrewCarouselSeconds;
    pause.type = 'button';
    pause.hidden = seconds === 0;
    pause.className = 'crew-pause';
    pause.title = 'Pause automatic animal rotation';
    pause.setAttribute('aria-label', 'Pause automatic animal rotation');
    controls.append(previous, position, next, pause);
    grid.insertAdjacentElement('afterend', controls);

    var current = 0;
    var paused = false;
    function visibleCount() {
      var columns = window.scalewiseCrewColumns || 2;
      if (window.matchMedia('(max-width: 520px)').matches) columns = 1;
      else if (window.matchMedia('(max-width: 800px)').matches) columns = Math.min(columns, 2);
      return Math.min(columns, cards.length);
    }
    function show(index) {
      current = (index + cards.length) % cards.length;
      var count = visibleCount();
      cards.forEach(function (card, i) {
        var offset = (i - current + cards.length) % cards.length;
        card.hidden = offset >= count;
        card.style.order = offset;
      });
      controls.hidden = count >= cards.length;
      position.textContent = (current + 1) + ' / ' + cards.length;
    }
    previous.addEventListener('click', function () { show(current - 1); });
    next.addEventListener('click', function () { show(current + 1); });
    pause.addEventListener('click', function () {
      paused = !paused;
      pause.setAttribute('data-paused', String(paused));
      pause.title = paused ? 'Resume automatic animal rotation' : 'Pause automatic animal rotation';
      pause.setAttribute('aria-label', paused ? 'Resume automatic animal rotation' : 'Pause automatic animal rotation');
    });
    window.addEventListener('resize', function () { show(current); });
    show(0);

    var motion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
    if (seconds > 0) setInterval(function () {
      if (!paused && visibleCount() < cards.length && (!motion || !motion.matches) && !document.hidden &&
          !grid.contains(document.activeElement)) {
        show(current + 1);
      }
    }, seconds * 1000);
  }).catch(function (error) {
    console.error('Could not set up the crew roundabout:', error);
  });
})();
