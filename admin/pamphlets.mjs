const DRAFTS = 'scalewise-pamphlet-drafts';
const PUBLIC = 'scalewise-pamphlet-public';
const KEY = /^[0-9a-f-]{36}\.pdf$/i;
const ORIGINALS = new Set([
  'documents/ball-python-care-guide.pdf',
  'documents/King%20snake%20Care%20guide%20(1).pdf',
  'documents/gopher-snake-care-guide.pdf',
  'documents/Chuckwalla%20Care%20guide.pdf',
  'documents/kingsnake-care-guide.pdf',
]);

export function validPamphletUrl(url, projectUrl) {
  if (ORIGINALS.has(url)) return true;
  try {
    const parsed = new URL(url);
    const prefix = '/storage/v1/object/public/' + PUBLIC + '/';
    return parsed.origin === projectUrl && parsed.pathname.startsWith(prefix) &&
      KEY.test(parsed.pathname.slice(prefix.length)) && !parsed.search && !parsed.hash;
  } catch {
    return false;
  }
}

export function createPamphlets(client, projectUrl) {
  const drafts = client.storage.from(DRAFTS);
  const publishedFiles = client.storage.from(PUBLIC);
  async function rows(table) {
    const { data, error } = await client.from(table).select('*').order('position');
    if (error) throw error;
    if (!Array.isArray(data)) throw new Error('Could not load pamphlets.');
    return data;
  }
  async function write(table, value) {
    const { error } = await client.from(table).upsert(value, { onConflict: 'id' });
    if (error) throw error;
  }
  return {
    async list() {
      const [items, publicItems] = await Promise.all([rows('scalewise_pamphlets'), rows('scalewise_pamphlets_published')]);
      return items.map(item => {
        const published = publicItems.find(row => row.id === item.id);
        if (!item.id || !item.title || (item.draft_key && !KEY.test(item.draft_key)) ||
            (item.original_path && !ORIGINALS.has(item.original_path)) ||
            (published && !validPamphletUrl(published.url, projectUrl))) {
          throw new Error('A pamphlet record is invalid. Check its settings in Supabase.');
        }
        return { ...item, published };
      });
    },
    async upload(item, file) {
      if (!file || file.size < 5 || file.size > 50 * 1024 * 1024 ||
          new TextDecoder().decode(await file.slice(0, 5).arrayBuffer()) !== '%PDF-') {
        throw new Error('Choose a valid PDF up to 50 MB.');
      }
      const key = crypto.randomUUID() + '.pdf';
      const { error } = await drafts.upload(key, file, { contentType: 'application/pdf', upsert: false });
      if (error) throw error;
      try {
        const { published, ...record } = item;
        await write('scalewise_pamphlets', { ...record, draft_key: key });
      } catch (error) {
        const cleanup = await drafts.remove([key]);
        if (cleanup.error) console.error('Could not remove the unlinked PDF upload:', cleanup.error);
        throw error;
      }
      if (item.draft_key) {
        const result = await drafts.remove([item.draft_key]);
        if (result.error) throw new Error('The new PDF was saved, but the old private PDF could not be deleted: ' + result.error.message);
      }
    },
    async add(title, file) {
      title = title.trim();
      if (!title || title.length > 200) throw new Error('Enter a title of 1–200 characters.');
      const item = { id: crypto.randomUUID(), title, draft_key: null, original_path: null, position: 100 };
      await this.upload(item, file);
    },
    async download(item) {
      if (item.draft_key) {
        const { data, error } = await drafts.download(item.draft_key);
        if (error) throw error;
        if (!data) throw new Error('Could not download the draft PDF.');
        return data;
      }
      if (!item.original_path) throw new Error('This pamphlet has no PDF.');
      const response = await fetch('../' + item.original_path);
      if (!response.ok) throw new Error('Could not download the original PDF.');
      return response.blob();
    },
    async publish(item, visible) {
      let url = item.original_path;
      if (item.draft_key) {
        const file = await this.download(item);
        const { error } = await publishedFiles.upload(item.draft_key, file, { contentType: 'application/pdf', upsert: true });
        if (error) throw error;
        url = publishedFiles.getPublicUrl(item.draft_key).data.publicUrl;
      }
      if (!validPamphletUrl(url, projectUrl)) throw new Error('This pamphlet has no valid PDF to publish.');
      await write('scalewise_pamphlets_published', { id: item.id, title: item.title, url, visible, position: item.position });
    },
    async remove(item) {
      let result;
      if (item.published) {
        result = await client.from('scalewise_pamphlets_published').delete().eq('id', item.id).select('id').maybeSingle();
        if (result.error) throw result.error;
        if (!result.data) throw new Error('The public link was not removed. Reload the guides and try again.');
      }
      result = await client.from('scalewise_pamphlets').delete().eq('id', item.id).select('id').maybeSingle();
      if (result.error) throw new Error('The public link was removed, but the pamphlet could not be deleted: ' + result.error.message);
      if (!result.data) throw new Error('The pamphlet was not deleted. Reload the guides and try again.');
      if (item.published && !ORIGINALS.has(item.published.url)) {
        const key = new URL(item.published.url).pathname.split('/').pop();
        result = await publishedFiles.remove([key]);
        if (result.error) throw new Error('The guide was removed, but its published PDF could not be deleted: ' + result.error.message);
      }
      if (item.draft_key) {
        result = await drafts.remove([item.draft_key]);
        if (result.error) throw new Error('The pamphlet was removed, but its private PDF could not be deleted: ' + result.error.message);
      }
    },
  };
}
