// "Map" panel on wide screens: an at-a-glance summary beside the map (hidden on phones, where the map fills the screen).
// api needs: activeWagon, wagonName, townName, contracts(now), headlines, dateOf, totalCash, jobsOf
import { money, durH } from './fmt.js';

let root, api, last = '';

export function mount(rootEl, state, a) { root = rootEl; api = a; update(state, 0); }

export function update(state, now) {
  const w = api.activeWagon();
  const act = api.contracts(now).active.filter(c => c.deadlineH).sort((a, b) => a.deadlineH - b.deadlineH).slice(0, 3);
  const wagons = state.wagons.map(x => {
    const st = x.trip ? `to ${api.townName(x.trip.to)}, ${durH(x.trip.eta_h - now)}`
      : x.loading ? `loading in ${api.townName(x.location)}, ${durH(x.loading.until - now)}`
      : (api.jobsOf(x.uid).length ? `working in ${api.townName(x.location)}` : `in ${api.townName(x.location)}`);
    return `<li><b>${api.wagonName(x)}</b> ${st}</li>`;
  }).join('');
  const html = `<h2 class="town-name">The frontier</h2>
    <p class="sub">Pick a town on the map to read about it, or use the tabs above.</p>
    <h3 class="sec">Your wagons</h3>${wagons ? `<ul class="plain">${wagons}</ul>` : '<p class="empty">You have no wagons.</p>'}
    <h3 class="sec">Deadlines</h3>${act.length
      ? `<ul class="plain">${act.map(c => `<li>${c.title}: ${c.deadlineH > now ? durH(c.deadlineH - now) + ' left' : '<b class="neg">overdue</b>'} (${money(c.reward)})</li>`).join('')}</ul>`
      : '<p class="empty">No deadlines.</p>'}
    <h3 class="sec">Latest news</h3>${api.headlines().slice(0, 3).map(n => `<article class="paper"><small class="dateline">${api.dateOf(n.h)}</small><p>${n.t}</p></article>`).join('') || '<p class="empty">Nothing yet.</p>'}`;
  if (html === last) return;
  last = html; root.innerHTML = html;
}
