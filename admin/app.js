import { createClient } from '@supabase/supabase-js';
import { readHomepage, initialDraft, validateDraft, inspectPhoto } from './home-model.mjs';
import { createRecordsStorage } from './records-storage.mjs';

const PROJECT_URL = 'https://pjnvzwmvngbeoxrorucv.supabase.co';
const PUBLISHABLE_KEY = 'sb_publishable_-oXkVL8n3FeA-YVqmU6_ug_hCNzs1Q3';
const client = createClient(PROJECT_URL, PUBLISHABLE_KEY, { auth: { storage: sessionStorage } });
const login = document.getElementById('login');
const workspace = document.getElementById('workspace');
const loginForm = document.getElementById('login-form');
const editor = document.getElementById('editor');
const status = document.getElementById('status');
const signout = document.getElementById('signout');
const preview = document.getElementById('preview');
const publish = document.getElementById('publish');
const files = createRecordsStorage(client);
const adminHome = document.getElementById('admin-home');
const homeEditor = document.getElementById('home-editor');
const menuPanel = document.getElementById('menu-settings');
const menuForm = document.getElementById('menu-form');
const menuPages = document.getElementById('menu-pages');
const menuStatus = document.getElementById('menu-status');
const menuSave = document.getElementById('menu-save');
const storagePanel = document.getElementById('file-storage');
const uploadForm = document.getElementById('file-upload');
const fileList = document.getElementById('file-list');
const fileStatus = document.getElementById('file-status');
let source;
let draft;
let saved = false;
let menuLoaded = false;

const menuOptions = [
  ['index.html', 'Home'], ['about.html', 'About Us'], ['programs.html', 'Programs'],
  ['species.html', 'Species'], ['conservation.html', 'Conservation'], ['animal-care.html', 'Animal Care'],
  ['adoption.html', 'Adoptions'], ['faq.html', 'FAQ'],
  ['reviews.html', 'Reviews'], ['safety.html', 'Safety & Policies'], ['contact.html', 'Book a Program'],
];

function message(text, isError = false) {
  status.textContent = text;
  status.classList.toggle('error', isError);
}

function fail(error) {
  console.error('Website admin:', error);
  message(error.message || 'An unexpected error occurred.', true);
}

function busy(value) {
  document.querySelectorAll('button').forEach(button => { button.disabled = value; });
  preview.disabled = value || !saved;
  publish.disabled = value || !saved;
  menuSave.disabled = value || !menuLoaded;
}

function element(tag, text, className) {
  const result = document.createElement(tag);
  if (text !== undefined) result.textContent = text;
  if (className) result.className = className;
  return result;
}

function groupLabel(key) {
  const prefix = key.split('_')[0];
  return ({
    hero: 'Hero', value: 'Our values', difference: 'Introduction', card: 'Features',
    conservation: 'Conservation', animals: 'Animal introduction', species: 'Species cards',
    crew: 'Meet the crew', cta: 'Booking section',
  })[prefix] || 'Homepage';
}

function renderEditor() {
  const groups = document.getElementById('field-groups');
  const photoFields = document.getElementById('photo-fields');
  groups.replaceChildren();
  photoFields.replaceChildren();
  const sections = new Map();
  Object.entries(source.fields).forEach(([key, field]) => {
    const group = groupLabel(key);
    if (!sections.has(group)) {
      const details = element('details', undefined, 'panel');
      details.append(element('summary', group));
      const container = element('div', undefined, 'fields');
      details.append(container);
      groups.append(details);
      sections.set(group, container);
    }
    const label = element('label', field.label);
    const input = element('textarea');
    input.name = 'field_' + key;
    input.value = draft.fields[key];
    input.rows = field.value.length > 120 ? 4 : 2;
    input.maxLength = 5000;
    input.required = true;
    label.append(input);
    sections.get(group).append(label);
  });
  Object.entries(source.photos).forEach(([key, photo]) => {
    const card = element('div', undefined, 'photo-card');
    card.append(element('h3', photo.label));
    card.append(element('p', draft.photos[key].key ? 'Custom photo in saved draft.' : 'Using the original website photo.'));
    const uploadLabel = element('label', 'Replacement photo');
    const input = element('input');
    input.type = 'file'; input.name = 'photo_' + key; input.accept = 'image/jpeg,image/png,image/webp';
    uploadLabel.append(input); card.append(uploadLabel);
    const alt = element('input');
    alt.name = 'alt_' + key; alt.value = draft.photos[key].alt; alt.maxLength = 300; alt.required = true;
    if (photo.background) {
      alt.type = 'hidden';
      card.append(alt);
    } else {
      const altLabel = element('label', 'Photo description (alt text)');
      altLabel.append(alt); card.append(altLabel);
    }
    if (draft.photos[key].key) {
      const resetLabel = element('label', undefined, 'checkbox');
      const reset = element('input'); reset.type = 'checkbox'; reset.name = 'reset_' + key;
      resetLabel.append(reset, document.createTextNode('Restore original photo'));
      card.append(resetLabel);
    }
    photoFields.append(card);
  });
  busy(false);
}

