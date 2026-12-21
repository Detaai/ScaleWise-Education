const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const script = fs.readFileSync(path.join(__dirname, '..', 'js', 'home.js'), 'utf8');

async function loadPage(animals, storage = new Map(), options = {}) {
  const photos = ['Animal 1/BallPython-image-1.png', 'Animal 2/Gopher-image-1.png'].map(file => ({
    src: encodeURI('images/round-about/' + file),
    alt: 'Original animal description',
    getAttribute(name) { return this[name]; },
  }));
  const events = {};
  const errors = [];
  const warnings = [];
  let timer;
  let delay;
  let photoReads = 0;
  if (options.extraPhotos) photos[0].scalewiseExtraPhotos = options.extraPhotos;
  const context = {
    document: {
      querySelectorAll() { return options.unifiedPhotos && photoReads++ > 0 ? options.unifiedPhotos : photos; },
      getElementById() { return null; },
    },
    window: {
      sessionStorage: {
        getItem(key) {
          if (options.blockStorage) throw new Error('Storage blocked');
          return storage.get(key);
        },
        setItem(key, value) {
          if (options.blockStorage) throw new Error('Storage blocked');
          storage.set(key, value);
        },
      },
      addEventListener(name, handler) { events[name] = handler; },
      scalewiseCrewRotationSeconds: options.rotationSeconds,
      scalewiseCrewUnified: Boolean(options.unifiedPhotos),
      matchMedia() { return { matches: !!options.reducedMotion }; },
    },
    fetch: async () => ({ ok: !options.fetchFailure, json: async () => ({ animals }) }),
    console: {
      error(...args) { errors.push(args); },
      warn(...args) { warnings.push(args); },
    },
    setInterval(callback, ms) { timer = callback; delay = ms; },
    setTimeout() { assert.fail('Crew photos must not rotate on a timer'); },
  };
  vm.runInNewContext(script, context);
  await new Promise(resolve => setImmediate(resolve));
  return { photos, events, errors, warnings, timer, delay };
}

async function loadRoundabout(animals, slotCount) {
  const slots = Array.from({ length: slotCount }, () => ({
    hidden: false,
    classList: { add() {} },
    querySelector: () => null,
    appendChild(img) { this.img = img; },
  }));
  const errors = [];
  const grid = {
    dataset: { manifest: 'manifest.json', rotateSeconds: '0' },
    querySelectorAll: () => slots,
    classList: { add() {}, remove() {} },
  };
  const document = {
    querySelectorAll: () => [],
    getElementById: () => grid,
    createElement: () => ({}),
  };
  vm.runInNewContext(script, {
    document,
    window: { matchMedia: () => ({ matches: false }) },
    fetch: async () => ({ ok: true, json: async () => ({ animals }) }),
    console: { error: (...args) => errors.push(args) },
    setInterval() {},
    setTimeout() {},
  });
  await new Promise(resolve => setImmediate(resolve));
  return { slots, errors };
}

const animals = {
  'Animal 1': [
    'images/round-about/Animal 1/BallPython-image-1.png',
    'images/round-about/Animal 1/Charlie-2.png',
  ],
  'Animal 2': [
    'images/round-about/Animal 2/Gopher-image-1.png',
    'images/round-about/Animal 2/Mystery-2.png',
  ],
};

test('crew photos stay with their animals and change on reload and cached return only', async () => {
  const storage = new Map();
  const first = await loadPage(animals, storage);
  assert.deepEqual(first.errors, []);
  first.photos.forEach((photo, index) => {
    assert.equal(decodeURI(photo.src), animals['Animal ' + (index + 1)][1]);
    assert.equal(photo.alt, 'Original animal description');
  });
  const unchanged = first.photos.map(photo => photo.src);
  first.events.pageshow({ persisted: false });
  assert.deepEqual(first.photos.map(photo => photo.src), unchanged);

  const reload = await loadPage(animals, storage);
  reload.photos.forEach((photo, index) => {
    assert.equal(decodeURI(photo.src), animals['Animal ' + (index + 1)][0]);
  });
  reload.events.pageshow({ persisted: true });
  reload.photos.forEach((photo, index) => {
    assert.equal(decodeURI(photo.src), animals['Animal ' + (index + 1)][1]);
  });
});

test('single-photo animals retain their photo', async () => {
  const single = Object.fromEntries(Object.entries(animals).map(([name, images]) => [name, images.slice(0, 1)]));
  const page = await loadPage(single);
  assert.deepEqual(page.errors, []);
  page.events.pageshow({ persisted: true });
  page.photos.forEach((photo, index) => {
    assert.equal(decodeURI(photo.src), single['Animal ' + (index + 1)][0]);
  });
});

test('a published crew photo is not replaced on a cached return', async () => {
  const page = await loadPage(animals);
  page.photos[0].src = 'https://example.com/published.png';
  page.photos[0]['data-home-override'] = 'true';
  page.events.pageshow({ persisted: true });
  assert.equal(page.photos[0].src, 'https://example.com/published.png');
  assert.notEqual(page.photos[1].src, 'https://example.com/published.png');
});

