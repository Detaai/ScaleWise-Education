const test = require('node:test');
const assert = require('node:assert/strict');
const model = require('../js/page-model.js');

function fake(html, options = {}) {
  return {
    tagName: (options.tag || 'p').toUpperCase(),
    innerHTML: html,
    textContent: html.replace(/<[^>]*>/g, ''),
    closest: () => (options.excluded ? {} : null),
    querySelector: () => (options.nested ? {} : null),
  };
}

function page(...elements) {
  return { querySelectorAll: () => elements };
}

test('bold and links are edited as plain text and rendered back to the same markup', () => {
  const html = 'Each talk lasts <strong>60 minutes</strong>. Email <a href="mailto:a@b.org">us</a> &amp; ask.';
  const text = model.toMarkdown(html);
  assert.equal(text, 'Each talk lasts **60 minutes**. Email [us](mailto:a@b.org) & ask.');
  assert.equal(model.fromMarkdown(text), html);
});

test('source line wrapping does not turn into line breaks', () => {
  assert.equal(model.toMarkdown('\n    Hands-on\n    reptile   education\n  '), 'Hands-on reptile education');
  assert.equal(model.toMarkdown('One<br>Two'), 'One\nTwo');
  assert.equal(model.fromMarkdown('One\nTwo'), 'One<br>Two');
});

test('markup that plain text cannot represent falls back to raw HTML mode', () => {
  assert.equal(model.toMarkdown('<span class="x">Hi</span>'), null);
  assert.equal(model.toMarkdown('Typed ** stars'), null);
  assert.equal(model.toMarkdown('<a href="a.html" class="btn">Go</a>'), null);
  const [entry] = model.collect(page(fake('<span class="x">Hi</span>')));
  assert.equal(entry.mode, 'html');
  assert.equal(entry.value, '<span class="x">Hi</span>');
});

test('typed text can never add scripts, images, handlers or unsafe links', () => {
  const rendered = model.fromMarkdown('<img src=x onerror=alert(1)> [bad](javascript:alert(1)) [ok](contact.html)');
  assert.ok(!rendered.includes('<img'));
  assert.ok(!rendered.includes('href="javascript'));
  assert.ok(rendered.includes('bad'));
  assert.ok(rendered.includes('<a href="contact.html">ok</a>'));
  assert.equal(
    model.sanitize('<b onclick="x()">a</b><script>y()</script><img src=z><a href="javascript:x" class="q w">l</a>'),
    '<b>a</b>y()<a class="q w">l</a>',
  );
});

test('only plain text blocks are editable, never forms or elements holding other elements', () => {
  const entries = model.collect(page(
    fake('Keep'), fake('Hidden', { excluded: true }), fake('Wrapper', { tag: 'li', nested: true }),
    fake('<img src="a.png">Caption'), fake('   '), fake('Also keep', { tag: 'h2' }),
  ));
  assert.deepEqual(entries.map(entry => entry.value), ['Keep', 'Also keep']);
  assert.deepEqual(entries.map(entry => entry.label), ['Text 1', 'Heading 1']);
});

test('fields are grouped under the heading they follow', () => {
  const entries = model.collect(page(
    fake('Welcome note'), fake('Our Programs', { tag: 'h1' }), fake('Intro'), fake('One', { tag: 'h3' }),
    fake('Pricing', { tag: 'h2' }), fake('$125', { tag: 'td' }), fake('$150', { tag: 'td' }),
  ));
  assert.deepEqual(entries.map(entry => entry.groupLabel), [
    'Top of page', 'Our Programs', 'Our Programs', 'Our Programs', 'Pricing', 'Pricing', 'Pricing',
  ]);
  assert.deepEqual(entries.map(entry => entry.label), [
    'Text 1', 'Page title 1', 'Text 1', 'Heading 1', 'Heading 1', 'Table cell 1', 'Table cell 2',
  ]);
});

test('applying edits changes only the edited element and ignores stale changes', () => {
  const first = fake('First');
  const second = fake('Second');
  const entries = model.collect(page(first, second));
  const content = model.buildContent(entries, { 0: 'First', 1: 'Second **new**' });
  assert.deepEqual(JSON.parse(content).edits.map(edit => edit.i), [1]);
  assert.equal(model.apply(page(first, second), content), 1);
  assert.equal(first.innerHTML, 'First');
  assert.equal(second.innerHTML, 'Second <strong>new</strong>');

  const changed = fake('Reworded by the developer');
  assert.equal(model.apply(page(changed), content), 0);
  assert.equal(changed.innerHTML, 'Reworded by the developer');
});

test('an edit still finds its text when elements are added before it', () => {
  const entries = model.collect(page(fake('Alpha'), fake('Beta')));
  const content = model.buildContent(entries, { 1: 'Beta changed' });
  const shifted = [fake('Brand new'), fake('Alpha'), fake('Beta')];
  assert.equal(model.apply(page(...shifted), content), 1);
  assert.equal(shifted[2].innerHTML, 'Beta changed');
  assert.equal(shifted[0].innerHTML, 'Brand new');
});

test('old raw-HTML drafts and malformed content are ignored instead of replacing the page', () => {
  const element = fake('Original');
  for (const content of ['<section>Old editor HTML</section>', '{"version":2,"edits":[]}', '{"version":1}', 'null']) {
    assert.equal(model.parseContent(content), null);
    assert.equal(model.apply(page(element), content), 0);
  }
  assert.equal(element.innerHTML, 'Original');
  const edits = model.parseContent(JSON.stringify({ version: 1, edits: [
    { i: 0, h: 'x', m: 'md', v: 'ok' }, { i: -1, h: 'x', m: 'md', v: 'bad' },
    { i: 0, h: 'x', m: 'script', v: 'bad' }, { i: 0, h: 'x', m: 'md', v: 'a'.repeat(model.MAX_LENGTH + 1) },
  ] })).edits;
  assert.equal(edits.length, 1);
});
