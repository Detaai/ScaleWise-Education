const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const script = fs.readFileSync(path.join(__dirname, '..', 'js', 'homepage-content.js'), 'utf8');

async function load(content, preview = false, webPreview = false, crewGrid = true, speciesGrid = null) {
  const field = {
    textContent: 'Original',
    getAttribute(name) { return name === 'data-home-field' ? 'heading' : null; },
  };
  const photo = {
    src: 'original.png', alt: 'Original photo', attributes: {},
    getAttribute(name) { return name === 'data-home-photo' ? 'photo' : this.attributes[name]; },
    hasAttribute() { return false; },
    setAttribute(name, value) { this.attributes[name] = value; },
  };
  const errors = [];
  const alerts = [];
  const originalCrew = [{ hidden: false, querySelector: () => ({}) }, { hidden: false, querySelector: () => ({}) }];
  const additions = [];
  const styles = {};
  let cleared = false;
  const grid = { style: { setProperty: (key, value) => { styles[key] = value; } }, querySelectorAll: () => originalCrew,
    append: card => additions.push(card), replaceChildren: () => { cleared = true; } };
  const storage = new Map(webPreview && content ? [['scalewise-home-preview', JSON.stringify(content)]] : []);
  const window = {
    location: { href: 'https://example.com/', origin: 'https://example.com', search: webPreview ? '?admin-preview=1' : '' },
    sessionStorage: { getItem: key => storage.get(key), removeItem: key => storage.delete(key) },
  };
  const document = {
    body: { hasAttribute: () => preview, prepend: element => alerts.push(element) },
    querySelectorAll: selector => selector === '[data-home-field]' ? [field] : [photo],
    querySelector: selector => {
      if (selector === '.test-crew-grid') return crewGrid ? grid : null;
      if (selector === '.test-species-grid') return speciesGrid;
      return null;
    },
    createElement: () => ({ setAttribute() {}, style: {}, append(...children) { this.children = children; } }),
  };
  vm.runInNewContext(script, {
    window, document, URL, console: { error: (...args) => errors.push(args) },
    fetch: async () => ({ ok: true, json: async () => preview ? content : [{ content }] }),
  });
  await window.scalewiseHomepageReady;
  return { field, photo, errors, alerts, storage, originalCrew, additions, styles, window, cleared };
}

test('published text and photos replace defaults without interpreting HTML', async () => {
  const url = 'https://pjnvzwmvngbeoxrorucv.supabase.co/storage/v1/object/public/scalewise-homepage-public/photo.png';
  const page = await load({ fields: { heading: '<b>New</b>' }, photos: { photo: { url, alt: 'New photo' } } });
  assert.equal(page.field.textContent, '<b>New</b>');
  assert.equal(page.photo.src, url);
  assert.equal(page.photo.alt, 'New photo');
  assert.equal(page.photo.attributes['data-home-override'], 'true');
  assert.deepEqual(page.errors, []);
});

test('invalid published photo leaves the entire original page intact', async () => {
  const page = await load({
    fields: { heading: 'New' }, photos: { photo: { url: 'https://unexpected.example/photo.png', alt: 'New' } },
  });
  assert.equal(page.field.textContent, 'Original');
  assert.equal(page.photo.src, 'original.png');
  assert.equal(page.errors.length, 1);
});

test('preview reports invalid data visibly', async () => {
  const page = await load({ fields: {}, photos: {} }, true);
  assert.equal(page.errors.length, 1);
  assert.match(page.alerts[0].textContent, /Preview unavailable/);
});

test('web preview uses and removes private draft data, including signed photos', async () => {
  const url = 'https://pjnvzwmvngbeoxrorucv.supabase.co/storage/v1/object/sign/scalewise-homepage-drafts/photo.png?token=short';
  const page = await load({ fields: { heading: 'Draft' }, photos: { photo: { url, alt: 'Draft photo' } } }, false, true);
  assert.equal(page.field.textContent, 'Draft');
  assert.equal(page.photo.src, url);
  assert.equal(page.storage.size, 0);
  assert.match(page.alerts[0].textContent, /PRIVATE PREVIEW/);
  assert.deepEqual(page.errors, []);
});

test('web preview fails visibly when private data is missing', async () => {
  const page = await load(null, false, true);
  assert.equal(page.field.textContent, 'Original');
  assert.equal(page.errors.length, 1);
  assert.match(page.alerts[0].textContent, /Preview unavailable/);
});

test('published crew controls original cards and renders new cards as text', async () => {
  const url = 'https://pjnvzwmvngbeoxrorucv.supabase.co/storage/v1/object/public/scalewise-homepage-public/photo.png';
  const page = await load({
    fields: { heading: 'New' }, photos: { photo: { url: null, alt: 'Photo' } },
    crew: { originals: [true, false], additions: [{ name: '<b>New</b>', description: 'the snake', photo: { url, alt: 'Snake' } }] },
  });
  assert.equal(page.originalCrew[1].hidden, true);
  assert.equal(page.additions[0].children[1].textContent, '<b>New</b> the snake');
  assert.equal(page.additions[0].children[0].src, url);
  assert.deepEqual(page.errors, []);
});

