const has = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
const photoKey = /^[0-9a-f]{40}\.(jpg|png|webp)$/;

export function isCrewPhotoPath(path) {
  return typeof path === 'string' && !path.includes('..') &&
    /^images\/round-about\/[A-Za-z0-9 _-]+\/[A-Za-z0-9 _.-]+\.(png|jpe?g|webp)$/i.test(path);
}

export function editableCrew(draft, source, manifest) {
  const crew = draft.crew || { originals: [true, true], additions: [] };
  if (crew.animals) return crew;
  const animals = crew.originals.map((visible, index) => {
    const key = 'crew_' + (index + 1);
    const photo = draft.photos[key];
    const path = source.photos[key].path;
    const folder = path.slice(0, path.lastIndexOf('/') + 1);
    const paths = Object.values(manifest.animals).find(paths => paths.some(path => path.startsWith(folder)));
    if (!photo.key && (!paths || !paths.length)) throw new Error('The original crew photos could not be found.');
    const photos = photo.key ? [{ ...photo }] : paths.map(path => ({ path, alt: photo.alt }));
    return {
      name: draft.fields[key + '_name'], description: draft.fields[key + '_description'], visible,
      photo: photos[0], extra_photos: photos.slice(1).concat((crew.original_photos || [[], []])[index]),
    };
  }).concat(crew.additions.map(animal => ({ ...animal, visible: true })));
  const { originals, additions, original_photos, ...settings } = crew;
  return { ...settings, animals };
}

export function editableSpecies(draft) {
  if (Array.isArray(draft.species)) return draft.species;
  return [1, 2, 3].map(index => ({
    heading: draft.fields['species_' + index + '_heading'],
    text: draft.fields['species_' + index + '_text'],
    visible: true,
  }));
}

export function readHomepage(document) {
  const fields = Object.create(null);
  const photos = Object.create(null);
  document.querySelectorAll('[data-home-field]').forEach(element => {
    const key = element.getAttribute('data-home-field');
    const label = element.getAttribute('data-home-label');
    if (!/^[a-z][a-z0-9_]*$/.test(key) || !label || has(fields, key)) {
      throw new Error('The homepage has an invalid or duplicate text field.');
    }
    fields[key] = { label, value: element.textContent };
  });
  document.querySelectorAll('[data-home-photo]').forEach(element => {
    const key = element.getAttribute('data-home-photo');
    const label = element.getAttribute('data-home-label');
    const background = element.hasAttribute('data-home-background');
    if (!/^[a-z][a-z0-9_]*$/.test(key) || !label || has(photos, key) ||
        (!background && element.tagName !== 'IMG')) {
      throw new Error('The homepage has an invalid or duplicate photo field.');
    }
    photos[key] = { label, background, alt: background ? 'Decorative background' : element.getAttribute('alt'),
      path: background ? null : decodeURI(element.getAttribute('src')) };
  });
  if (!Object.keys(fields).length || !Object.keys(photos).length) {
    throw new Error('The homepage is missing its editing fields.');
  }
  return { fields, photos };
}

export function initialDraft(source) {
  return {
    fields: Object.fromEntries(Object.entries(source.fields).map(([key, item]) => [key, item.value])),
    photos: Object.fromEntries(Object.entries(source.photos).map(([key, item]) => [key, { key: null, alt: item.alt }])),
  };
}

