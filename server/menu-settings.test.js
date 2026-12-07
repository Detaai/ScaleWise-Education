const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const script = fs.readFileSync(path.join(__dirname, '..', 'js', 'script.js'), 'utf8');

function setup(responses) {
  const items = ['index.html', 'about.html', 'adoption.html'].map(href => ({
    href,
    item: { hidden: false },
    getAttribute() { return this.href; },
    closest() { return this.item; },
    classList: { add() {} },
  }));
  const notices = [];
  const callbacks = {};
  const links = {
    querySelectorAll: () => items,
    parentNode: { appendChild: notice => notices.push(notice) },
  };
  const document = {
    addEventListener(_name, callback) { callback(); },
    querySelector: selector => selector === '.nav-links' ? links : null,
    querySelectorAll: () => items,
    getElementById: id => id === 'menu-settings-error' ? notices[0] : null,
    createElement: () => ({
      setAttribute() {},
      remove() { notices.shift(); },
    }),
  };
  const window = {
    location: { pathname: '/index.html' },
    addEventListener(name, callback) { callbacks[name] = callback; },
  };
  const errors = [];
  vm.runInNewContext(script, {
    window, document, console: { error: (...args) => errors.push(args) },
    fetch: async () => {
      const response = responses.shift();
      if (response instanceof Error) throw response;
      return { ok: true, json: async () => response };
    },
  });
  return { window, items, notices, errors, callbacks };
}

test('menu settings hide matching links and refresh on cached page return', async () => {
  const page = setup([[{ hidden_pages: ['about.html'] }], [{ hidden_pages: ['adoption.html'] }]]);
  await page.window.scalewiseMenuReady;
  assert.deepEqual(page.items.map(item => item.item.hidden), [false, true, false]);
  page.callbacks.pageshow({ persisted: true });
  await page.window.scalewiseMenuReady;
  assert.deepEqual(page.items.map(item => item.item.hidden), [false, false, true]);
});

test('menu errors are visible and clear after a successful reload', async () => {
  const page = setup([new Error('Offline'), [{ hidden_pages: [] }]]);
  await page.window.scalewiseMenuReady;
  assert.equal(page.errors.length, 1);
  assert.match(page.notices[0].textContent, /unavailable/);
  page.callbacks.pageshow({ persisted: true });
  await page.window.scalewiseMenuReady;
  assert.equal(page.notices.length, 0);
});

test('invalid menu settings do not hide links', async () => {
  const page = setup([[{ hidden_pages: [123] }]]);
  await page.window.scalewiseMenuReady;
  assert.deepEqual(page.items.map(item => item.item.hidden), [false, false, false]);
  assert.equal(page.errors.length, 1);
});

test('Adoptions starts hidden and can be shown across the site menu', async () => {
  const files = ['index.html', 'about.html', 'programs.html', 'species.html',
    'conservation.html', 'animal-care.html', 'adoption.html', 'faq.html',
    'reviews.html', 'safety.html', 'contact.html', 'gallery.html', 'legal.html', 'test-home.html'];
  for (const file of files) {
    const html = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
    const menu = html.match(/<ul class="nav-links">([\s\S]*?)<\/ul>/);
    assert.ok(menu, `${file} has a navigation menu`);
    assert.match(menu[1], /<li hidden><a href="adoption\.html"(?: class="active")?>Adoptions<\/a><\/li>/, file);
  }
  const page = setup([[{ hidden_pages: ['adoption.html'] }], [{ hidden_pages: [] }]]);
  await page.window.scalewiseMenuReady;
  assert.equal(page.items[2].item.hidden, true);
  page.callbacks.pageshow({ persisted: true });
  await page.window.scalewiseMenuReady;
  assert.equal(page.items[2].item.hidden, false);
});
