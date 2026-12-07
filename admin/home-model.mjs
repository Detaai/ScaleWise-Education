const has = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
const photoKey = /^[0-9a-f]{40}\.(jpg|png|webp)$/;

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
    photos[key] = { label, background, alt: background ? 'Decorative background' : element.getAttribute('alt') };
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
        (photo.key !== null && (typeof photo.key !== 'string' || !photoKey.test(photo.key)))) {
      throw new Error('The saved homepage photo information is invalid.');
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
