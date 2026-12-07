(function () {
  var projectUrl = 'https://pjnvzwmvngbeoxrorucv.supabase.co';
  var publishableKey = 'sb_publishable_-oXkVL8n3FeA-YVqmU6_ug_hCNzs1Q3';
  var flaskPreview = document.body.hasAttribute('data-home-preview');
  var webPreview = /(?:^|[?&])admin-preview=1(?:&|$)/.test(window.location.search || '');
  var preview = flaskPreview || webPreview;
  var endpoint = flaskPreview
    ? '/website/home/preview-data'
    : projectUrl + '/rest/v1/scalewise_homepage_published?id=eq.1&select=content';
  var options = { cache: 'no-store' };
  if (!preview) options.headers = { apikey: publishableKey };

  var contentRequest = webPreview ? Promise.resolve().then(function () {
    var raw = window.sessionStorage.getItem('scalewise-home-preview');
    window.sessionStorage.removeItem('scalewise-home-preview');
    if (!raw) throw new Error('No private preview was provided.');
    return JSON.parse(raw);
  }) : fetch(endpoint, options).then(function (response) {
    if (!response.ok) throw new Error('Homepage content request failed (HTTP ' + response.status + ').');
    return response.json();
  });

  window.scalewiseHomepageReady = contentRequest
    .then(function (result) {
      var content = preview ? result : (result.length ? result[0].content : null);
      if (!content) return;
      if (!content.fields || !content.photos) throw new Error('Homepage content is invalid.');
      var fields = Array.from(document.querySelectorAll('[data-home-field]'));
      var photos = Array.from(document.querySelectorAll('[data-home-photo]'));
      fields.forEach(function (element) {
        var value = content.fields[element.getAttribute('data-home-field')];
        if (typeof value !== 'string') throw new Error('A published homepage field is missing.');
      });
      photos.forEach(function (element) {
        var photo = content.photos[element.getAttribute('data-home-photo')];
        if (!photo || typeof photo.alt !== 'string') throw new Error('A published homepage photo is missing.');
        if (photo.url) {
          var url = new URL(photo.url, window.location.href);
          var allowed = flaskPreview
            ? url.origin === window.location.origin && url.pathname.indexOf('/website/home/photo/') === 0
            : url.origin === projectUrl && url.pathname.indexOf(webPreview
              ? '/storage/v1/object/sign/scalewise-homepage-drafts/'
              : '/storage/v1/object/public/scalewise-homepage-public/') === 0;
          if (!allowed) throw new Error('A homepage photo URL is not allowed.');
        }
      });
      fields.forEach(function (element) {
        element.textContent = content.fields[element.getAttribute('data-home-field')];
      });
      photos.forEach(function (element) {
        var photo = content.photos[element.getAttribute('data-home-photo')];
        if (!element.hasAttribute('data-home-background')) element.alt = photo.alt;
        if (photo.url) {
          if (element.hasAttribute('data-home-background')) {
            element.style.setProperty('--home-hero-photo', 'url("' + new URL(photo.url, window.location.href).href + '")');
          } else {
            element.src = photo.url;
          }
          element.setAttribute('data-home-override', 'true');
        }
      });
      if (webPreview) {
        var banner = document.createElement('div');
        banner.setAttribute('role', 'status');
        banner.textContent = 'PRIVATE PREVIEW — SAVED DRAFT';
        banner.style.cssText = 'background:#173d26;color:white;padding:12px;text-align:center;font-weight:bold';
        document.body.prepend(banner);
      }
    })
    .catch(function (error) {
      console.error('Could not load homepage content:', error);
      var message = document.createElement('div');
      message.setAttribute('role', 'alert');
      message.textContent = preview
        ? 'Preview unavailable: the saved homepage draft could not be loaded.'
        : 'Website updates are temporarily unavailable. Showing the original homepage content.';
      message.style.cssText = 'background:#8c1d18;color:white;padding:1rem;text-align:center;font-weight:bold';
      document.body.prepend(message);
    });
})();