async function getDraft() {
  const { data, error } = await client.from('scalewise_homepage_draft').select('content').eq('id', 1).maybeSingle();
  if (error) throw error;
  return data ? validateDraft(data.content, source) : null;
}

async function openWorkspace(session) {
  const membership = await client.from('scalewise_admins').select('user_id').eq('user_id', session.user.id).maybeSingle();
  if (membership.error) throw membership.error;
  if (!membership.data) {
    const { error } = await client.auth.signOut();
    if (error) throw error;
    throw new Error('This account is not approved as a ScaleWise administrator.');
  }
  const response = await fetch('../index.html', { cache: 'no-store' });
  if (!response.ok) throw new Error('Could not load the homepage editing fields.');
  source = readHomepage(new DOMParser().parseFromString(await response.text(), 'text/html'));
  const existing = await getDraft();
  draft = existing || initialDraft(source);
  saved = Boolean(existing);
  renderEditor();
  login.hidden = true; workspace.hidden = false; signout.hidden = false;
  showSection();
  message(saved ? 'Saved draft loaded. Changes are not published until you select Publish.' : 'Save your first draft to enable preview and publishing.');
}

loginForm.addEventListener('submit', async event => {
  event.preventDefault();
  busy(true); message('Signing in…');
  try {
    const data = new FormData(loginForm);
    const result = await client.auth.signInWithPassword({ email: data.get('email').trim(), password: data.get('password') });
    if (result.error) throw result.error;
    await openWorkspace(result.data.session);
  } catch (error) {
    fail(error);
  } finally {
    loginForm.elements.password.value = '';
    busy(false);
  }
});

signout.addEventListener('click', async () => {
  busy(true);
  try {
    const { error } = await client.auth.signOut();
    if (error) throw error;
    draft = undefined; source = undefined; saved = false;
    menuLoaded = false; menuPages.replaceChildren(); menuStatus.textContent = '';
    fileList.replaceChildren(); uploadForm.reset(); fileStatus.textContent = '';
    history.replaceState(null, '', location.pathname + location.search);
    showSection();
    workspace.hidden = true; signout.hidden = true; login.hidden = false;
    message('Signed out.');
  } catch (error) { fail(error); }
  finally { busy(false); }
});

function fileMessage(text, isError = false) {
  fileStatus.textContent = text;
  fileStatus.classList.toggle('error', isError);
}

function fileFail(error) {
  console.error('Private file storage:', error);
  fileMessage(error.message || 'An unexpected storage error occurred.', true);
}

async function refreshFiles() {
  const entries = await files.list();
  fileList.replaceChildren();
  if (!entries.length) {
    fileList.append(element('p', 'No private files uploaded yet.'));
    return;
  }
  entries.forEach(file => {
    const row = element('div', undefined, 'file-row');
    const info = element('div');
    info.append(element('strong', file.name));
    if (Number.isFinite(file.size)) info.append(element('small', (file.size / 1024 / 1024).toFixed(2) + ' MB'));
    const actions = element('div', undefined, 'actions');
    for (const [action, label] of [['view', 'View'], ['download', 'Download'], ['rename', 'Rename'], ['delete', 'Delete']]) {
      const button = element('button', label, 'button quiet');
      button.type = 'button';
      button.addEventListener('click', () => handleFile(action, file));
      actions.append(button);
    }
    row.append(info, actions); fileList.append(row);
  });
}

async function loadFiles() {
  busy(true); fileMessage('Loading private files…');
  try { await refreshFiles(); fileMessage('Private files loaded.'); }
  catch (error) { fileFail(error); }
  finally { busy(false); }
}

