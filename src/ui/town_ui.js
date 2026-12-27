// Town panel: the town in focus (picked on the map, else where the active wagon is). Shows what the town is,
// lets you send the active wagon there, and holds the market when that wagon is parked here. Towns you are not
// in show the prices you last saw.
// api needs: townInFocus, town, population, townStatus, blurb, seenAt, activeWagon, quoteTrip, startTrip, setActiveWagon,
//            wagonName, openLedger, selectTown, data.goods (+ everything market_ui needs)
import * as marketUi from './market_ui.js';
import { ask, toast } from './dialog.js';
import { packWagon } from './saloon_ui.js';
import { money, num, lbs, durH, agoH, pretty, settlement, streetLayers, upright, ART } from './fmt.js';

let root, api, S, N = 0, head, body, mkt, last = '', note = '', shown = '', wasHere = false;

export function mount(rootEl, state, a) {
  root = rootEl; api = a; S = state;
  root.innerHTML = '<div class="tn-head"></div><div class="tn-body"></div><div class="tn-market"></div>';
  [head, body, mkt] = root.children;
  marketUi.mount(mkt, state, api);
  root.onclick = async e => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    const id = api.townInFocus();
    if (b.dataset.go !== undefined) {
      const r = await sendTo(id);
      if (!r) return; // cancelled
      note = r.ok ? '' : (r.error || 'The trip could not start.');
    } else if (b.dataset.ho !== undefined) api.go();
    else if (b.dataset.open) { api.setActiveWagon(b.dataset.open); note = ''; }
    else if (b.dataset.ledger !== undefined) api.openLedger(id);
    else if (b.dataset.home !== undefined) { api.showTab('home'); api.redraw(); return; }
    update(S, N);
  };
  // route options: picking one only changes which road the Send button (and the map) uses
  root.onchange = e => {
    const r = e.target.closest('input[data-route]'); if (!r) return;
    const w = api.activeWagon(), id = api.townInFocus();
    if (w && id) api.setRouteKind(w.uid, id, r.dataset.route);
  };
}

/** Send (or reroute) the active wagon to a town. Resolves with the result, or null if the player backs out. */
export async function sendTo(id) {
  const w = api.activeWagon(), r = w.trip ? api.reroute(w.uid, id) : await leave(w, id);
  if (!r) return null;
  if (r.ok) api.selectTown(null, false);
  else if (!w.trip) { const q = api.repairQuote(w.uid); if (q && !q.canTravel) { toast(`Repair wagon for ${money(q.cost)}`); return { ...r, told: true }; } }
  return r;
}

/** Why no road leads there, from a trip quote. */
export const noRoad = (q) => (q.error === 'PASS_CLOSED' ? `${q.pass} is snowed in. No road until ${q.reopens}.` : 'No wagon road or cattle trail reaches here yet.');

/** Scroll the panel to the market, or to the prices last seen here. */
export function showMarket() {
  const el = mkt.hidden ? body : mkt, panel = root.parentElement;
  panel.scrollTop += el.getBoundingClientRect().top - panel.getBoundingClientRect().top;
}

// Leaving town: goods bought here have to be loaded first. Resolves with the result, or null if the player backs out.
async function leave(w, id) {
  const can = api.canDepart(w.uid, id), q = api.loadQuote(w.uid);
  if (!can.ok) return can;
  if (!q.needed) return api.depart(w.uid, id);
  const n = `${q.bundles} ${q.bundles === 1 ? 'bundle' : 'bundles'}`, short = (w.cash || 0) < q.fee;
  const how = await ask({
    title: 'Load the wagon',
    body: `${lbs(q.lbs)} of goods to load before ${api.wagonName(w)} leaves for ${api.townName(id)}. Pack it well yourself and ${n} of sundries come along free.`,
    choices: [
      { label: q.canPack ? `Pack it yourself (${n})` : 'You have had your try at packing', value: 'pack', disabled: !q.canPack },
      { label: `Hire hands (${money(q.fee)}), leave now${short ? ': not enough money' : ''}`, value: 'hands', disabled: short },
      { label: `Let your crew load it, about ${durH(q.hours)}`, value: 'wait' },
      { label: 'Cancel', value: null, alt: true },
    ],
  });
  if (!how) return null;
  if (how !== 'pack') return api.depart(w.uid, id, how);
  const p = api.startPacking(w.uid, id);
  if (!p.ok) return p;
  const won = await packWagon(p.bundles), r = p.finish(won);
  if (r.ok) toast(won ? `${n} of sundries aboard` : `Your crew is loading: about ${durH(q.hours)}`);
  return r;
}

