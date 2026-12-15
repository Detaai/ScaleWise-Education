const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const script = fs.readFileSync(path.join(__dirname, '..', 'js', 'care-guides.js'), 'utf8')
  .replace(/^import .*;\s*/, '');

async function load(guides, failure = false) {
  const { validPamphletUrl } = await import('../admin/pamphlets.mjs');
  const alerts = [];
  function node() {
    return {
      children: [], dataset: {}, setAttribute() {},
      append(...children) { this.children.push(...children); },
      querySelector(selector) {
        if (selector === 'h3') return this.children[0];
        if (selector === 'a') return this.children[this.children.length - 1].children[0];
      },
    };
  }
  const old = node();
  old.dataset.guideId = 'ball-python';
  old.children = [node(), node(), { children: [node()] }];
  const container = {
    children: [old],
    replaceChildren(...cards) { this.children = cards; },
    before(alert) { alerts.push(alert); },
  };
  vm.runInNewContext(script, {
    validPamphletUrl,
    document: { getElementById: () => container, createElement: node },
    fetch: async () => ({ ok: !failure, status: 500, json: async () => guides }),
    console: { error() {} },
  });
  await new Promise(resolve => setImmediate(resolve));
  return { container, alerts };
}

test('only visible published care guides appear, including added guides', async () => {
  const guides = [
    { id: 'ball-python', title: 'Updated python', url: 'documents/ball-python-care-guide.pdf', visible: true },
    { id: 'hidden', title: 'Hidden', url: 'documents/kingsnake-care-guide.pdf', visible: false },
    { id: 'new', title: 'New guide', url: 'documents/Chuckwalla%20Care%20guide.pdf', visible: true },
  ];
  const { container, alerts } = await load(guides);
  assert.equal(container.children.length, 2);
  assert.equal(container.children[0].querySelector('a').textContent, 'Download Updated python');
  assert.equal(container.children[1].querySelector('a').href, guides[2].url);
  assert.equal(alerts.length, 0);
});

test('failed or invalid public data does not restore hidden original links', async () => {
  for (const [guides, failure] of [[[], true], [[{ id: 'x', title: 'X', url: 'https://evil.example/x.pdf', visible: true }], false]]) {
    const { container, alerts } = await load(guides, failure);
    assert.equal(container.children.length, 0);
    assert.match(alerts[0].textContent, /temporarily unavailable/);
  }
});