test('invalid crew photo prevents all homepage changes', async () => {
  const page = await load({
    fields: { heading: 'New' }, photos: { photo: { url: null, alt: 'Photo' } },
    crew: { originals: [true, true], additions: [{ name: 'New', description: 'the snake', photo: { url: 'https://unexpected.example/x', alt: 'Snake' } }] },
  });

  assert.equal(page.field.textContent, 'Original');
  assert.equal(page.additions.length, 0);
  assert.equal(page.errors.length, 1);
});

test('published crew passes grid, timing and extra photos to the renderer', async () => {
  const url = 'https://pjnvzwmvngbeoxrorucv.supabase.co/storage/v1/object/public/scalewise-homepage-public/photo.png';
  const page = await load({
    fields: { heading: 'New' }, photos: { photo: { url: null, alt: 'Photo' } },
    crew: { originals: [true, true], layout: 'carousel', columns: 4, rotation_seconds: 12, carousel_seconds: 9,
      original_photos: [[{ url, alt: 'Extra' }], []],
      additions: [{ name: 'New', description: 'the snake', photo: { url, alt: 'Snake' }, extra_photos: [{ url, alt: 'More' }] }] },
  });

  assert.equal(page.styles['--crew-columns'], 4);
  assert.equal(page.window.scalewiseCrewLayout, 'carousel');
  assert.equal(page.window.scalewiseCrewColumns, 4);
  assert.equal(page.window.scalewiseCrewCarouselSeconds, 9);
  assert.equal(page.window.scalewiseCrewRotationSeconds, 12);
  assert.equal(page.additions[0].children[0].scalewiseExtraPhotos[0].alt, 'More');
  assert.deepEqual(page.errors, []);
});

test('unified crew replaces all original cards and supports removal, hiding, and local photos', async () => {
  const base = { fields: { heading: 'New' }, photos: { photo: { url: null, alt: 'Photo' } } };
  const animal = { name: 'Renamed', description: 'the gecko', visible: false,
    photo: { url: 'images/round-about/Animal 1/photo.png', alt: 'Gecko' } };
  const page = await load({ ...base, crew: { animals: [animal] } });
  assert.equal(page.cleared, true);
  assert.equal(page.additions.length, 1);
  assert.equal(page.additions[0].hidden, true);
  assert.equal(page.additions[0].children[1].textContent, 'Renamed the gecko');
  assert.deepEqual(page.errors, []);
  const empty = await load({ ...base, crew: { animals: [] } });
  assert.equal(empty.cleared, true);
  assert.equal(empty.additions.length, 0);
  const invalid = await load({ ...base, crew: { animals: [{ ...animal, photo: { url: '../photo.png', alt: 'Bad' } }] } });
  assert.equal(invalid.cleared, false);
  assert.equal(invalid.errors.length, 1);
});

test('published crew is exposed without requiring hardcoded homepage cards', async () => {
  const base = { fields: { heading: 'New' }, photos: { photo: { url: null, alt: 'Photo' } } };
  const animals = [
    { name: 'One', description: 'the first', visible: true,
      photo: { url: 'images/round-about/Animal 1/one.png', alt: 'One' } },
    { name: 'Hidden', description: 'the hidden', visible: false,
      photo: { url: 'images/round-about/Animal 2/hidden.png', alt: 'Hidden' } },
    { name: 'Three', description: 'the third', visible: true,
      photo: { url: 'images/round-about/Animal 3/three.png', alt: 'Three' } },
  ];
  const page = await load({ ...base, crew: { animals } }, false, false, false);

  assert.deepEqual(page.errors, []);
  assert.deepEqual(page.window.scalewiseCrewAnimals.map(animal => animal.name), [
    'One the first',
    'Three the third',
  ]);
});

test('published species cards add and hide cards including coming soon', async () => {
  const base = { fields: { heading: 'New' }, photos: { photo: { url: null, alt: 'Photo' } } };
  const additions = [];
  let cleared = false;
  const speciesGrid = {
    replaceChildren() { cleared = true; additions.length = 0; },
    append(card) { additions.push(card); },
  };
  const page = await load({
    ...base,
    species: [
      { heading: 'Snake', text: 'First', visible: true },
      { heading: 'More Animals Coming Soon!', text: 'Later', visible: false },
      { heading: 'Tortoise', text: 'Third', visible: true },
    ],
  }, false, false, false, speciesGrid);
  assert.deepEqual(page.errors, []);
  assert.equal(cleared, true);
  assert.deepEqual(additions.map(card => card.children[0].textContent), ['Snake', 'Tortoise']);
});
