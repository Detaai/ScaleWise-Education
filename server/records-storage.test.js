const test = require('node:test');
const assert = require('node:assert/strict');

async function setup(bucket) {
  const { createRecordsStorage } = await import('../admin/records-storage.mjs');
  return createRecordsStorage({ storage: { from: () => bucket } });
}

test('uploads preserve Unicode names, and rename preserves the object identity', async () => {
  let uploaded;
  let moved;
  const bucket = {
    async upload(key, file, options) { uploaded = { key, file, options }; return { error: null }; },
    async list() { return { data: [{ id: 'object', name: uploaded.key, metadata: { size: 3 } }], error: null }; },
    async move(from, to) { moved = { from, to }; return { error: null }; },
  };
  const storage = await setup(bucket);
  await storage.upload(new File(['abc'], 'Éclair.pdf', { type: 'application/pdf' }));
  assert.equal(uploaded.options.contentType, 'application/octet-stream');
  assert.equal(uploaded.options.upsert, false);
  const [file] = await storage.list();
  assert.equal(file.name, 'Éclair.pdf');
  await storage.rename(file.key, 'New name.pdf');
  assert.equal(moved.from, uploaded.key);
  assert.equal(moved.to.slice(0, 36), uploaded.key.slice(0, 36));
});

test('storage listing paginates and surfaces unexpected folder entries', async () => {
  const key = '12345678-1234-1234-1234-123456789012--61';
  const offsets = [];
  const storage = await setup({
    async list(_path, options) {
      offsets.push(options.offset);
      return { data: options.offset ? [{ id: 'last', name: key }] : Array.from({ length: 100 }, () => ({ id: 'file', name: key })) };
    },
  });
  assert.equal((await storage.list()).length, 101);
  assert.deepEqual(offsets, [0, 100]);
  const invalid = await setup({ async list() { return { data: [{ id: null, name: 'folder' }] }; } });
  await assert.rejects(invalid.list(), /folder/);
});

test('invalid file names, sizes and storage errors are reported', async () => {
  const storage = await setup({
    async upload() { throw new Error('Unexpected upload'); },
    async remove() { return { data: [], error: null }; },
    async download() { return { error: new Error('Access denied') }; },
  });
  await assert.rejects(storage.upload(new File([], 'empty.txt')), /50 MB/);
  await assert.rejects(storage.upload(new File(['x'], 'bad/name.txt')), /File names/);
  await assert.rejects(storage.upload({ name: 'large.txt', size: 50 * 1024 * 1024 + 1 }), /50 MB/);
  await assert.rejects(storage.remove('missing'), /not deleted/);
  await assert.rejects(storage.download('private'), /Access denied/);
});
