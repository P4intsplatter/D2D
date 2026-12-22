// Warehouses panel (under the Holdings tab): goods you have left with local agents, and the money they have taken in.
// api needs: holdings(), townName, activeWagon, getPrice, seenAt, setLotPrice, recallLot, collectProceeds, consign, setConsign,
//            capacityFor/volumeFor/cargoWeight/cargoVolume (for how much fits on a recalled load), data.goods, data.wagons
import { money, num, agoH, ART } from './fmt.js';
import { toast } from './dialog.js';

let root, list, api, S, N = 0, last = '', note = { text: '', good: true };

export function mount(rootEl, state, a) {
  root = rootEl; api = a; S = state;
  root.innerHTML = `<h2 class="town-name">Warehouses</h2>
    <label class="consign"><input type="checkbox" ${api.consign() ? 'checked' : ''}> <span>If a sale cannot reach my price, leave the goods with a local agent (2% commission)</span></label>
    <p class="sub">Goods left with a local agent sell whenever the town will pay your price. The agent keeps 2% and holds the money until one of your wagons collects it.</p>
    <div class="wh-list"></div>`;
  list = root.querySelector('.wh-list');
  root.querySelector('.consign input').onchange = e => api.setConsign(e.target.checked);
  root.onclick = e => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    let r = null;
    if (b.dataset.collect) r = api.collectProceeds(b.dataset.collect);
    else if (b.dataset.price) {
      const [town, lot, dir] = b.dataset.price.split(',');
      const l = api.holdings().find(h => h.town === town)?.lots.find(x => x.id === +lot);
      if (l) { const step = Math.max(1, Math.round(l.limit * 0.05)); r = api.setLotPrice(town, l.id, Math.max(1, l.limit + (+dir) * step)); }
    } else if (b.dataset.recall) {
      const [town, lot] = b.dataset.recall.split(',');
      const a2 = api.activeWagon();
      const w = a2 && !a2.trip && a2.location === town ? a2 : S.wagons.find(x => !x.trip && x.location === town);
      const l = api.holdings().find(h => h.town === town)?.lots.find(x => x.id === +lot);
      if (w && l) {
        const g = api.data.goods.find(x => x.id === l.good);
        const def = api.data.wagons.find(x => x.id === w.type_id) || {};
        const wt = Object.entries(w.cargo || {}).reduce((s, [id, q]) => s + q * (api.data.goods.find(x => x.id === id)?.weight || 0), 0);
        const vl = Object.entries(w.cargo || {}).reduce((s, [id, q]) => s + q * (api.data.goods.find(x => x.id === id)?.volume || 0), 0);
        const fit = Math.min(l.qty, Math.floor(((def.capacity || 0) - wt) / Math.max(1, g.weight)), g.volume > 0 && def.volume ? Math.floor((def.volume - vl) / g.volume) : Infinity);
        if (fit < 1) toast('Wagon overloaded');
        r = fit >= 1 ? api.recallLot(w.uid, l.id, fit) : { ok: false, error: 'That wagon has no room for them.' };
      } else r = { ok: false, error: 'Park one of your wagons in that town first.' };
    }
    if (r) note = r.ok ? { text: '', good: true } : { text: r.error || 'That did not work.', good: false };
    update(S, N);
  };
  update(state, 0);
}

export function update(state, now) {
  S = state; N = now;
  const held = api.holdings();
  const parked = t => state.wagons.some(w => !w.trip && w.location === t);
  const cards = held.map(h => {
    const e = api.seenAt(h.town);
    const rows = h.lots.map(l => {
      const g = api.data.goods.find(x => x.id === l.good) || { name: l.good };
      const live = parked(h.town);
      const mk = live ? api.getPrice(h.town, l.good, 'sell') : (e && e.g[l.good] ? e.g[l.good][1] : null);
      return `<tr><th scope="row"><img src="${ART.good(l.good)}" alt="" width="24" height="24" onerror="this.style.visibility='hidden'">${g.name}</th>
        <td class="num">${num(l.qty)}</td><td class="num">${money(l.limit)}</td><td class="num">${mk == null ? '?' : (live ? '' : '~') + money(mk)}</td></tr>
      <tr class="lot-row2"><td colspan="4"><span class="lot-actions"><span class="sub">Your price</span><button class="btn alt" data-price="${h.town},${l.id},-1" aria-label="Lower price">\u2212</button><button class="btn alt" data-price="${h.town},${l.id},1" aria-label="Raise price">+</button>
        <button class="btn alt" data-recall="${h.town},${l.id}" ${live ? '' : 'disabled'}>Recall to wagon</button></span></td></tr>`;
    }).join('');
    return `<section class="agent-card"><div class="card-h"><h3 class="town-name sm">${api.townName(h.town)}</h3>
        <button class="btn" data-collect="${h.town}" ${h.cash > 0 && parked(h.town) ? '' : 'disabled'}>Collect ${money(h.cash)}</button></div>
      <p class="sub">Warehouse share: ${num(Math.round(h.space.used))} of ${num(Math.round(h.space.capacity))} cu ft${e ? ` | prices last seen ${N - e.at_h < 1 ? 'just now' : agoH(N - e.at_h)}` : ''}</p>
      ${h.lots.length ? `<table class="tbl"><thead><tr><th>Good</th><th>Units</th><th>Your price</th><th>Market</th></tr></thead><tbody>${rows}</tbody></table>` : '<p class="empty">Nothing left to sell here.</p>'}</section>`;
  }).join('');
  const html = `${cards || '<p class="empty">You have no goods stored in any town. When a sale cannot reach its price, goods can be left with one (tick the box above).</p>'}
    <p class="note neg" role="status">${note.text}</p>`;
  if (html === last) return;
  last = html; list.innerHTML = html;
}
