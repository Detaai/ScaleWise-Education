(function () {
  var originals = Array.from(document.querySelectorAll('.test-crew-card img')).map(function (img) {
    return { img: img, source: decodeURI(img.getAttribute('src')) };
  });
  if (!originals.length) return;

  var manifestRequest = fetch('images/round-about/manifest.json', { cache: 'no-cache' })
    .then(function (response) {
      if (!response.ok) throw new Error('Could not load the animal image manifest.');
      return response.json();
    })
    .catch(function (error) {
      console.error('Crew photo rotation failed:', error);
      return null;
    });

  Promise.all([Promise.resolve(window.scalewiseHomepageReady), manifestRequest])
    .then(function (results) {
      var manifest = results[1];
      var animals = manifest && manifest.animals;
      if (!animals || typeof animals !== 'object') {
        animals = {};
      }
      if (manifest && !Object.keys(animals).length) {
        console.error('Crew photo rotation failed:', new Error('The animal image manifest has no animal photo lists.'));
      }

      var cards = window.scalewiseCrewUnified ? [] : originals.map(function (photo, index) {
        var source = photo.source;
        var animal = Object.keys(animals).find(function (name) {
          return source.indexOf('images/round-about/' + name + '/') === 0;
        });
        if (!animal || !Array.isArray(animals[animal]) || !animals[animal].length) {
          if (manifest && Object.keys(animals).length) console.error('Crew photo rotation failed:', new Error('No animal photo list found for ' + source));
        }
        var overridden = Boolean(photo.img.getAttribute('data-home-override'));
        var base = overridden ? [{ url: photo.img.src, alt: photo.img.alt }] :
          (animal && animals[animal] ? animals[animal].map(function (url) {
            return { url: encodeURI(url), alt: photo.img.alt };
          }) : [{ url: photo.img.src, alt: photo.img.alt }]);
        return { img: photo.img, id: animal || 'original-' + index, source: overridden ? photo.img.src : encodeURI(source),
          overridden: overridden, photos: base.concat(photo.img.scalewiseExtraPhotos || []) };
      });
      Array.from(document.querySelectorAll('.test-crew-card img')).slice(window.scalewiseCrewUnified ? 0 : originals.length).forEach(function (img, index) {
        cards.push({ img: img, id: 'added-' + index + ':' + img.src, source: img.src, overridden: false,
          photos: [{ url: img.src, alt: img.alt }].concat(img.scalewiseExtraPhotos || []) });
      });

      function showPhotos() {
        cards.forEach(function (card) {
          if (!card.overridden && card.img.getAttribute('data-home-override')) return;
          var key = 'scalewise-crew-photo:' + card.id;
          var previous = card.source;
          try {
            previous = window.sessionStorage.getItem(key) || previous;
          } catch (error) {
            console.warn('Could not read the previous animal photo:', error);
          }
          var previousIndex = card.photos.findIndex(function (photo) { return photo.url === previous; });
          var selected = card.photos[(previousIndex + 1) % card.photos.length];
          card.img.src = selected.url;
          card.img.alt = selected.alt;
          card.source = selected.url;
          try {
            window.sessionStorage.setItem(key, selected.url);
          } catch (error) {
            console.warn('Could not remember the animal photo:', error);
          }
        });
      }

      showPhotos();
      window.addEventListener('pageshow', function (event) {
        if (event.persisted) showPhotos();
      });
      var seconds = window.scalewiseCrewRotationSeconds || 0;
      var motion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
      if (seconds > 0) setInterval(function () {
        if (!motion || !motion.matches) showPhotos();
      }, seconds * 1000);
    })
    .catch(function (error) {
      console.error('Crew photo rotation failed:', error);
    });
})();

(function () {
  var grid = document.getElementById('round-about');
  if (!grid) return;

  function shuffle(list) {
    for (var i = list.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var temp = list[i];
      list[i] = list[j];
      list[j] = temp;
    }
    return list;
  }

  var slots = grid.querySelectorAll('.photo-placeholder');
  var rotateSeconds = parseFloat(grid.dataset.rotateSeconds) || 0;
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  Promise.resolve(window.scalewiseHomepageReady)
    .then(function () {
      return fetch(grid.dataset.manifest);
    })
    .then(function (response) {
      if (!response.ok) throw new Error('Could not load the animal image manifest.');
      return response.json();
    })
    .then(function (manifest) {
      var animalImages = {};
      if (Array.isArray(window.scalewiseCrewAnimals)) {
        window.scalewiseCrewAnimals.forEach(function (animal, index) {
          var photos = (animal.photos || []).map(function (photo) {
            return typeof photo === 'string' ? photo : photo && photo.url;
          }).filter(Boolean);
          if (photos.length) animalImages[animal.name || 'Animal ' + (index + 1)] = photos;
        });
      } else {
        Object.keys(manifest.animals || {}).forEach(function (animal) {
          if (manifest.animals[animal].length) animalImages[animal] = manifest.animals[animal];
        });
      }
      var animals = Object.keys(animalImages);
      if (!animals.length) {
        Array.from(slots).forEach(function (slot) { slot.hidden = true; });
        return;
      }
      var activeSlots = Array.from(slots).slice(0, animals.length);
      Array.from(slots).forEach(function (slot, index) {
        slot.hidden = index >= activeSlots.length;
      });
      var unused = {};
      var animalRound = [];
      var lastAnimal = null;

      function refill(exclude) {
        var anyLeft = false;
        animals.forEach(function (animal) {
          unused[animal] = shuffle(animalImages[animal].filter(function (src) {
            return exclude.indexOf(src) === -1;
          }));
          if (unused[animal].length) anyLeft = true;
        });
        if (!anyLeft && exclude.length) refill([]);
      }

      function buildAnimalRound() {
        animalRound = shuffle(animals.filter(function (animal) {
          return unused[animal].length > 0;
        }));
        if (animalRound.length > 1 && animalRound[0] === lastAnimal) {
          var swap = 1 + Math.floor(Math.random() * (animalRound.length - 1));
          animalRound[0] = animalRound[swap];
          animalRound[swap] = lastAnimal;
        }
      }

      refill([]);
      function showRound() {
        var selected = [];
        while (selected.length < activeSlots.length) {
          if (!animalRound.length) buildAnimalRound();
          if (!animalRound.length) {
            refill(selected.map(function (pick) { return pick.src; }));
            continue;
          }
          var animal = animalRound.shift();
          selected.push({ animal: animal, src: unused[animal].pop() });
          lastAnimal = animal;
        }
        selected.forEach(function (pick, i) {
          var slot = activeSlots[i];
          var img = slot.querySelector('img');
          if (!img) {
            img = document.createElement('img');
            slot.textContent = '';
            slot.classList.add('has-image');
            slot.appendChild(img);
          }
          img.src = encodeURI(pick.src);
          img.alt = 'Photo of ' + pick.animal + ', one of our program animals';
        });
      }
      showRound();
      if (rotateSeconds > 0 && !reduceMotion) {
        setInterval(function () {
          grid.classList.add('fading');
          setTimeout(function () {
            showRound();
            grid.classList.remove('fading');
          }, 600);
        }, rotateSeconds * 1000);
      }
    })
    .catch(function (error) {
      console.error('Home page roundabout failed:', error);
    });
})();