const ROUTE_NAME = { shortest: 'Shortest', fastest: 'Fastest', easiest: 'Easiest on the wagon', safest: 'Safest', other: 'Another way' };

// The route list (docs/ROADS.md): each distinct road once, the kinds it also is noted below the list.
function routeList(q, w, rerouting, now) {
  const kind = q.kind || 'shortest';
  const rows = q.options.filter(o => !o.dup);
  const picked = rows.find(o => o.kind === kind || o.same.includes(kind)) || rows[0];
  const names = (list) => list.filter(x => x.share >= 0.1).map(x => x.label || x.id).join(', ');
  const items = rows.map(o => `<label class="route${o === picked ? ' on' : ''}"><input type="radio" name="route" data-route="${o.kind}" ${o === picked ? 'checked' : ''}>
      <span class="rt-name">${ROUTE_NAME[o.kind]}</span>
      <span class="rt-fig">${num(o.distanceMiles)} mi · ${durH(o.etaH - Math.floor(now))}</span>
      <span class="rt-fig">wear ${Math.round(o.wear * 100)}%${o.danger ? ` · danger: ${o.danger.word}` : ''}${o.ferryFee > 0 ? ` · ferry ${money(o.ferryFee)}` : ''}</span>
      <span class="rt-desc">${names(o.classes)} · ${names(o.terrain)}</span></label>`).join('');
  const list = (a) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}` : a[0]);
  const same = rows.filter(o => o.same.length).map(o => `<p class="rt-same">${list(o.same.map(k => ROUTE_NAME[k]))}: same as ${ROUTE_NAME[o.kind]}</p>`).join('');
  return `<div class="routes"><p class="rt-head"><b>${rerouting ? `Reroute ${api.wagonName(w)} from where it is` : `Routes for ${api.wagonName(w)}`}</b></p>${items}${same}</div>`;
}

// How the town is doing, as far as you know. The engine has three states, so the tick has three places, and between ordinary
// times and a boom it stands as far along as your gifts have brought your home town (0 to 1, status.js lift).
const WEALTH = { bust: [8, 'hard times'], normal: [50, 'ordinary times'], boom: [92, 'booming'] };
export function prosperity(id) {
  const st = api.townStatus(id), hm = api.home(), raised = st === 'normal' && hm.home && hm.home.town === id ? hm.lift : 0;
  const at = WEALTH[st][0] + (WEALTH.boom[0] - WEALTH.normal[0]) * raised, word = raised ? 'better than ordinary times' : WEALTH[st][1];
  return `<div class="prosper" role="img" aria-label="Prosperity: ${word}"><div class="ps-line"><i style="left:${at}%"></i></div><span>Destitute Sharecroppers</span><span>Gilded Gentry</span></div>`;
}

// The header space at the top of the Town panel and of the Home panel: Main Street with your buildings on it if this is
// home (fmt.js streetLayers), else the town's own picture, else the empty street, else a placeholder.
export function picture(id) {
  const h = api.home(), mine = Boolean(h.home && h.home.town === id), src = ART.townPicture(id);
  const layers = src && !mine ? [] : streetLayers(mine ? h.standing.map(x => x.art) : []);
  if (layers.length) return `<div class="town-pic street" aria-hidden="true">${layers.map(u => `<img src="${u}" alt="">`).join('')}</div>`;
  return src ? `<img class="town-pic" src="${src}" alt="">` : `<div class="town-pic none" aria-hidden="true"><img src="${ART.town.normal}" alt="" width="40" height="40"></div>`;
}

/** Population and founding, side by side (also on the town's card on the map, map_panel.js). */
export function facts(id) {
  const t = api.town(id);
  return `<dl class="facts"><div><dt>Population</dt><dd>${num(api.population(id))}</dd></div><div><dt>Founded</dt><dd>${t.founded_note || t.founded}</dd></div></dl>`;
}

export function update(state, now) {
  S = state; N = now;
  if (!root) return;
  const id = api.townInFocus();
  const w = api.activeWagon();
  const here = Boolean(id && w && !w.trip && w.location === id);
  mkt.hidden = !here;
  if ((id !== shown || (here && !wasHere)) && !root.hidden) root.parentElement.scrollTop = 0; // another town, or just pulled in: start at the top
  shown = id; wasHere = here;
  if (here) marketUi.update(state, now);
  let h = '', b = '';
  if (!id) {
    h = '<h2 class="town-name">No town selected</h2><p class="empty">Pick a town on the map to see it here.</p>';
  } else {
    const t = api.town(id), pop = api.population(id);
    const e = api.seenAt(id);
    const others = state.wagons.filter(x => x !== w && !x.trip && x.location === id);
    let info = '', can = false, routes = '';
    if (!w) info = 'Buy a wagon to travel.';
    else if (w.trip && w.trip.to === id) info = `Heading here, arrives in ${durH(w.trip.eta_h - N)}.`; // one line, like the one it replaces, so the button below stays in place
    else if (w.loading && w.loading.to === id) info = `${api.wagonName(w)} is being loaded, leaves in ${durH(w.loading.until - N)}.`;
    else if (w.loading && w.location !== id) info = `${api.wagonName(w)} is being loaded for ${api.townName(w.loading.to)}.`;
    else if (!here) { // a wagon parked here has its own page, Current Freight (market_ui.js)
      const q = api.quoteTrip(w.uid, id);
      if (!q.road) info = noRoad(q);
      else if (q.options && q.options.length) { routes = routeList(q, w, Boolean(w.trip), N); can = true; }
      else { info = `${num(q.distanceMiles)} miles by road, about ${durH(q.etaH - Math.floor(N))} to arrive.`; can = true; }
    }
    const hm = api.home(), mine = hm.home && hm.home.town === id;
    const homeBtn = mine ? '<button class="btn alt" data-home>Your home</button>' : here && hm.open && !hm.home ? '<button class="btn alt" data-home>Settle here</button>' : '';
    const { travel, going } = api.goAction(), ho = (label) => `<button class="btn${here ? ' alt' : ''}" data-ho ${going ? 'disabled' : ''}>${label}</button>`;
    const clock = here && upright() ? ho(travel ? 'Wagons ho!' : 'Wait a day') : ''; // on a phone this page covers the map, and the clock button with it
    h = `<div class="th"><h2 class="town-name sign">${t.name}</h2><button class="ledger-btn" data-ledger title="Open the Mercantile Ledger" aria-label="Open the Mercantile Ledger"><svg viewBox="0 0 48 48" width="34" height="34" aria-hidden="true"><path d="M5 11 L24 15 L43 11 V39 L24 43 L5 39 Z" fill="#8A3B2A" stroke="#393A32" stroke-width="2" stroke-linejoin="round"/><path d="M8 13 L24 17 L40 13 V36 L24 40 L8 36 Z" fill="#E7DDC7" stroke="#393A32" stroke-width="1.5" stroke-linejoin="round"/><path d="M24 17 V40" stroke="#393A32" stroke-width="1.5"/><path d="M11 20 L21 22.5 M11 25 L21 27.5 M11 30 L21 32.5 M27 22.5 L37 20 M27 27.5 L37 25 M27 32.5 L37 30" stroke="#A59D8C" stroke-width="1.4" stroke-linecap="round"/><path d="M33 4 V15 L36 12.5 L39 15 V5 Z" fill="#B49A65" stroke="#393A32" stroke-width="1.2" stroke-linejoin="round"/></svg></button></div>
      ${picture(id)}
      <p class="sub">${(t.tags || []).includes('native') ? 'Native settlement' : settlement(pop)} | ${pretty(t.region)}, ${pretty(t.terrain)} terrain</p>
      ${facts(id)}
      ${prosperity(id)}
      <p>${api.blurb(id)}</p>
      ${routes || (info ? `<p class="trip-info"><b>${info}</b></p>` : '')}
      ${others.length || !here || homeBtn || clock ? `<div class="row-btns">${others.map(x => `<button class="btn alt" data-open="${x.uid}">Open ${api.wagonName(x)}</button>`).join('')}
        ${here ? clock : w && (w.trip || w.loading || {}).to === id ? ho('Wagons ho!') : `<button class="btn" data-go ${can ? '' : 'disabled'}>${w && w.trip ? 'Reroute' : 'Send'} ${w ? api.wagonName(w) : 'wagon'} here</button>`}${homeBtn}</div>` : ''}
      ${note ? `<p class="note neg" role="status">${note}</p>` : ''}`;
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
