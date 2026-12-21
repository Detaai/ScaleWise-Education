import { createClient } from '@supabase/supabase-js';
import { readHomepage, initialDraft, validateDraft, inspectPhoto, editableCrew, editableSpecies } from './home-model.mjs';
import { createRecordsStorage } from './records-storage.mjs';
import { createPamphlets } from './pamphlets.mjs';
import PageModel from '../js/page-model.js';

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
const pamphlets = createPamphlets(client, PROJECT_URL);
const adminHome = document.getElementById('admin-home');
const homeEditor = document.getElementById('home-editor');
const crewControls = document.getElementById('crew-controls');
const crewAdditions = document.getElementById('crew-additions');
const speciesControls = document.getElementById('species-controls');
const speciesCards = document.getElementById('species-cards');
const menuPanel = document.getElementById('menu-settings');
const menuForm = document.getElementById('menu-form');
const menuPages = document.getElementById('menu-pages');
const menuStatus = document.getElementById('menu-status');
const menuSave = document.getElementById('menu-save');
const storagePanel = document.getElementById('file-storage');
const uploadForm = document.getElementById('file-upload');
const fileList = document.getElementById('file-list');
const fileStatus = document.getElementById('file-status');
const pamphletPanel = document.getElementById('pamphlets');
const pamphletList = document.getElementById('pamphlet-list');
const pamphletStatus = document.getElementById('pamphlet-status');
const pamphletAdd = document.getElementById('pamphlet-add');
const pageTabs = document.getElementById('page-tabs');
const pageEditor = document.getElementById('page-editor');
const pageEditorTitle = document.getElementById('page-editor-title');
const pageForm = document.getElementById('page-form');
const pageFields = document.getElementById('page-fields');
const pageSave = document.getElementById('page-save');
const pagePreview = document.getElementById('page-preview');
const pagePublish = document.getElementById('page-publish');
const pageReset = document.getElementById('page-reset');
let source;
let draft;
let crewManifest;
let saved = false;
let dirty = false;
let menuLoaded = false;
let pageState = null;

const menuOptions = [
  ['index.html', 'Home'], ['about.html', 'About Us'], ['programs.html', 'Programs'],
  ['species.html', 'Species'], ['conservation.html', 'Conservation'], ['animal-care.html', 'Animal Care'],
  ['adoption.html', 'Adoptions'], ['faq.html', 'FAQ'],
  ['reviews.html', 'Reviews'], ['safety.html', 'Safety & Policies'], ['contact.html', 'Book a Program'],
];

const pageOptions = [
  ['about', 'about.html', 'About Us'],
  ['programs', 'programs.html', 'Programs'],
  ['species', 'species.html', 'Species'],
  ['conservation', 'conservation.html', 'Conservation'],
  ['animal-care', 'animal-care.html', 'Animal Care'],
  ['adoption', 'adoption.html', 'Adoptions'],
  ['faq', 'faq.html', 'FAQ'],
  ['reviews', 'reviews.html', 'Reviews'],
  ['safety', 'safety.html', 'Safety & Policies'],
  ['contact', 'contact.html', 'Book a Program'],
  ['gallery', 'gallery.html', 'Gallery'],
  ['legal', 'legal.html', 'Legal'],
];

function message(text, isError = false) {
  status.textContent = text;
  status.classList.toggle('error', isError);
}

function markDirty() {
  if (!dirty) message('You have unsaved changes. Save the draft before previewing or publishing.');
  dirty = true;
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
  updatePageButtons(value);
}

