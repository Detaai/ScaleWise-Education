const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const script = fs.readFileSync(path.join(__dirname, '..', 'js', 'crew-carousel.js'), 'utf8');

async function load({ layout = 'carousel', hidden = [], reducedMotion = false, columns = 1, width = 1200, seconds } = {}) {
  const cards = [0, 1, 2].map(index => ({ hidden: hidden.includes(index), style: {} }));
  const buttons = [];
  const events = {};
  let timer;
  let delay;
  const parent = { matches: () => false, contains: () => false };
  const grid = {
    classList: { add() {} }, parentElement: parent,
    querySelectorAll: () => cards,
    insertAdjacentElement() {},
  };
  const document = {
    hidden: false,
    querySelector: () => grid,
    createElement(tag) {
      const element = { setAttribute() {}, append() {}, addEventListener(name, callback) { this[name] = callback; } };
      if (tag === 'button') buttons.push(element);
      return element;
    },
  };
  grid.contains = target => cards.includes(target);
  vm.runInNewContext(script, {
    document,
    window: {
      scalewiseCrewLayout: layout, scalewiseCrewColumns: columns,
      scalewiseCrewCarouselSeconds: seconds,
      matchMedia: query => ({ matches: query.includes('reduced-motion') ? reducedMotion : width <= Number(query.match(/\d+/)[0]) }),
      addEventListener: (name, callback) => { events[name] = callback; },
    },
    setInterval(callback, ms) { timer = callback; delay = ms; },
    console,
  });
  await new Promise(resolve => setImmediate(resolve));
  return { cards, buttons, timer, delay, document, events, parent };
}

test('roundabout moves automatically and supports manual and pause controls', async () => {
  const page = await load();
  assert.equal(page.delay, 5000);
  assert.deepEqual(page.cards.map(card => card.hidden), [false, true, true]);
  page.timer();
  assert.deepEqual(page.cards.map(card => card.hidden), [true, false, true]);
  page.buttons[0].click();
  assert.deepEqual(page.cards.map(card => card.hidden), [false, true, true]);
  page.buttons[2].click();
  page.timer();
  assert.equal(page.cards[0].hidden, false);
  page.buttons[1].click();
  assert.equal(page.cards[1].hidden, false);
  page.buttons[2].click();
  page.document.hidden = true;
  page.timer();
  assert.equal(page.cards[1].hidden, false);
});

test('roundabout stays locked when fewer than two animals are visible', async () => {
  for (const hidden of [[0, 1], [0, 1, 2]]) {
    const page = await load({ hidden });
    assert.equal(page.timer, undefined);
    assert.equal(page.buttons.length, 0);
    assert.deepEqual(page.cards.map(card => card.hidden), [0, 1, 2].map(index => hidden.includes(index)));
  }
});

test('two live animals use the carousel instead of assuming a fixed minimum', async () => {
  const page = await load({ hidden: [2] });
  assert.equal(page.delay, 5000);
  assert.equal(page.buttons.length, 3);
  assert.deepEqual(page.cards.map(card => card.hidden), [false, true, true]);
  page.timer();
  assert.deepEqual(page.cards.map(card => card.hidden), [true, false, true]);
});

test('roundabout timer is editable and zero keeps manual controls without automatic movement', async () => {
  const timed = await load({ seconds: 9 });
  assert.equal(timed.delay, 9000);
  timed.timer();
  assert.equal(timed.cards[1].hidden, false);
  const off = await load({ seconds: 0 });
  assert.equal(off.timer, undefined);
  assert.equal(off.buttons[2].hidden, true);
  off.buttons[1].click();
  assert.equal(off.cards[1].hidden, false);
});

test('hover and focused navigation do not silently stop automatic rotation', async () => {
  const page = await load();
  page.parent.matches = () => true;
  page.parent.contains = () => true;
  page.document.activeElement = page.buttons[1];
  page.timer();
  assert.equal(page.cards[1].hidden, false);
  page.timer();
  assert.equal(page.cards[2].hidden, false);
  page.document.activeElement = page.cards[2];
  page.timer();
  assert.equal(page.cards[2].hidden, false);
});

test('roundabout shows the selected number of animals and wraps in order', async () => {
  const page = await load({ columns: 2 });
  assert.deepEqual(page.cards.map(card => card.hidden), [false, false, true]);
  page.buttons[1].click();
  assert.deepEqual(page.cards.map(card => card.hidden), [true, false, false]);
  page.buttons[1].click();
  assert.deepEqual(page.cards.map(card => card.hidden), [false, true, false]);
  assert.equal(page.cards[2].style.order, 0);
  assert.equal(page.cards[0].style.order, 1);
  const phone = await load({ columns: 4, width: 400 });
  assert.deepEqual(phone.cards.map(card => card.hidden), [false, true, true]);
});

test('roundabout respects reduced motion and grid leaves all cards unchanged', async () => {
  const reduced = await load({ reducedMotion: true });
  reduced.timer();
  assert.deepEqual(reduced.cards.map(card => card.hidden), [false, true, true]);
  reduced.buttons[1].click();
  assert.equal(reduced.cards[1].hidden, false);
  const grid = await load({ layout: 'grid' });
  assert.equal(grid.timer, undefined);
  assert.deepEqual(grid.cards.map(card => card.hidden), [false, false, false]);
});
