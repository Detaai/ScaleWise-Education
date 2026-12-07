const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const script = fs.readFileSync(path.join(__dirname, '..', 'js', 'homepage-content.js'), 'utf8');

async function load(content, preview = false, webPreview = false) {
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
  const originalCrew = [{ hidden: false }, { hidden: false }];
  const additions = [];
  const grid = { querySelectorAll: () => originalCrew, append: card => additions.push(card) };
  const storage = new Map(webPreview && content ? [['scalewise-home-preview', JSON.stringify(content)]] : []);
  const window = {
    location: { href: 'https://example.com/', origin: 'https://example.com', search: webPreview ? '?admin-preview=1' : '' },
    sessionStorage: { getItem: key => storage.get(key), removeItem: key => storage.delete(key) },
  };
  const document = {
    body: { hasAttribute: () => preview, prepend: element => alerts.push(element) },
    querySelectorAll: selector => selector === '[data-home-field]' ? [field] : [photo],
    querySelector: selector => selector === '.test-crew-grid' ? grid : null,
    createElement: () => ({ setAttribute() {}, style: {}, append(...children) { this.children = children; } }),
  };
  vm.runInNewContext(script, {
    window, document, URL, console: { error: (...args) => errors.push(args) },
    fetch: async () => ({ ok: true, json: async () => preview ? content : [{ content }] }),
  });
  await window.scalewiseHomepageReady;
  return { field, photo, errors, alerts, storage, originalCrew, additions };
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