function updatePageButtons(isBusy = false) {
  const ready = Boolean(pageState && pageState.loaded);
  const current = ready && pageState.saved && !pageState.dirty;
  pageSave.disabled = isBusy || !ready;
  pageReset.disabled = isBusy || !ready;
  pagePreview.disabled = isBusy || !current;
  pagePublish.disabled = isBusy || !current;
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
  const crew = editableCrew(draft, source, crewManifest);
  speciesControls.hidden = false;
  speciesCards.replaceChildren();
  editableSpecies(draft).forEach(addSpeciesCard);
  document.getElementById('crew-layout').value = crew.layout || 'grid';
  document.getElementById('crew-columns').value = String(crew.columns === undefined ? 2 : crew.columns);
  document.getElementById('crew-rotation').value = String(crew.rotation_seconds === undefined ? 0 : crew.rotation_seconds);
  document.getElementById('crew-carousel-rotation').value = String(crew.carousel_seconds === undefined ? 5 : crew.carousel_seconds);
  crewAdditions.replaceChildren();
  crew.animals.forEach(addCrewCard);
  const sections = new Map();
  Object.entries(source.fields).forEach(([key, field]) => {
    const group = groupLabel(key);
    if (/^crew_[12]_(name|description)$/.test(key) || /^species_[123]_(heading|text)$/.test(key)) return;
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
    if (/^crew_[12]$/.test(key)) return;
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
  updateCrewLayoutAvailability();
  busy(false);
}

function updateCrewLayoutAvailability() {
  const count = crewAdditions.querySelectorAll('.crew-visible:checked').length;
  const layout = document.getElementById('crew-layout');
  const locked = count < 2;
  layout.querySelector('[value="carousel"]').disabled = locked;
  if (locked) layout.value = 'grid';
  document.getElementById('crew-layout-help').textContent = locked
    ? 'Roundabout is locked. At least 2 animals must be set to show.'
    : 'Roundabout is available for the animals currently set to show.';
}

function addSpeciesCard(species = null) {
  const card = element('div', undefined, 'photo-card');
  const headingLabel = element('label', 'Heading');
  const heading = element('input');
  heading.className = 'species-heading';
  heading.maxLength = 200;
  heading.required = true;
  heading.value = species ? species.heading : '';
  headingLabel.append(heading);
  const textLabel = element('label', 'Description');
  const text = element('textarea');
  text.className = 'species-text';
  text.maxLength = 1000;
  text.required = true;
  text.rows = 4;
  text.value = species ? species.text : '';
  textLabel.append(text);
  const visibleLabel = element('label', undefined, 'checkbox');
  const visible = element('input');
  visible.type = 'checkbox';
  visible.className = 'species-visible';
  visible.checked = species ? species.visible : true;
  visibleLabel.append(visible, document.createTextNode('Show on website'));
  const remove = element('button', 'Remove card', 'button quiet');
  remove.type = 'button';
  remove.addEventListener('click', () => { card.remove(); markDirty(); });
  card.append(headingLabel, textLabel, visibleLabel, remove);
  speciesCards.append(card);
}

document.getElementById('species-add').addEventListener('click', () => {
  addSpeciesCard();
  markDirty();
});

function addCrewPhotos(card, photos) {
  const list = element('div', undefined, 'crew-photo-list');
  for (const photo of photos) {
    const item = element('div', undefined, 'crew-photo-item');
    item.crewPhoto = photo;
    const image = element('img');
    image.alt = photo.alt;
    const altLabel = element('label', 'Photo description');
    const alt = element('input');
    alt.value = photo.alt; alt.required = true; alt.maxLength = 300;
    alt.className = 'crew-photo-alt';
    altLabel.append(alt);
    const remove = element('button', 'Remove photo', 'button quiet');
    remove.type = 'button'; remove.addEventListener('click', () => { item.remove(); card.updateWarning(false); markDirty(); });
    item.append(image, altLabel, remove); list.append(item);
    if (photo.path) image.src = new URL('../' + photo.path, window.location.href).href;
    else previewPhoto(photo).then(photo => { image.src = photo.url; }).catch(fail);
  }
  const label = element('label', 'Add photos');
  const upload = element('input');
  upload.type = 'file'; upload.multiple = true; upload.className = 'crew-extra-upload';
  upload.accept = 'image/jpeg,image/png,image/webp';
  label.append(upload);
  card.append(list, label);
}

function addCrewCard(animal = null) {
  const card = element('div', undefined, 'photo-card');
  const nameLabel = element('label', 'Name');
  const name = element('input');
  name.className = 'crew-name'; name.maxLength = 200; name.required = true;
  name.value = animal ? animal.name : '';
  nameLabel.append(name);
  const descriptionLabel = element('label', 'Short label (for example, the Ball Python)');
  const description = element('input');
  description.className = 'crew-description'; description.maxLength = 300; description.required = true;
  description.value = animal ? animal.description : '';
  descriptionLabel.append(description);
  const visibleLabel = element('label', undefined, 'checkbox');
  const visible = element('input');
  visible.type = 'checkbox'; visible.className = 'crew-visible'; visible.checked = animal ? animal.visible : true;
  visible.addEventListener('change', updateCrewLayoutAvailability);
  visibleLabel.append(visible, document.createTextNode('Show on website'));
  const altLabel = element('label', 'Description for new photos (alt text)');
  const alt = element('input');
  alt.className = 'crew-alt'; alt.maxLength = 300;
  alt.value = animal ? animal.photo.alt : '';
  altLabel.append(alt);
  const remove = element('button', 'Remove animal', 'button quiet');
  remove.type = 'button'; remove.addEventListener('click', () => { card.remove(); updateCrewLayoutAvailability(); markDirty(); });
  const warning = element('p', '', 'error');
  warning.setAttribute('role', 'status');
  warning.setAttribute('aria-live', 'polite');
  warning.hidden = true;
  card.append(nameLabel, descriptionLabel, visibleLabel, warning);
  function updateWarning(show) {
    const missing = [];
    const upload = card.querySelector('.crew-extra-upload');
    const hasPhotos = Boolean(card.querySelector('.crew-photo-item'));
    upload.required = !hasPhotos;
    alt.required = upload.files.length > 0;
    if (!alt.required) alt.setCustomValidity('');
    const fields = [[name, 'name'], [description, 'short label']];
    if (alt.required) fields.push([alt, 'photo description']);
    for (const [input, label] of fields) {
      input.setCustomValidity(input.value && !input.value.trim() ? 'Please enter a value that is not just spaces.' : '');
      if (!input.value.trim()) missing.push(label);
    }
    if (!hasPhotos && !upload.files.length) missing.push('photo');
    for (const input of card.querySelectorAll('.crew-photo-alt')) {
      input.setCustomValidity(!input.value.trim() ? 'Please describe this photo.' : '');
      if (!input.value.trim()) missing.push('photo description');
    }
    if (show) card.dataset.showWarning = 'true';
    warning.textContent = missing.length ? 'Missing: ' + missing.join(', ') + '.' : '';
    warning.hidden = !card.dataset.showWarning || !missing.length;
    return missing.length === 0;
  }
  card.updateWarning = updateWarning;
  card.addEventListener('input', () => updateWarning(false));
  card.addEventListener('change', () => updateWarning(false));
  addCrewPhotos(card, animal ? [animal.photo].concat(animal.extra_photos || []) : []);
  card.append(altLabel, remove);
  crewAdditions.append(card);
  updateWarning(false);
}

document.getElementById('crew-add').addEventListener('click', () => { addCrewCard(); updateCrewLayoutAvailability(); markDirty(); });
editor.addEventListener('input', markDirty);
editor.addEventListener('change', markDirty);

function showCrewWarnings() {
  return Array.from(crewAdditions.children).map(card => card.updateWarning(true)).every(Boolean);
}

document.getElementById('save').addEventListener('click', showCrewWarnings);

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
  const manifestResponse = await fetch('../images/round-about/manifest.json', { cache: 'no-store' });
  if (!manifestResponse.ok) throw new Error('Could not load the crew photos.');
  crewManifest = await manifestResponse.json();
  if (!crewManifest || !crewManifest.animals || typeof crewManifest.animals !== 'object') throw new Error('The crew photo manifest is invalid.');
  const existing = await getDraft();
  draft = existing || initialDraft(source);
  saved = Boolean(existing);
  dirty = false;
  renderEditor();
  renderPageTabs();
  pageTabs.hidden = false;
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
    draft = undefined; source = undefined; saved = false; dirty = false;
    menuLoaded = false; menuPages.replaceChildren(); menuStatus.textContent = '';
    pageState = null; pageFields.replaceChildren();
    pageTabs.hidden = true;
    pageTabs.replaceChildren();
    fileList.replaceChildren(); uploadForm.reset(); fileStatus.textContent = '';
    pamphletList.replaceChildren(); pamphletAdd.reset(); pamphletStatus.textContent = '';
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
  const isPageEditor = section.startsWith('#page-');
  adminHome.hidden = ['#home-editor', '#crew-editor', '#menu-settings', '#file-storage', '#pamphlets'].includes(section) || isPageEditor;
  homeEditor.hidden = section !== '#home-editor' && section !== '#crew-editor';
  pageEditor.hidden = !isPageEditor;
  crewControls.hidden = homeEditor.hidden;
  menuPanel.hidden = section !== '#menu-settings';
  storagePanel.hidden = section !== '#file-storage';
  pamphletPanel.hidden = section !== '#pamphlets';
  for (const tab of pageTabs.querySelectorAll('.page-tab')) {
    tab.classList.toggle('active', tab.hash === section || (tab.hash === '#home-editor' && section === '#crew-editor'));
  }
  if (!workspace.hidden && isPageEditor) openPageEditor(section.slice('#page-'.length));
  if (!workspace.hidden && !menuPanel.hidden && !menuLoaded) loadMenu();
  if (!workspace.hidden && !storagePanel.hidden) loadFiles();
  if (!workspace.hidden && !pamphletPanel.hidden) loadPamphlets();
}

window.addEventListener('hashchange', showSection);
showSection();

function renderPageTabs() {
  pageTabs.replaceChildren();
  const home = element('a', 'Home', 'page-tab');
  home.href = '#home-editor';
  pageTabs.append(home);
  for (const [slug, , label] of pageOptions) {
    const tab = element('a', label, 'page-tab');
    tab.href = `#page-${slug}`;
    pageTabs.append(tab);
  }
}

function pageProblem(error) {
  if (error && error.code === 'PGRST205') {
    return 'Page editing is not set up in Supabase yet. Run the page tables SQL in the Supabase SQL Editor, then reload.';
  }
  return (error && error.message) || 'An unexpected error occurred.';
}

function markPageDirty() {
  if (!pageState.dirty) message('You have unsaved changes. Save the draft before previewing or publishing.');
  pageState.dirty = true;
  updatePageButtons(false);
}

function renderPageFields(values) {
  pageFields.replaceChildren();
  const groups = new Map();
  for (const entry of pageState.entries) {
    if (!groups.has(entry.group)) {
      const details = element('details', undefined, 'panel');
      details.open = groups.size === 0;
      details.append(element('summary', entry.groupLabel));
      const container = element('div', undefined, 'fields');
      details.append(container);
      pageFields.append(details);
      groups.set(entry.group, container);
    }
    const label = element('label', entry.label);
    if (entry.mode === 'html') {
      label.append(element('span', 'Contains special formatting. Keep the HTML tags in place.', 'field-note'));
    }
    const input = element('textarea');
    input.name = 'page_field_' + entry.index;
    input.value = values[entry.index];
    input.maxLength = PageModel.MAX_LENGTH;
    input.rows = Math.min(10, Math.max(1, Math.ceil(input.value.length / 90) + input.value.split('\n').length - 1));
    label.classList.toggle('changed', input.value !== entry.value);
    label.append(input);
    groups.get(entry.group).append(label);
  }
  if (!pageState.entries.length) pageFields.append(element('p', 'This page has no editable text.'));
}

function pageValues() {
  const values = {};
  for (const entry of pageState.entries) {
    values[entry.index] = pageFields.querySelector(`[name="page_field_${entry.index}"]`).value.trim();
  }
  return values;
}

async function openPageEditor(slug) {
  const option = pageOptions.find(([pageSlug]) => pageSlug === slug);
  if (!option || (pageState && pageState.slug === slug)) return;
  const [, file, label] = option;
  const current = { slug, file, label, entries: [], saved: false, dirty: false, loaded: false };
  pageState = current;
  pageEditorTitle.textContent = `Edit ${label}`;
  pageFields.replaceChildren();
  busy(true); message('Loading page…');
  try {
    const response = await fetch(`../${file}`, { cache: 'no-store' });
    if (!response.ok) throw new Error(`Could not load ${file}.`);
    const container = new DOMParser().parseFromString(await response.text(), 'text/html').querySelector('main');
    if (!container) throw new Error(`${file} has no page content to edit.`);
    const entries = PageModel.collect(container);
    const result = await client.from('scalewise_page_draft').select('content').eq('slug', slug).maybeSingle();
    if (pageState !== current) return;
    if (result.error && result.error.code !== 'PGRST205') throw result.error;
    const parsed = result.data ? PageModel.parseContent(result.data.content) : null;
    const matched = parsed ? PageModel.matchEdits(entries, parsed.edits) : {};
    const values = {};
    let used = 0;
    for (const entry of entries) {
      const edit = matched[entry.index];
      const usable = edit && edit.m === entry.mode;
      if (usable) used++;
      values[entry.index] = usable ? edit.v : entry.value;
    }
    current.entries = entries;
    current.saved = Boolean(parsed);
    current.loaded = true;
    renderPageFields(values);
    if (result.error) message(pageProblem(result.error), true);
    else if (parsed && used < parsed.edits.length) message('Some saved changes no longer match this page and were left out. Review the text, then save again.', true);
    else message(parsed ? 'Saved draft loaded. Changes are not live until you select Publish.' : 'Showing the current page text. Save a draft to enable preview and publishing.');
  } catch (error) {
    if (pageState === current) { pageState = null; fail(error); }
  } finally {
    if (pageState === current || pageState === null) busy(false);
  }
}

pageForm.addEventListener('input', event => {
  if (!pageState || !pageState.loaded || !event.target.name) return;
  const entry = pageState.entries[Number(event.target.name.replace('page_field_', ''))];
  event.target.closest('label').classList.toggle('changed', event.target.value.trim() !== entry.value);
  markPageDirty();
});

pageForm.addEventListener('submit', async event => {
  event.preventDefault();
  if (!pageState || !pageState.loaded) return;
  const values = pageValues();
  const blank = pageState.entries.find(entry => !values[entry.index]);
  if (blank) {
    const field = pageFields.querySelector(`[name="page_field_${blank.index}"]`);
    field.closest('details').open = true;
    field.focus();
    message(`${blank.label} in "${blank.groupLabel}" cannot be empty.`, true);
    return;
  }
  const current = pageState;
  busy(true); message('Saving draft…');
  try {
    const result = await client.from('scalewise_page_draft')
      .upsert({ slug: current.slug, content: PageModel.buildContent(current.entries, values) }, { onConflict: 'slug' });
    if (result.error) throw result.error;
    current.saved = true; current.dirty = false;
    message('Draft saved privately. It is not live yet.');
  } catch (error) { message(pageProblem(error), true); }
  finally { busy(false); }
});

async function savedPageContent() {
  const result = await client.from('scalewise_page_draft').select('content').eq('slug', pageState.slug).maybeSingle();
  if (result.error) throw result.error;
  if (!result.data || !PageModel.parseContent(result.data.content)) throw new Error('Save a draft first.');
  return result.data.content;
}

pagePreview.addEventListener('click', async () => {
  const popup = window.open('about:blank', '_blank');
  if (!popup) { message('Allow pop-ups to open the preview.', true); return; }
  busy(true); message('Preparing private preview…');
  try {
    const content = await savedPageContent();
    popup.sessionStorage.clear();
    popup.sessionStorage.setItem('scalewise-page-preview', content);
    popup.opener = null;
    popup.location.href = new URL(`../${pageState.file}?admin-preview=page`, window.location.href).href;
    message('Opened the saved draft preview.');
  } catch (error) { popup.close(); message(pageProblem(error), true); }
  finally { busy(false); }
});

pagePublish.addEventListener('click', async () => {
  if (!window.confirm(`Publish the last saved ${pageState.label} draft for everyone to see?`)) return;
  busy(true); message('Publishing saved draft…');
  try {
    const content = await savedPageContent();
    const result = await client.from('scalewise_page_published')
      .upsert({ slug: pageState.slug, content }, { onConflict: 'slug' });
    if (result.error) throw result.error;
    message('The saved draft is published.');
  } catch (error) { message(pageProblem(error), true); }
  finally { busy(false); }
});

pageReset.addEventListener('click', () => {
  if (!pageState || !pageState.loaded) return;
  if (!window.confirm('Put the original text back in every field? Nothing changes on the website until you save and publish.')) return;
  const values = {};
  for (const entry of pageState.entries) values[entry.index] = entry.value;
  renderPageFields(values);
  markPageDirty();
});

function pamphletMessage(text, isError = false) {
  pamphletStatus.textContent = text;
  pamphletStatus.classList.toggle('error', isError);
}

async function renderPamphlets() {
    const items = await pamphlets.list();
    pamphletList.replaceChildren();
    if (!items.length) pamphletList.append(element('p', 'No guides yet.'));
    for (const item of items) {
      const card = element('div', undefined, 'photo-card');
      card.dataset.pamphletId = item.id;
      card.append(element('h3', item.title));
      card.append(element('p', item.draft_key ? 'An uploaded PDF is saved privately.' : 'Using the original website PDF.'));
      const showLabel = element('label', undefined, 'checkbox');
      const visible = element('input');
      visible.type = 'checkbox'; visible.checked = Boolean(item.published && item.published.visible);
      showLabel.append(visible, document.createTextNode('Show link on Animal Care page'));
      const uploadLabel = element('label', 'Upload replacement PDF');
      const upload = element('input');
      upload.type = 'file'; upload.accept = '.pdf,application/pdf';
      uploadLabel.append(upload);
      const actions = element('div', undefined, 'actions');
      for (const [action, label] of [['download', 'Download'], ['upload', 'Save replacement'], ['publish', 'Publish'], ['delete', 'Delete']]) {
        const button = element('button', label, 'button quiet');
        button.type = 'button';
        button.addEventListener('click', () => handlePamphlet(action, item, upload, visible));
        actions.append(button);
      }
      card.append(showLabel, uploadLabel, actions);
      pamphletList.append(card);
    }
}

async function loadPamphlets() {
  busy(true); pamphletMessage('Loading guides…');
  try {
    await renderPamphlets();
    pamphletMessage('Choose visibility, then publish to update the website.');
  } catch (error) {
    console.error('Pamphlets:', error);
    pamphletMessage(error.message || 'Could not load pamphlets. Run the pamphlet setup in Supabase.', true);
  } finally { busy(false); }
}

pamphletAdd.addEventListener('submit', async event => {
  event.preventDefault();
  busy(true); pamphletMessage('Uploading PDF privately…');
  try {
    await pamphlets.add(pamphletAdd.elements.title.value, pamphletAdd.elements.file.files[0]);
    pamphletAdd.reset(); await renderPamphlets(); pamphletMessage('PDF added privately. Publish it when ready.');
  } catch (error) { console.error('Pamphlets:', error); pamphletMessage(error.message || 'Could not add PDF.', true); }
  finally { busy(false); }
});

async function handlePamphlet(action, item, upload, visible) {
  if (action === 'publish' && upload.files.length) {
    pamphletMessage('Save the replacement PDF before publishing.', true);
    return;
  }
  if (action === 'delete' && !window.confirm('Delete "' + item.title + '" and remove its website link? Original and previously published copies may remain accessible.')) return;
  if (action === 'publish' && !window.confirm('Publish "' + item.title + '" with the selected visibility?')) return;
  busy(true); pamphletMessage('Working…');
  try {
    if (action === 'download') {
      const blob = await pamphlets.download(item);
      const url = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url; link.download = item.title + '.pdf'; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      pamphletMessage('Download started.');
    } else {
      if (action === 'upload') await pamphlets.upload(item, upload.files[0]);
      if (action === 'publish') await pamphlets.publish(item, visible.checked);
      if (action === 'delete') await pamphlets.remove(item);
      const selectedVisibility = visible.checked;
      await renderPamphlets();
      if (action === 'upload') {
        const card = Array.from(pamphletList.children).find(child => child.dataset.pamphletId === item.id);
        if (card) card.querySelector('input[type="checkbox"]').checked = selectedVisibility;
      }
      pamphletMessage(action === 'upload' ? 'Replacement saved privately. Publish it to update the website.' :
        action === 'publish' ? 'Guide published with the selected visibility.' : 'Guide and its website link removed.');
    }
  } catch (error) { console.error('Pamphlets:', error); pamphletMessage(error.message || 'Could not update the guide.', true); }
  finally { busy(false); }
}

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
  showCrewWarnings();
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
    for (const key of Object.keys(source.fields)) {
      updated.fields[key] = /^(crew_[12]_(name|description)|species_[123]_(heading|text))$/.test(key)
        ? draft.fields[key] : form.get('field_' + key);
    }
    for (const key of Object.keys(source.photos)) {
      if (/^crew_[12]$/.test(key)) { updated.photos[key] = { ...draft.photos[key] }; continue; }
      const reset = form.has('reset_' + key);
      const file = form.get('photo_' + key);
      if (reset && file && file.name) throw new Error('Choose either a replacement or the original photo, not both.');
      updated.photos[key] = { key: reset ? null : draft.photos[key].key, alt: form.get('alt_' + key) };
      if (file && file.name) uploads.push({ key, file, info: await inspectPhoto(file) });
    }
    updated.crew = {
      layout: document.getElementById('crew-layout').value,
      columns: Number(document.getElementById('crew-columns').value),
      rotation_seconds: Number(document.getElementById('crew-rotation').value),
      carousel_seconds: Number(document.getElementById('crew-carousel-rotation').value),
      animals: [],
    };
    updated.species = Array.from(speciesCards.children, card => ({
      heading: card.querySelector('.species-heading').value,
      text: card.querySelector('.species-text').value,
      visible: card.querySelector('.species-visible').checked,
    }));
    async function collectExtraPhotos(card, alt) {
      const extra = Array.from(card.querySelector('.crew-photo-list').children, item => ({
        ...item.crewPhoto, alt: item.querySelector('.crew-photo-alt').value,
      }));
      for (const file of card.querySelector('.crew-extra-upload').files) {
        const info = await inspectPhoto(file);
        extra.push({ key: info.key, alt });
        uploads.push({ extra: true, file, info });
      }
      return extra;
    }
    for (const card of crewAdditions.children) {
      const photos = await collectExtraPhotos(card, card.querySelector('.crew-alt').value);
      const animal = {
        name: card.querySelector('.crew-name').value,
        description: card.querySelector('.crew-description').value,
        visible: card.querySelector('.crew-visible').checked,
        photo: photos[0],
        extra_photos: photos.slice(1),
      };
      updated.crew.animals.push(animal);
    }
    validateDraft(updated, source);
    for (const upload of uploads) {
      const { error } = await client.storage.from('scalewise-homepage-drafts')
        .upload(upload.info.key, upload.file, { contentType: upload.info.mime });
      if (error) throw error;
      if (!upload.animal && !upload.extra) updated.photos[upload.key].key = upload.info.key;
    }
    const result = await client.from('scalewise_homepage_draft').upsert({ id: 1, content: updated }, { onConflict: 'id' });
    if (result.error) throw result.error;
    draft = updated; saved = true; dirty = false; renderEditor();
    message('Draft saved privately. It is not live yet.');
  } catch (error) { fail(error); }
  finally { busy(false); }
});

