// Town panel: the town in focus (picked on the map, else where the active wagon is). Shows what the town is,
// lets you send the active wagon there, and holds the market when that wagon is parked here. Towns you are not
// in show the prices you last saw.
// api needs: townInFocus, town, population, townStatus, blurb, seenAt, activeWagon, quoteTrip, startTrip, setActiveWagon,
//            wagonName, openLedger, selectTown, data.goods (+ everything market_ui needs)
import * as marketUi from './market_ui.js';
import { money, num, durH, agoH, pretty, settlement, ART } from './fmt.js';

let root, api, S, N = 0, head, body, mkt, last = '', note = '';

export function mount(rootEl, state, a) {
  root = rootEl; api = a; S = state;
  root.innerHTML = '<div class="tn-head"></div><div class="tn-body"></div><div class="tn-market"></div>';
  [head, body, mkt] = root.children;
  marketUi.mount(mkt, state, api);
  root.onclick = e => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    const id = api.townInFocus();
    if (b.dataset.go !== undefined) {
      const w = api.activeWagon(), r = w.trip ? api.reroute(w.uid, id) : api.startTrip(w.uid, id);
      note = r.ok ? '' : (r.error || 'The trip could not start.');
      if (r.ok) api.selectTown(null, false);
    } else if (b.dataset.open) { api.setActiveWagon(b.dataset.open); note = ''; }
    else if (b.dataset.ledger !== undefined) api.openLedger(id);
    else if (b.dataset.collect !== undefined) { const r = api.collectProceeds(id); note = r.ok ? '' : (r.error || ''); }
    update(S, N);
  };
}

function agentLine(id, w) {
  const a = api.holdingsAt(id);
  if (!a) return '';
  const here = w && !w.trip && w.location === id;
  return `<div class="agent-card"><div class="card-h"><span>Your agent here holds <b>${num(a.units)}</b> ${a.units === 1 ? 'unit' : 'units'}${a.cash > 0 ? ` and <b>${money(a.cash)}</b> in proceeds` : ''}.</span>
    ${a.cash > 0 ? `<button class="btn" data-collect ${here ? '' : 'disabled'}>Collect</button>` : ''}</div></div>`;
}

const MOOD = {
  boom: 'Boom: money is flowing. Prices run high and producers have plenty on the shelves.',
  bust: 'Bust: nobody can afford much. Prices are low and the shelves are thin.',
};

export function update(state, now) {
  S = state; N = now;
  if (!root) return;
  const id = api.townInFocus();
  const w = api.activeWagon();
  const here = Boolean(id && w && !w.trip && w.location === id);
  mkt.hidden = !here;
  if (here) marketUi.update(state, now);
  let h = '', b = '';
  if (!id) {
    h = '<h2 class="town-name">No town selected</h2><p class="empty">Pick a town on the map to see it here.</p>';
  } else {
    const t = api.town(id), pop = api.population(id), st = api.townStatus(id);
    const e = api.seenAt(id), mood = api.townMood(id);
    const others = state.wagons.filter(x => x !== w && !x.trip && x.location === id);
    let info = '', can = false;
    if (!w) info = 'Buy a wagon to travel.';
    else if (w.trip && w.trip.to === id) info = `${api.wagonName(w)} is heading here and arrives in ${durH(w.trip.eta_h - N)}.`;
    else if (w.trip) { const q = api.quoteTrip(w.uid, id); info = `${api.wagonName(w)} is on the trail. Rerouting from where it is: ${num(q.distanceMiles)} miles, about ${durH(q.etaH - Math.floor(N))}.`; can = true; }
    else if (w.location === id) info = `${api.wagonName(w)} is here.`;
    else { const q = api.quoteTrip(w.uid, id); info = `${num(q.distanceMiles)} miles, about ${durH(q.etaH - Math.floor(N))} to arrive.`; can = true; }
    h = `<h2 class="town-name">${t.name}</h2>
      <p class="sub">${settlement(pop)} | ${pretty(t.region)}, ${pretty(t.terrain)} terrain</p>
      <dl class="facts"><div><dt>Population</dt><dd>${num(pop)}</dd></div><div><dt>Founded</dt><dd>${t.founded}</dd></div></dl>
      ${MOOD[st] ? `<p class="mood ${st}"><b>${MOOD[st]}</b>${mood ? ` About ${mood.daysLeft} ${mood.daysLeft === 1 ? 'day' : 'days'} left.` : ''}</p>` : ''}
      <p>${api.blurb(id)}</p>
      <p class="trip-info"><b>${info}</b></p>
      ${agentLine(id, w)}
      <div class="row-btns">${others.map(x => `<button class="btn alt" data-open="${x.uid}">Open ${api.wagonName(x)}</button>`).join('')}
        <button class="btn alt" data-ledger>Open ledger</button>
        ${here ? '' : `<button class="btn" data-go ${can ? '' : 'disabled'}>${w && w.trip ? 'Reroute' : 'Send'} ${w ? api.wagonName(w) : 'wagon'} here</button>`}</div>
      <p class="note neg" role="status">${note}</p>`;
    if (!here) {
      if (!e) b = '<h3 class="sec">Local market</h3><p class="empty">No prices known yet. Send a wagon to find out.</p>';
      else {
        const rows = api.data.goods.filter(g => e.g[g.id] && (e.g[g.id][2] > 0 || e.g[g.id][0] > 0)).map(g => {
          const [buy, sell, stock] = e.g[g.id];
          return `<tr><th scope="row"><img src="${ART.good(g.id)}" alt="" width="24" height="24" onerror="this.style.visibility='hidden'">${g.name}</th><td class="num">${num(stock)}</td><td class="num">${money(buy)}</td><td class="num">${money(sell)}</td></tr>`;
        }).join('');
        b = `<h3 class="sec">Local market</h3><p class="sub pad">Prices last seen ${N - e.at_h < 1 ? 'just now' : agoH(N - e.at_h)}.</p>
          <table class="tbl"><thead><tr><th>Good</th><th>In stock</th><th>Buy</th><th>Sell</th></tr></thead><tbody>${rows}</tbody></table>`;
      }
    }
  }
  const key = h + b;
  if (key === last) return;
  last = key;
  head.innerHTML = h; body.innerHTML = b;
}