function showSection() {
  const section = location.hash;
  adminHome.hidden = ['#home-editor', '#menu-settings', '#file-storage'].includes(section);
  homeEditor.hidden = section !== '#home-editor';
  menuPanel.hidden = section !== '#menu-settings';
  storagePanel.hidden = section !== '#file-storage';
  if (!workspace.hidden && !menuPanel.hidden && !menuLoaded) loadMenu();
  if (!workspace.hidden && !storagePanel.hidden) loadFiles();
}

window.addEventListener('hashchange', showSection);
showSection();

function menuMessage(text, isError = false) {
  menuStatus.textContent = text;
  menuStatus.classList.toggle('error', isError);
}

function validateMenu(data) {
  const allowed = new Set(menuOptions.map(([path]) => path));
  if (!data || !Array.isArray(data.hidden_pages) ||
      data.hidden_pages.some(path => typeof path !== 'string' || !allowed.has(path))) {
    throw new Error('Menu settings are invalid. They were not changed.');
  }
  return data.hidden_pages;
}

async function loadMenu() {
  menuLoaded = false;
  busy(true); menuMessage('Loading menu settings…');
  try {
    const { data, error } = await client.from('scalewise_menu_settings').select('hidden_pages').eq('id', 1).maybeSingle();
    if (error) throw error;
    const hidden = validateMenu(data);
    menuPages.replaceChildren();
    for (const [path, name] of menuOptions) {
      const label = element('label');
      const checkbox = element('input');
      checkbox.type = 'checkbox'; checkbox.name = path; checkbox.checked = !hidden.includes(path);
      label.append(checkbox, document.createTextNode(name));
      menuPages.append(label);
    }
    menuLoaded = true;
    menuMessage('Checked pages appear in the menu.');
  } catch (error) {
    console.error('Menu settings:', error);
    menuMessage(error.message || 'Could not load menu settings.', true);
  } finally { busy(false); }
}

document.getElementById('menu-reload').addEventListener('click', loadMenu);
menuForm.addEventListener('submit', async event => {
  event.preventDefault();
  if (!menuLoaded) { menuMessage('Load menu settings before saving.', true); return; }
  const hidden = Array.from(menuPages.querySelectorAll('input')).filter(input => !input.checked).map(input => input.name);
  busy(true); menuMessage('Saving menu…');
  try {
    const { data, error } = await client.from('scalewise_menu_settings')
      .update({ hidden_pages: hidden }).eq('id', 1).select('hidden_pages').maybeSingle();
    if (error) throw error;
    validateMenu(data);
    menuMessage('Menu saved. Visitors will see the change when they load a page.');
  } catch (error) {
    console.error('Menu settings:', error);
    menuMessage(error.message || 'Could not save menu settings.', true);
  } finally { busy(false); }
});

document.getElementById('file-refresh').addEventListener('click', loadFiles);
uploadForm.addEventListener('submit', async event => {
  event.preventDefault();
  busy(true); fileMessage('Uploading file…');
  try {
    await files.upload(uploadForm.elements.file.files[0]);
    uploadForm.reset();
    await refreshFiles();
    fileMessage('File uploaded privately.');
  } catch (error) { fileFail(error); }
  finally { busy(false); }
});

async function handleFile(action, file) {
  let newName;
  let popup;
  const types = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', pdf: 'application/pdf' };
  const type = types[file.name.split('.').pop().toLowerCase()];
  if (action === 'rename') {
    newName = window.prompt('New file name:', file.name);
    if (newName === null) return;
  } else if (action === 'delete' && !window.confirm('Permanently delete "' + file.name + '"?')) {
    return;
  } else if (action === 'view') {
    if (!type) { fileMessage('Preview is available for JPEG, PNG, GIF, WebP, and PDF files. Download other files to view them.', true); return; }
    popup = window.open('about:blank', '_blank');
    if (!popup) { fileMessage('Allow pop-ups to view this file.', true); return; }
  }
  busy(true); fileMessage('Working…');
  try {
    if (action === 'rename') {
      await files.rename(file.key, newName);
      await refreshFiles();
      fileMessage('File renamed.');
    } else if (action === 'delete') {
      await files.remove(file.key);
      await refreshFiles();
      fileMessage('File deleted.');
    } else {
      const data = await files.download(file.key);
      const url = URL.createObjectURL(new Blob([data], { type: action === 'view' ? type : 'application/octet-stream' }));
      if (popup) {
        popup.opener = null;
        popup.location.href = url;
      } else {
        const link = document.createElement('a');
        link.href = url; link.download = file.name; link.click();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
      }
      fileMessage(action === 'view' ? 'File opened in a new tab.' : 'Download started.');
    }
  } catch (error) {
    if (popup) popup.close();
    fileFail(error);
  } finally { busy(false); }
}