test('blocked storage is reported without preventing photo selection', async () => {
  const page = await loadPage(animals, new Map(), { blockStorage: true });
  assert.deepEqual(page.errors, []);
  assert.equal(page.warnings.length, 4);
  page.photos.forEach((photo, index) => {
    assert.equal(decodeURI(photo.src), animals['Animal ' + (index + 1)][1]);
  });
});

test('manifest failures are reported and keep the original photos', async () => {
  for (const options of [{ fetchFailure: true }, {}]) {
    const page = await loadPage({}, new Map(), options);
    assert.equal(page.errors.length, 1);
    page.photos.forEach((photo, index) => {
      assert.equal(decodeURI(photo.src), animals['Animal ' + (index + 1)][0]);
    });
  }
});

test('configured timer rotates the same animal through its uploaded photos', async () => {
  const uploaded = { url: 'https://example.com/new.png', alt: 'Uploaded photo' };
  const single = Object.fromEntries(Object.entries(animals).map(([name, images]) => [name, images.slice(0, 1)]));
  const page = await loadPage(single, new Map(), { rotationSeconds: 7, extraPhotos: [uploaded] });
  assert.equal(page.delay, 7000);
  assert.equal(page.photos[0].src, uploaded.url);
  assert.equal(page.photos[0].alt, uploaded.alt);
  page.timer();
  assert.equal(decodeURI(page.photos[0].src), single['Animal 1'][0]);
  page.timer();
  assert.equal(page.photos[0].src, uploaded.url);
});

test('rotation reaches every photo before repeating', async () => {
  const uploaded = { url: 'https://example.com/new.png', alt: 'Uploaded photo' };
  const page = await loadPage(animals, new Map(), { rotationSeconds: 1, extraPhotos: [uploaded] });
  const seen = new Set([page.photos[0].src]);
  page.timer(); seen.add(page.photos[0].src);
  page.timer(); seen.add(page.photos[0].src);
  assert.equal(seen.size, 3);
  assert.ok(seen.has(uploaded.url));
});

test('automatic rotation can be off and respects reduced motion', async () => {
  const off = await loadPage(animals, new Map(), { rotationSeconds: 0 });
  assert.equal(off.timer, undefined);
  const reduced = await loadPage(animals, new Map(), { rotationSeconds: 3, reducedMotion: true });
  const before = reduced.photos[0].src;
  reduced.timer();
  assert.equal(reduced.photos[0].src, before);
});

test('photo roundabout uses the live animal count instead of fixed slots', async () => {
  const page = await loadRoundabout({
    'Animal 1': ['images/round-about/Animal 1/one.png'],
    'Animal 2': ['images/round-about/Animal 2/two.png'],
    'Animal 3': ['images/round-about/Animal 3/three.png'],
  }, 4);

  assert.deepEqual(page.errors, []);
  assert.deepEqual(page.slots.map(slot => slot.hidden), [false, false, false, true]);
  assert.equal(new Set(page.slots.slice(0, 3).map(slot => slot.img.src)).size, 3);
});

test('unified crew rotates only the current animal collection, not removed original cards', async () => {
  const image = {
    src: 'images/round-about/Animal 2/Gopher-image-1.png', alt: 'Edited animal',
    scalewiseExtraPhotos: [{ url: 'https://example.com/upload.png', alt: 'Edited photo' }],
    getAttribute(name) { return this[name]; },
  };
  const page = await loadPage(animals, new Map(), { unifiedPhotos: [image], rotationSeconds: 2 });
  assert.equal(image.src, 'https://example.com/upload.png');
  assert.equal(image.alt, 'Edited photo');
  page.timer();
  assert.equal(image.src, 'images/round-about/Animal 2/Gopher-image-1.png');
  page.photos.forEach((photo, index) => {
    assert.equal(decodeURI(photo.src), animals['Animal ' + (index + 1)][0]);
  });
});

test('home crew cards match existing animal folders and manifest photos', () => {
  const root = path.join(__dirname, '..');
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'images', 'round-about', 'manifest.json'), 'utf8'));
  const cards = [...html.matchAll(/<article class="test-crew-card">([\s\S]*?)<\/article>/g)];
  assert.equal(cards.length, 2);
  cards.forEach(([_, card], index) => {
    const src = decodeURI(card.match(/<img src="([^"]+)"/)[1]);
    assert.ok(manifest.animals['Animal ' + (index + 1)].includes(src));
  });
  Object.values(manifest.animals).flat().forEach(src => {
    assert.ok(fs.existsSync(path.join(root, ...src.split('/'))), src);
  });
  Object.entries(manifest.animals).forEach(([animal, images]) => {
    const files = fs.readdirSync(path.join(root, 'images', 'round-about', animal))
      .filter(file => /\.(jpe?g|png|webp|gif)$/i.test(file))
      .map(file => 'images/round-about/' + animal + '/' + file);
    assert.deepEqual([...images].sort(), files.sort(), 'Regenerate the photo manifest for ' + animal);
  });
});