async function savedDraft() {
  const current = await getDraft();
  if (!current) throw new Error('Save a draft before previewing or publishing.');
  return current;
}

async function previewPhoto(photo) {
  if (photo.path) return { url: photo.path, alt: photo.alt };
  const result = await client.storage.from('scalewise-homepage-drafts').createSignedUrl(photo.key, 300);
  if (result.error) throw result.error;
  return { url: result.data.signedUrl, alt: photo.alt };
}

async function publishPhoto(photo) {
  if (photo.path) return { url: photo.path, alt: photo.alt };
  const download = await client.storage.from('scalewise-homepage-drafts').download(photo.key);
  if (download.error) throw download.error;
  const mime = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }[photo.key.split('.').pop()];
  const upload = await client.storage.from('scalewise-homepage-public')
    .upload(photo.key, download.data, { contentType: mime, upsert: true });
  if (upload.error) throw upload.error;
  return { url: client.storage.from('scalewise-homepage-public').getPublicUrl(photo.key).data.publicUrl, alt: photo.alt };
}

async function convertCrew(current, convertPhoto) {
  const crew = editableCrew(current, source, crewManifest);
  return {
    layout: crew.layout || 'grid',
    columns: crew.columns === undefined ? 2 : crew.columns,
    rotation_seconds: crew.rotation_seconds === undefined ? 0 : crew.rotation_seconds,
    carousel_seconds: crew.carousel_seconds === undefined ? 5 : crew.carousel_seconds,
    animals: await Promise.all(crew.animals.map(async animal => ({
      name: animal.name,
      description: animal.description,
      visible: animal.visible,
      photo: await convertPhoto(animal.photo),
      extra_photos: await Promise.all((animal.extra_photos || []).map(convertPhoto)),
    }))),
  };
}

