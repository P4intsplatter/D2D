// Inventory panel (the second one under the Freight tab): every good you own, how many in all, and where they are.
// Each place is a button: a wagon opens in Fleet with its cargo unfolded (Sell Goods is there), the warehouse and the barn open Home.
// api needs: wagonName, townName, home() -> {home: {town, store, crop} | null}, showTab, redraw, data.goods
import { num, ART } from './fmt.js';
import { reveal } from './inventory_ui.js';

let root, api, last = '';

export function mount(rootEl, state, a) {
  root = rootEl; api = a;
  root.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.wagon) reveal(b.dataset.wagon, b.dataset.good);
    else if (b.dataset.home !== undefined) { api.showTab('home'); api.redraw(); }
  };
  update(state);
}

/** Where a good is: [{ n, name, where, link }]. */
function placesOf(state, home, id) {
  const list = state.wagons.filter(w => w.cargo && w.cargo[id] > 0).map(w => ({
    n: w.cargo[id], name: api.wagonName(w), where: `${w.trip ? 'to' : 'in'} ${api.townName(w.trip ? w.trip.to : w.location)}`, link: `data-wagon="${w.uid}" data-good="${id}"`,
  }));
  if (!home) return list;
  const at = `in ${api.townName(home.town)}`, stored = (home.store && home.store[id] || { n: 0 }).n, barn = (home.crop && home.crop[id]) || 0;
  if (stored > 0) list.push({ n: stored, name: 'Warehouse', where: at, link: 'data-home' });
  if (barn > 0) list.push({ n: barn, name: 'Homestead barn', where: at, link: 'data-home' });
  return list;
}

export function update(state) {
  const home = api.home().home;
  const rows = api.data.goods.map(g => {
    const places = placesOf(state, home, g.id);
    if (!places.length) return '';
    return `<tr><th scope="row"><img src="${ART.good(g.id)}" alt="" width="28" height="28" onerror="this.style.visibility='hidden'">${g.name}</th>
      <td class="num">${num(places.reduce((n, p) => n + p.n, 0))}</td>
      <td><div class="gd-at">${places.map(p => `<button ${p.link}><b>${p.name}</b><small>${num(p.n)} ${p.where}</small></button>`).join('')}</div></td></tr>`;
  }).join('');
  const html = rows ? `<table class="tbl gd-tbl"><thead><tr><th>Goods type</th><th>Total</th><th>Location</th></tr></thead><tbody>${rows}</tbody></table>`
    : '<p class="empty">You own no goods. Buy some in town.</p>';
  if (html === last) return;
  last = html; root.innerHTML = html;
}
