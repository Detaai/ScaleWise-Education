const BUCKET = 'scalewise-private-record-files';
const MAX_FILE_BYTES = 50 * 1024 * 1024;
const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });

function encodedName(name) {
  const trimmed = name.trim();
  const bytes = encoder.encode(trimmed);
  if (!trimmed || bytes.length > 150 || /[\/\\\x00-\x1f\x7f]/.test(trimmed)) {
    throw new Error('File names must be 1–150 UTF-8 bytes and cannot contain slashes or control characters.');
  }
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}

function nameFromKey(key) {
  const match = /^([0-9a-f-]{36})--((?:[0-9a-f]{2})+)$/i.exec(key);
  if (!match) throw new Error('Storage contains an unsupported file name. Manage it in the Supabase dashboard.');
  try {
    return decoder.decode(Uint8Array.from(match[2].match(/../g), hex => parseInt(hex, 16)));
  } catch (error) {
    throw new Error('Storage contains an invalid file name.', { cause: error });
  }
}

export function createRecordsStorage(client) {
  const bucket = client.storage.from(BUCKET);
  return {
    async list() {
      const entries = [];
      for (let offset = 0; ; offset += 100) {
        const { data, error } = await bucket.list('', { limit: 100, offset, sortBy: { column: 'name', order: 'asc' } });
        if (error) throw error;
        if (!Array.isArray(data)) throw new Error('Could not read the file list.');
        for (const file of data) {
          if (!file.id) throw new Error('Storage contains a folder. Manage folders in the Supabase dashboard.');
          entries.push({ key: file.name, name: nameFromKey(file.name), size: file.metadata?.size });
        }
        if (data.length < 100) return entries;
      }
    },
    async upload(file) {
      if (!file || file.size < 1 || file.size > MAX_FILE_BYTES) {
        throw new Error('Choose a file between 1 byte and 50 MB.');
      }
      const key = crypto.randomUUID() + '--' + encodedName(file.name);
      const { error } = await bucket.upload(key, file, { contentType: 'application/octet-stream', upsert: false });
      if (error) throw error;
    },
    async download(key) {
      const { data, error } = await bucket.download(key);
      if (error) throw error;
      if (!data) throw new Error('The file could not be downloaded.');
      return data;
    },
    async rename(key, name) {
      nameFromKey(key);
      const newKey = key.slice(0, 36) + '--' + encodedName(name);
      if (newKey === key) return;
      const { error } = await bucket.move(key, newKey);
      if (error) throw error;
    },
    async remove(key) {
      const { data, error } = await bucket.remove([key]);
      if (error) throw error;
      if (!data || !data.length) throw new Error('The file was not deleted; it may already be missing.');
    },
  };
}
