// News panel: the logbook of what has happened (arrivals, trouble on the trail, towns founded).
// Headlines and rumors from the world will appear here when they exist; for now it records the player's own news.
// api needs: news(n), dateOf(hour)
let root, api, last = '';
const KIND = { arrival: 'Arrival', trail: 'Trail', crew: 'Crew', world: 'Frontier', trade: 'Trade', level: 'Level up' };

export function mount(rootEl, state, a) { root = rootEl; api = a; update(state, 0); }

export function update() {
  const items = api.news(60);
  const html = `<h2 class="town-name">Logbook</h2>${items.length
    ? items.map(n => `<article class="paper"><small class="dateline">${api.dateOf(n.h)} | ${KIND[n.k] || 'Note'}</small><p>${n.t}</p></article>`).join('')
    : '<p class="empty">Nothing to report yet. News of your journeys and of the frontier will be kept here.</p>'}`;
  if (html === last) return;
  last = html; root.innerHTML = html;
}
