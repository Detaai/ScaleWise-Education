const test = require('node:test');
const assert = require('node:assert/strict');

const source = {
  fields: { heading: { value: 'Original' } },
  photos: { hero: { alt: 'Hero' } },
};

test('homepage drafts preserve defaults and reject invalid fields or photo keys', async () => {
  const { initialDraft, validateDraft } = await import('../admin/home-model.mjs');
  const draft = initialDraft(source);
  assert.equal(validateDraft(draft, source), draft);
  assert.throws(() => validateDraft({ ...draft, fields: { heading: '  ' } }, source), /text field/);
  assert.throws(() => validateDraft({ ...draft, fields: { other: 'Text' } }, source), /text field/);
  assert.throws(() => validateDraft({ ...draft, photos: { hero: { key: '../photo.jpg', alt: 'Hero' } } }, source), /photo information/);
  assert.doesNotThrow(() => validateDraft({ ...draft, photos: { hero: { key: 'a'.repeat(40) + '.jpg', alt: 'Hero' } } }, source));
});

test('crew drafts accept existing and new animals and reject missing photos', async () => {
  const { initialDraft, validateDraft } = await import('../admin/home-model.mjs');
  const draft = initialDraft(source);
  draft.crew = {
    originals: [true, false],
    additions: [{ name: 'New animal', description: 'the snake', photo: { key: 'a'.repeat(40) + '.jpg', alt: 'A snake' } }],
  };
  assert.doesNotThrow(() => validateDraft(draft, source));
  assert.throws(() => validateDraft({ ...draft, crew: { ...draft.crew, originals: [true] } }, source), /crew/);
  draft.crew.additions[0].photo.key = '../bad.jpg';
  assert.throws(() => validateDraft(draft, source), /crew animal/);
});
