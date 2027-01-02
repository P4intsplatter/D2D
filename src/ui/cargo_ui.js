// Inventory panel (the second one under the Freight tab): every good you own, how many in all, and where they are.
// Each place is a button: a wagon opens in Fleet with its cargo unfolded (Sell Goods is there), the warehouse and the barn open Home.
// Below: the pieces made on the road (crafts.js), to sell in town or keep in the Collection.
// api needs: handiwork(), sellPiece(id?, worth?), keepPiece(id, worth), unkeepPiece(id), wagonName, townName, home() -> {home: {town, store, crop} | null}, showTab, redraw, data.goods
import { num, money, ART } from './fmt.js';
import { toast } from './dialog.js';
import { reveal } from './inventory_ui.js';

let root, api, last = '';

export function mount(rootEl, state, a) {
  root = rootEl; api = a;
  root.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    const [id, worth] = (b.dataset.sellpiece || b.dataset.keep || '').split('|');
    const r = b.dataset.sellall !== undefined ? api.sellPiece() : b.dataset.sellpiece ? api.sellPiece(id, +worth) : b.dataset.keep ? api.keepPiece(id, +worth) : b.dataset.unkeep ? api.unkeepPiece(b.dataset.unkeep) : null;
    if (r) { if (!r.ok) toast(r.error); else if (r.money) toast(`Sold for ${money(r.money)}`); return; }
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

const pieceName = (p) => `${p.art ? `<img src="${ART.craft(p.id)}" alt="" width="40" height="40">` : ''}<div class="nm"><b>${p.name}</b>`;
function handiwork() {
  const h = api.handiwork();
  const rows = h.trunk.map((p) => `<div class="row cr-row${p.art ? ' pic' : ''}">${pieceName(p)}<small>${p.rare ? 'Rare. ' : ''}Worth ${money(p.worth)}${p.n > 1 ? `, ${num(p.n)} of them` : ''}</small></div>
      <button class="px" data-keep="${p.id}|${p.worth}" aria-label="Keep the ${p.name}" ${p.canKeep ? '' : 'disabled'}><span>${p.canKeep ? 'Keep' : 'Kept'}</span></button>
      <button class="px" data-sellpiece="${p.id}|${p.worth}" aria-label="Sell the ${p.name}" ${h.town ? '' : 'disabled'}><span>Sell</span>${h.town ? `<b>${money(p.pays)}</b>` : ''}</button></div>`).join('');
  const kept = h.collection.map((p) => `<div class="row cr-row kept${p.art ? ' pic' : ''}">${pieceName(p)}<small>${p.rare ? 'Rare. ' : ''}Worth ${money(p.worth)}</small></div>
      <button class="px" data-unkeep="${p.id}" aria-label="Take the ${p.name} out of the Collection"><span>Take out</span></button></div>`).join('');
  return `${rows ? `<h2 class="sec">Made on the road</h2><p class="sub">${h.town ? `What ${api.townName(h.town)} pays. Each one of a kind sells for less than the last, until the town forgets.` : 'To sell them, the wagon has to be in a town.'}</p>${rows}
      ${h.trunk.length > 1 || h.trunk[0].n > 1 ? `<div class="row-btns"><button class="btn" data-sellall ${h.town ? '' : 'disabled'}>Sell all${h.town ? ` for ${money(h.total)}` : ''}</button></div>` : ''}` : ''}
    ${kept ? `<h2 class="sec">Collection</h2><p class="sub">${num(h.collection.length)} of ${num(h.kinds)} kinds, kept for your home.</p>${kept}` : ''}`;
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
  const made = handiwork();
  const html = (rows ? `<table class="tbl gd-tbl"><thead><tr><th>Goods type</th><th>Total</th><th>Location</th></tr></thead><tbody>${rows}</tbody></table>`
    : '<p class="empty">You own no goods. Buy some in town.</p>') + made;
  if (html === last) return;
  last = html; root.innerHTML = html;
}
