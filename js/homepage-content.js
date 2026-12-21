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
      var crewGrid;
      var originalCrew;
      var unifiedCrew = false;
      var speciesGrid = document.querySelector('.test-species-grid');
      if (content.species !== undefined) {
        if (!Array.isArray(content.species) ||
            content.species.some(function (card) {
              return !card || typeof card.heading !== 'string' || !card.heading.trim() ||
                typeof card.text !== 'string' || !card.text.trim() || typeof card.visible !== 'boolean';
            })) {
          throw new Error('Published species cards are invalid.');
        }
      }
      if (content.crew !== undefined) {
        var crew = content.crew;
        unifiedCrew = crew && Object.prototype.hasOwnProperty.call(crew, 'animals');
        crewGrid = document.querySelector('.test-crew-grid');
        originalCrew = crewGrid && crewGrid.querySelectorAll('.test-crew-card');
        if (!crew || (unifiedCrew ? !Array.isArray(crew.animals) : (!Array.isArray(crew.originals) || crew.originals.length !== 2 ||
            crew.originals.some(function (value) { return typeof value !== 'boolean'; }) ||
            !Array.isArray(crew.additions))) || (crewGrid && (!originalCrew || originalCrew.length !== 2)) ||
            (crew.layout !== undefined && crew.layout !== 'grid' && crew.layout !== 'carousel') ||
            (crew.columns !== undefined && (!Number.isInteger(crew.columns) || crew.columns < 1 || crew.columns > 4)) ||
            (crew.carousel_seconds !== undefined && (!Number.isInteger(crew.carousel_seconds) || crew.carousel_seconds < 0 || crew.carousel_seconds > 2147483)) ||
            (crew.rotation_seconds !== undefined && (!Number.isInteger(crew.rotation_seconds) || crew.rotation_seconds < 0 || crew.rotation_seconds > 2147483))) {
          throw new Error('Published crew information is invalid.');
        }
        function validateCrewPhoto(photo) {
          if (!photo || typeof photo.alt !== 'string' || !photo.alt.trim() ||
              typeof photo.url !== 'string') throw new Error('A published crew photo is invalid.');
          var localPath = decodeURI(flaskPreview ? photo.url.replace(/^\/website\/home\/assets\//, '') : photo.url);
          if (unifiedCrew && !localPath.includes('..') &&
              /^images\/round-about\/[A-Za-z0-9 _-]+\/[A-Za-z0-9 _.-]+\.(png|jpe?g|webp)$/i.test(localPath)) return;
          var url = new URL(photo.url, window.location.href);
          var prefix = flaskPreview ? '/website/home/photo/' : (webPreview
            ? '/storage/v1/object/sign/scalewise-homepage-drafts/'
            : '/storage/v1/object/public/scalewise-homepage-public/');
          if (url.origin !== (flaskPreview ? window.location.origin : projectUrl) || url.pathname.indexOf(prefix) !== 0) {
            throw new Error('A crew photo URL is not allowed.');
          }
        }
        if (crew.original_photos !== undefined &&
            (!Array.isArray(crew.original_photos) || crew.original_photos.length !== 2 ||
             crew.original_photos.some(function (list) { return !Array.isArray(list); }))) {
          throw new Error('Published crew photos are invalid.');
        }
        (crew.original_photos || [[], []]).forEach(function (list) { list.forEach(validateCrewPhoto); });
        (unifiedCrew ? crew.animals : crew.additions).forEach(function (animal) {
          if (!animal || typeof animal.name !== 'string' || !animal.name.trim() ||
              typeof animal.description !== 'string' || !animal.description.trim() ||
              (unifiedCrew && typeof animal.visible !== 'boolean') ||
              (animal.extra_photos !== undefined && !Array.isArray(animal.extra_photos))) {
            throw new Error('A published crew animal is invalid.');
          }
          validateCrewPhoto(animal.photo);
          (animal.extra_photos || []).forEach(validateCrewPhoto);
        });
        if (unifiedCrew) {
          window.scalewiseCrewAnimals = crew.animals.filter(function (animal) {
            return animal.visible;
          }).map(function (animal) {
            return {
              name: animal.name + ' ' + animal.description,
              photos: [animal.photo].concat(animal.extra_photos || []),
            };
          });
        }
      }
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
      if (speciesGrid && Array.isArray(content.species)) {
        speciesGrid.replaceChildren();
        content.species.forEach(function (species) {
          if (!species.visible) return;
          var card = document.createElement('article');
          card.className = 'test-species-card';
          var heading = document.createElement('h3');
          heading.textContent = species.heading;
          var text = document.createElement('p');
          text.textContent = species.text;
          card.append(heading, text);
          speciesGrid.append(card);
        });
      }
      if (crewGrid) {
        crewGrid.style.setProperty('--crew-columns', crew.columns === undefined ? 2 : crew.columns);
        window.scalewiseCrewLayout = crew.layout || 'grid';
        window.scalewiseCrewColumns = crew.columns === undefined ? 2 : crew.columns;
        window.scalewiseCrewCarouselSeconds = crew.carousel_seconds === undefined ? 5 : crew.carousel_seconds;
        window.scalewiseCrewRotationSeconds = crew.rotation_seconds || 0;
        window.scalewiseCrewUnified = unifiedCrew;
        if (unifiedCrew) crewGrid.replaceChildren();
        else originalCrew.forEach(function (card, index) {
            card.hidden = !crew.originals[index];
            card.querySelector('img').scalewiseExtraPhotos = (crew.original_photos || [[], []])[index];
          });
        (unifiedCrew ? crew.animals : crew.additions).forEach(function (animal) {
          var card = document.createElement('article');
          card.className = 'test-crew-card';
          card.hidden = unifiedCrew && !animal.visible;
          var image = document.createElement('img');
          image.src = animal.photo.url;
          image.alt = animal.photo.alt;
          image.loading = 'lazy';
          image.scalewiseExtraPhotos = animal.extra_photos || [];
          var title = document.createElement('h3');
          title.textContent = animal.name + ' ' + animal.description;
          card.append(image, title);
          crewGrid.append(card);
        });
      }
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
