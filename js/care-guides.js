import { validPamphletUrl } from '../admin/pamphlets.mjs';

const projectUrl = 'https://pjnvzwmvngbeoxrorucv.supabase.co';
const key = 'sb_publishable_-oXkVL8n3FeA-YVqmU6_ug_hCNzs1Q3';
const container = document.getElementById('care-guides');

fetch(projectUrl + '/rest/v1/scalewise_pamphlets_published?select=id,title,url,visible,position&order=position', {
  headers: { apikey: key }, cache: 'no-store',
}).then(response => {
  if (!response.ok) throw new Error('Care guides could not be loaded (HTTP ' + response.status + ').');
  return response.json();
}).then(guides => {
  if (!Array.isArray(guides) || guides.some(guide => !guide || typeof guide.id !== 'string' ||
      typeof guide.title !== 'string' || !guide.title.trim() || typeof guide.visible !== 'boolean' ||
      !validPamphletUrl(guide.url, projectUrl))) throw new Error('Published care guide information is invalid.');
  const existing = new Map(Array.from(container.children, card => [card.dataset.guideId, card]));
  const cards = guides.filter(guide => guide.visible).map(guide => {
    let card = existing.get(guide.id);
    if (!card) {
      card = document.createElement('div'); card.className = 'card';
      const heading = document.createElement('h3');
      const paragraph = document.createElement('p');
      const link = document.createElement('a');
      link.className = 'btn btn-primary'; link.setAttribute('download', '');
      paragraph.append(link); card.append(heading, paragraph);
    }
    card.querySelector('h3').textContent = guide.title;
    const link = card.querySelector('a');
    link.href = guide.url;
    link.textContent = 'Download ' + guide.title;
    return card;
  });
  container.replaceChildren(...cards);
}).catch(error => {
  console.error('Care guides:', error);
  container.replaceChildren();
  const warning = document.createElement('p');
  warning.setAttribute('role', 'status');
  warning.textContent = 'Care guides are temporarily unavailable. Please try again later.';
  container.before(warning);
});