export function validateDraft(draft, source) {
  if (!draft || typeof draft !== 'object' || !draft.fields || !draft.photos ||
      Object.keys(draft.fields).length !== Object.keys(source.fields).length ||
      Object.keys(draft.photos).length !== Object.keys(source.photos).length) {
    throw new Error('The saved draft does not match the current homepage.');
  }
  for (const key of Object.keys(source.fields)) {
    const value = draft.fields[key];
    if (!has(draft.fields, key) || typeof value !== 'string' || !value.trim() || value.length > 5000) {
      throw new Error('Every homepage text field must contain 1–5000 characters.');
    }
  }
  for (const key of Object.keys(source.photos)) {
    const photo = draft.photos[key];
    if (!has(draft.photos, key) || !photo || typeof photo.alt !== 'string' ||
        !photo.alt.trim() || photo.alt.length > 300 ||
        photo.path !== undefined ||
        (photo.key !== null && (typeof photo.key !== 'string' || !photoKey.test(photo.key)))) {
      throw new Error('The saved homepage photo information is invalid.');
    }
  }
  if (draft.species !== undefined) {
    if (!Array.isArray(draft.species) || draft.species.length > 50) {
      throw new Error('The saved species card information is invalid.');
    }
    for (const card of draft.species) {
      if (!card || typeof card.heading !== 'string' || !card.heading.trim() || card.heading.length > 200 ||
          typeof card.text !== 'string' || !card.text.trim() || card.text.length > 1000 ||
          typeof card.visible !== 'boolean') {
        throw new Error('Each species card needs a heading, description, and visibility setting.');
      }
    }
  }
  if (draft.crew !== undefined) {
    const unified = draft.crew && has(draft.crew, 'animals');
    if (!draft.crew || (unified ? !Array.isArray(draft.crew.animals) :
        (!Array.isArray(draft.crew.originals) || draft.crew.originals.length !== 2 ||
        draft.crew.originals.some(value => typeof value !== 'boolean') ||
        !Array.isArray(draft.crew.additions)))) {
      throw new Error('The saved crew information is invalid.');
    }
    if ((draft.crew.layout !== undefined && !['grid', 'carousel'].includes(draft.crew.layout)) ||
        (draft.crew.columns !== undefined && (!Number.isInteger(draft.crew.columns) || draft.crew.columns < 1 || draft.crew.columns > 4)) ||
        (draft.crew.carousel_seconds !== undefined && (!Number.isInteger(draft.crew.carousel_seconds) || draft.crew.carousel_seconds < 0 || draft.crew.carousel_seconds > 2147483)) ||
        (draft.crew.rotation_seconds !== undefined && (!Number.isInteger(draft.crew.rotation_seconds) || draft.crew.rotation_seconds < 0 || draft.crew.rotation_seconds > 2147483))) {
      throw new Error('The saved crew layout or rotation timing is invalid.');
    }
    const validExtraPhotos = photos => Array.isArray(photos) && photos.every(photo =>
      photo && typeof photo.alt === 'string' && photo.alt.trim() && photo.alt.length <= 300 &&
      ((typeof photo.key === 'string' && photoKey.test(photo.key) && photo.path === undefined) ||
        (unified && isCrewPhotoPath(photo.path) && photo.key === undefined)));
    if (draft.crew.original_photos !== undefined &&
        (!Array.isArray(draft.crew.original_photos) || draft.crew.original_photos.length !== 2 ||
         !draft.crew.original_photos.every(validExtraPhotos))) {
      throw new Error('The saved crew photos are invalid.');
    }
    for (const animal of unified ? draft.crew.animals : draft.crew.additions) {
      if (!animal || typeof animal.name !== 'string' || !animal.name.trim() || animal.name.length > 200 ||
          typeof animal.description !== 'string' || !animal.description.trim() || animal.description.length > 300 ||
          (unified && typeof animal.visible !== 'boolean') || !validExtraPhotos([animal.photo]) ||
          (animal.extra_photos !== undefined && !validExtraPhotos(animal.extra_photos))) {
        throw new Error('Each crew animal needs a name, short label, and valid photo.');
      }
    }
  }
  return draft;
}

export async function inspectPhoto(file) {
  if (!file || file.size < 1 || file.size > 10 * 1024 * 1024) {
    throw new Error('Each photo must be between 1 byte and 10 MB.');
  }
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  let extension;
  let mime;
  if (bytes.length >= 8 && [137, 80, 78, 71, 13, 10, 26, 10].every((v, i) => bytes[i] === v)) {
    extension = 'png'; mime = 'image/png';
  } else if (bytes.length >= 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) {
    extension = 'jpg'; mime = 'image/jpeg';
  } else if (bytes.length >= 12 && String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' &&
             String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP') {
    extension = 'webp'; mime = 'image/webp';
  } else {
    throw new Error('Choose a valid JPEG, PNG, or WebP photo.');
  }
  let image;
  try {
    image = await createImageBitmap(file);
  } catch (error) {
    throw new Error('The photo could not be decoded. Choose a valid image.', { cause: error });
  }
  const pixels = image.width * image.height;
  image.close();
  if (pixels > 40_000_000) throw new Error('Photos must be at most 40 megapixels.');
  const random = new Uint8Array(20);
  crypto.getRandomValues(random);
  return { key: Array.from(random, value => value.toString(16).padStart(2, '0')).join('') + '.' + extension, mime };
}