preview.addEventListener('click', async () => {
  if (!showCrewWarnings()) { message('Complete the missing animal details and save the draft before previewing.', true); return; }
  if (dirty) { message('You have unsaved changes. Save the draft before previewing.', true); return; }
  const popup = window.open('about:blank', '_blank');
  if (!popup) { message('Allow pop-ups to open the preview.', true); return; }
  busy(true); message('Preparing private preview…');
  try {
    const current = await savedDraft();
    const content = { fields: current.fields, photos: {} };
    for (const [key, photo] of Object.entries(current.photos)) {
      content.photos[key] = photo.key ? await previewPhoto(photo) : { url: null, alt: photo.alt };
    }
    content.crew = await convertCrew(current, previewPhoto);
    content.species = editableSpecies(current);
    popup.sessionStorage.clear();
    popup.sessionStorage.setItem('scalewise-home-preview', JSON.stringify(content));
    popup.opener = null;
    popup.location.href = new URL('../index.html?admin-preview=1', window.location.href).href;
    message('Opened the saved draft preview. Photo links expire after five minutes.');
  } catch (error) { popup.close(); fail(error); }
  finally { busy(false); }
});

publish.addEventListener('click', async () => {
  if (!showCrewWarnings()) { message('Complete the missing animal details and save the draft before publishing.', true); return; }
  if (dirty) { message('You have unsaved changes. Save the draft before publishing.', true); return; }
  if (!window.confirm('Publish the last saved homepage draft for everyone to see?')) return;
  busy(true); message('Publishing saved draft…');
  try {
    const current = await savedDraft();
    const content = { fields: current.fields, photos: {} };
    for (const [key, photo] of Object.entries(current.photos)) {
      content.photos[key] = photo.key ? await publishPhoto(photo) : { url: null, alt: photo.alt };
    }
    content.crew = await convertCrew(current, publishPhoto);
    content.species = editableSpecies(current);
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
