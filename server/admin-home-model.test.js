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

test('legacy species cards migrate to an editable list and visibility is validated', async () => {
  const { initialDraft, editableSpecies, validateDraft } = await import('../admin/home-model.mjs');
  const speciesSource = {
    ...source,
    fields: {
      ...source.fields,
      species_1_heading: { value: 'Snake' }, species_1_text: { value: 'First' },
      species_2_heading: { value: 'Lizard' }, species_2_text: { value: 'Second' },
      species_3_heading: { value: 'More Animals Coming Soon!' }, species_3_text: { value: 'More later' },
    },
  };
  const draft = initialDraft(speciesSource);
  const species = editableSpecies(draft);
  assert.equal(species.length, 3);
  assert.equal(species[2].visible, true);
  species[2].visible = false;
  species.push({ heading: 'Tortoise', text: 'Another animal', visible: true });
  draft.species = species;
  assert.doesNotThrow(() => validateDraft(draft, speciesSource));
  assert.throws(() => validateDraft({ ...draft, species: [{ ...species[0], visible: undefined }] }, speciesSource), /visibility/);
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

test('crew photo collections and layout validate their boundaries', async () => {
  const { initialDraft, validateDraft } = await import('../admin/home-model.mjs');
  const draft = initialDraft(source);
  const photo = { key: 'b'.repeat(40) + '.png', alt: 'A photo' };
  draft.crew = { originals: [true, true], additions: [], original_photos: [[photo], []], columns: 4, rotation_seconds: 7 };
  assert.doesNotThrow(() => validateDraft(draft, source));
  assert.throws(() => validateDraft({ ...draft, crew: { ...draft.crew, columns: 5 } }, source), /layout/);
  assert.doesNotThrow(() => validateDraft({ ...draft, crew: { ...draft.crew, layout: 'carousel' } }, source));
  assert.throws(() => validateDraft({ ...draft, crew: { ...draft.crew, layout: 'invalid' } }, source), /layout/);
  assert.throws(() => validateDraft({ ...draft, crew: { ...draft.crew, rotation_seconds: 0.1 } }, source), /timing/);
  for (const carousel_seconds of [0, 9, 2147483]) {
    assert.doesNotThrow(() => validateDraft({ ...draft, crew: { ...draft.crew, carousel_seconds } }, source));
  }
  for (const carousel_seconds of [-1, 0.1, 2147484, '9']) {
    assert.throws(() => validateDraft({ ...draft, crew: { ...draft.crew, carousel_seconds } }, source), /timing/);
  }
  assert.throws(() => validateDraft({ ...draft, crew: { ...draft.crew, original_photos: [[{ ...photo, key: '../bad' }], []] } }, source), /photos/);
});

test('legacy crew migrates to one editable list without losing photos, edits, or visibility', async () => {
  const { initialDraft, editableCrew, validateDraft } = await import('../admin/home-model.mjs');
  const fullSource = {
    fields: { crew_1_name: { value: 'Charlie' }, crew_1_description: { value: 'the python' },
      crew_2_name: { value: 'Mystery' }, crew_2_description: { value: 'the snake' } },
    photos: { crew_1: { alt: 'Python', path: 'images/round-about/Animal 1/first.png' },
      crew_2: { alt: 'Snake', path: 'images/round-about/Animal 2/first.png' } },
  };
  const manifest = { animals: { one: [fullSource.photos.crew_1.path],
    two: [fullSource.photos.crew_2.path, 'images/round-about/Animal 2/second.png'] } };
  const draft = initialDraft(fullSource);
  draft.fields.crew_1_name = 'Renamed';
  const uploaded = { key: 'a'.repeat(40) + '.jpg', alt: 'Uploaded' };
  draft.crew = { originals: [false, true], additions: [{ name: 'New', description: 'the gecko', photo: uploaded }],
    original_photos: [[uploaded], []], columns: 3, rotation_seconds: 7 };
  const crew = editableCrew(draft, fullSource, manifest);
  assert.equal(crew.animals.length, 3);
  assert.equal(crew.animals[0].name, 'Renamed');
  assert.equal(crew.animals[0].visible, false);
  assert.deepEqual(crew.animals[0].extra_photos, [uploaded]);
  assert.equal(crew.animals[1].extra_photos[0].path, manifest.animals.two[1]);
  assert.equal(crew.animals[2].visible, true);
  assert.equal(crew.rotation_seconds, 7);
  assert.doesNotThrow(() => validateDraft({ ...draft, crew }, fullSource));
  crew.animals.splice(0, 2);
  assert.equal(editableCrew({ ...draft, crew }, fullSource, manifest).animals.length, 1);
  crew.animals = [];
  assert.doesNotThrow(() => validateDraft({ ...draft, crew }, fullSource));
  assert.deepEqual(editableCrew({ ...draft, crew }, fullSource, manifest).animals, []);
});

test('unified animals validate their photos and visibility regardless of their origin', async () => {
  const { initialDraft, validateDraft } = await import('../admin/home-model.mjs');
  const draft = initialDraft(source);
  const animal = { name: 'Any animal', description: 'the gecko', visible: true,
    photo: { path: 'images/round-about/Animal 1/photo.png', alt: 'Gecko' } };
  draft.crew = { animals: [animal] };
  assert.doesNotThrow(() => validateDraft(draft, source));
  for (const path of ['../photo.png', 'images/round-about/Animal 1/../photo.png', 'https://other.example/photo.png']) {
    assert.throws(() => validateDraft({ ...draft, crew: { animals: [{ ...animal, photo: { path, alt: 'Photo' } }] } }, source), /crew animal/);
  }
  assert.throws(() => validateDraft({ ...draft, crew: { animals: [{ ...animal, visible: undefined }] } }, source), /crew animal/);
  assert.throws(() => validateDraft({ ...draft, crew: { animals: [{ ...animal, photo: null }] } }, source), /crew animal/);
  assert.throws(() => validateDraft({ ...draft, crew: { animals: [{ ...animal,
    photo: { key: 'a'.repeat(40) + '.jpg', path: 'https://other.example/photo.png', alt: 'Photo' } }] } }, source), /crew animal/);
});
