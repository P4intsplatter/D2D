// Inventory panel (the second one under the Freight tab): what the selected wagon is carrying, how full it is, and its loading and selling in progress.
// api needs: activeWagon, wagonName, townName, cycleWagon, capacityFor, volumeFor, cargoWeight, cargoVolume, jobsOf,
//            alongside, cancelOrder, getPrice, upkeep, owed, data.goods
import { money, lbs, num, durH, ART } from './fmt.js';
import { jobsHtml, jobsClick } from './jobs_view.js';

let root, api, S, N = 0, last = '';

export function mount(rootEl, state, a) {
  root = rootEl; api = a; S = state;
  root.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    const w = api.activeWagon();
    if (b.dataset.cycle !== undefined) api.cycleWagon();
    else if (w) jobsClick(api, w.uid, b);
  };
  update(state, 0);
}

export function update(state, now) {
  S = state; N = now;
  const w = api.activeWagon();
  let html;
  if (!w) html = '<p class="empty">You have no wagon. Buy one under Fleet, above.</p>';
  else {
    const cap = api.capacityFor(w.uid), load = api.cargoWeight(w.uid);
    const vcap = api.volumeFor(w.uid), vload = api.cargoVolume(w.uid);
    const where = w.trip ? `On the trail to ${api.townName(w.trip.to)}, ${durH(w.trip.eta_h - N)} to go` : `${w.loading ? 'Loading in' : 'In'} ${api.townName(w.location)}`;
    const sundries = api.sundries(w.uid).bundles;
    const items = Object.entries(w.cargo || {}).filter(([, q]) => q > 0).map(([gid, q]) => {
      const g = api.data.goods.find(x => x.id === gid) || { name: gid, weight: 0 };
      const paid = Number(w.cost && w.cost[gid]) || 0;
      const beside = api.alongside(w.uid, gid).walking;
      const worth = !w.trip && w.location ? api.getPrice(w.location, gid, 'sell', w.uid) : 0;
      return `<tr><th scope="row"><img src="${ART.good(gid)}" alt="" width="28" height="28" onerror="this.style.visibility='hidden'">${g.name}</th>
        <td class="num">${num(q)}${beside ? `<small> (${beside} alongside)</small>` : ''}</td><td class="num">${lbs(q * g.weight)}</td><td class="num">${paid ? money(paid) : '?'}</td>${w.trip ? '' : `<td class="num">${money(worth)}</td>`}</tr>`;
    }).join('');
    const jl = api.jobsOf(w.uid);
    const jobs = jobsHtml(api, jl);
    const up = api.upkeep(w.uid), owed = api.owed(w.uid);
    html = `<div class="inv-head"><h2 class="town-name">${api.wagonName(w)}</h2>
        ${S.wagons.length > 1 ? '<button class="btn alt" data-cycle>Next wagon</button>' : ''}</div>
      <p class="sub">${where}</p>
      <div class="cap" role="img" aria-label="Load ${lbs(load)} of ${lbs(cap)}"><i style="width:${Math.min(100, load / cap * 100)}%"></i></div>
      <p class="sub">Weight ${lbs(load)} of ${lbs(cap)}${Number.isFinite(vcap) ? ` | Space ${num(vload)} of ${num(vcap)} cu ft` : ''}</p>
      <dl class="facts"><div><dt>Money on wagon</dt><dd>${money(w.cash || 0)}</dd></div>
        <div><dt>Wages and feed</dt><dd>${money(Math.round(up.total * 100) / 100)} a day</dd></div>
        ${owed > 0 ? `<div><dt>Owed</dt><dd class="neg">${money(owed)}</dd></div>` : ''}</dl>
      ${jobs ? `<h3 class="sec">In progress</h3>${jobs}` : ''}
      <h3 class="sec">Cargo</h3>
      ${items ? `<table class="tbl"><thead><tr><th>Good</th><th>Units</th><th>Weight</th><th>Paid</th>${w.trip ? '' : '<th>Sells at</th>'}</tr></thead><tbody>${items}</tbody></table>` : '<p class="empty">The wagon is empty.</p>'}
      ${sundries ? `<p class="sub">Sundries: ${sundries} ${sundries === 1 ? 'bundle' : 'bundles'} (no weight, sold in the next town's market)</p>` : ''}`;
  }
  if (html === last) return;
  last = html; root.innerHTML = html;
}
