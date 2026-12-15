const test = require('node:test');
const assert = require('node:assert/strict');
const { File } = require('node:buffer');

function fakeClient() {
  const tables = { scalewise_pamphlets: [], scalewise_pamphlets_published: [] };
  const objects = new Map();
  return {
    tables, objects,
    from(table) {
      return {
        select() { return { order: async () => ({ data: tables[table], error: null }) }; },
        async upsert(value) {
          if (table === 'scalewise_pamphlets' && 'published' in value) throw Error('Unexpected published column');
          tables[table] = tables[table].filter(row => row.id !== value.id).concat(value);
          return { error: null };
        },
        delete() {
          return { eq: (_, id) => ({ select: () => ({ maybeSingle: async () => {
            const exists = tables[table].some(row => row.id === id);
            tables[table] = tables[table].filter(row => row.id !== id);
            return { data: exists ? { id } : null, error: null };
          } }) }) };
        },
      };
    },
    storage: {
      from(bucket) {
        return {
          async upload(key, file) { objects.set(bucket + '/' + key, file); return { error: null }; },
          async download(key) { return { data: objects.get(bucket + '/' + key), error: null }; },
          async remove(keys) { keys.forEach(key => objects.delete(bucket + '/' + key)); return { error: null }; },
          getPublicUrl(key) { return { data: { publicUrl: 'https://example.com/storage/v1/object/public/' + bucket + '/' + key } }; },
        };
      },
    },
  };
}

test('PDF uploads are private until published; visibility and deletion update public records', async () => {
  const { createPamphlets } = await import('../admin/pamphlets.mjs');
  const client = fakeClient();
  const store = createPamphlets(client, 'https://example.com');
  await assert.rejects(() => store.add('Bad', new File(['not a PDF'], 'bad.pdf')), /valid PDF/);
  await store.add('New guide', new File(['%PDF-1.7'], 'new.pdf'));
  let [item] = await store.list();
  assert.equal(item.published, undefined);
  assert.equal(client.tables.scalewise_pamphlets_published.length, 0);
  await store.publish(item, false);
  [item] = await store.list();
  assert.equal(item.published.visible, false);
  assert.match(item.published.url, /scalewise-pamphlet-public/);
  await store.upload(item, new File(['%PDF-1.5'], 'replacement.pdf'));
  const [updated] = await store.list();
  assert.notEqual(updated.draft_key, item.draft_key);
  assert.equal(client.objects.has('scalewise-pamphlet-drafts/' + item.draft_key), false);
  assert.equal(updated.published.url, item.published.url);
  await store.publish(updated, true);
  const [visible] = await store.list();
  assert.equal(visible.published.visible, true);
  assert.notEqual(visible.published.url, item.published.url);
  await store.remove(visible);
  assert.equal((await store.list()).length, 0);
  assert.equal(client.tables.scalewise_pamphlets_published.length, 0);
  assert.equal(client.objects.has('scalewise-pamphlet-drafts/' + visible.draft_key), false);
  assert.equal(client.objects.has('scalewise-pamphlet-public/' + visible.draft_key), false);
});

test('pamphlet URLs only accept original guides and expected public storage objects', async () => {
  const { validPamphletUrl } = await import('../admin/pamphlets.mjs');
  assert.equal(validPamphletUrl('documents/ball-python-care-guide.pdf', 'https://example.com'), true);
  assert.equal(validPamphletUrl('https://evil.example/x.pdf', 'https://example.com'), false);
  assert.equal(validPamphletUrl('documents/../private.pdf', 'https://example.com'), false);
  assert.equal(validPamphletUrl('https://example.com/storage/v1/object/public/scalewise-pamphlet-public/../../x.pdf', 'https://example.com'), false);
});