editor.addEventListener('invalid', event => {
  const section = event.target.closest('details');
  if (section) section.open = true;
}, true);

editor.addEventListener('submit', async event => {
  event.preventDefault();
  busy(true); message('Saving private draft…');
  try {
    const form = new FormData(editor);
    const updated = { fields: {}, photos: {} };
    const uploads = [];
    for (const key of Object.keys(source.fields)) updated.fields[key] = form.get('field_' + key);
    for (const key of Object.keys(source.photos)) {
      const reset = form.has('reset_' + key);
      const file = form.get('photo_' + key);
      if (reset && file && file.name) throw new Error('Choose either a replacement or the original photo, not both.');
      updated.photos[key] = { key: reset ? null : draft.photos[key].key, alt: form.get('alt_' + key) };
      if (file && file.name) uploads.push({ key, file, info: await inspectPhoto(file) });
    }
    validateDraft(updated, source);
    for (const upload of uploads) {
      const { error } = await client.storage.from('scalewise-homepage-drafts')
        .upload(upload.info.key, upload.file, { contentType: upload.info.mime });
      if (error) throw error;
      updated.photos[upload.key].key = upload.info.key;
    }
    const result = await client.from('scalewise_homepage_draft').upsert({ id: 1, content: updated }, { onConflict: 'id' });
    if (result.error) throw result.error;
    draft = updated; saved = true; renderEditor();
    message('Draft saved privately. It is not live yet.');
  } catch (error) { fail(error); }
  finally { busy(false); }
});

async function savedDraft() {
  const current = await getDraft();
  if (!current) throw new Error('Save a draft before previewing or publishing.');
  return current;
}

preview.addEventListener('click', async () => {
  const popup = window.open('about:blank', '_blank');
  if (!popup) { message('Allow pop-ups to open the preview.', true); return; }
  busy(true); message('Preparing private preview…');
  try {
    const current = await savedDraft();
    const content = { fields: current.fields, photos: {} };
    for (const [key, photo] of Object.entries(current.photos)) {
      let url = null;
      if (photo.key) {
        const result = await client.storage.from('scalewise-homepage-drafts').createSignedUrl(photo.key, 300);
        if (result.error) throw result.error;
        url = result.data.signedUrl;
      }
      content.photos[key] = { url, alt: photo.alt };
    }
    popup.sessionStorage.clear();
    popup.sessionStorage.setItem('scalewise-home-preview', JSON.stringify(content));
    popup.opener = null;
    popup.location.href = new URL('../index.html?admin-preview=1', window.location.href).href;
    message('Opened the saved draft preview. Photo links expire after five minutes.');
  } catch (error) { popup.close(); fail(error); }
  finally { busy(false); }
});

publish.addEventListener('click', async () => {
  if (!window.confirm('Publish the last saved homepage draft for everyone to see?')) return;
  busy(true); message('Publishing saved draft…');
  try {
    const current = await savedDraft();
    const content = { fields: current.fields, photos: {} };
    for (const [key, photo] of Object.entries(current.photos)) {
      let url = null;
      if (photo.key) {
        const download = await client.storage.from('scalewise-homepage-drafts').download(photo.key);
        if (download.error) throw download.error;
        const mime = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }[photo.key.split('.').pop()];
        const upload = await client.storage.from('scalewise-homepage-public')
          .upload(photo.key, download.data, { contentType: mime, upsert: true });
        if (upload.error) throw upload.error;
        url = client.storage.from('scalewise-homepage-public').getPublicUrl(photo.key).data.publicUrl;
      }
      content.photos[key] = { url, alt: photo.alt };
    }
    const result = await client.from('scalewise_homepage_published').upsert({ id: 1, content }, { onConflict: 'id' });
    if (result.error) throw result.error;
    message('The saved homepage draft is published.');
  } catch (error) { fail(error); }
  finally { busy(false); }
});

(async () => {
  try {
    const { data, error } = await client.auth.getSession();
    if (error) throw error;
    if (data.session) await openWorkspace(data.session);
    else login.hidden = false;
  } catch (error) { login.hidden = false; fail(error); }
})();
