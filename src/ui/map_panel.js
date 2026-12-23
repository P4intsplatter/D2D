// What sits on top of the map after a tap on a town: a small popup (Route Here, Last Market, Due Diligence), and the
// slim strip of routes along the bottom that Route Here opens, so the map stays in view while you choose.
// The town your active wagon is in offers Open Market instead of Route Here and Last Market.
// api needs: activeWagon, town, townName, quoteTrip, routeKind, setRouteKind, seenAt, selectedTown, selectTown, openMarket,
//            openNotebook, wagonName
import { onDraw, screenPoint } from './map_view.js';
import { sendTo, noRoad } from './town_ui.js';
import { toast } from './dialog.js';
import { num, durH, money } from './fmt.js';

const NAME = { shortest: 'Shortest', fastest: 'Fastest', easiest: 'Easiest', safest: 'Safest', other: 'Another way' };
let area, api, pop, strip, N = 0, popTown = null, stripTown = null, lastPop = '', lastStrip = '', busy = false;

export function mount(rootEl, state, a) {
  area = rootEl; api = a;
  pop = document.createElement('div');
  pop.className = 'mp-pop'; pop.hidden = true; pop.setAttribute('role', 'dialog');
  strip = document.createElement('div');
  strip.className = 'mp-strip'; strip.hidden = true; strip.setAttribute('role', 'group');
  area.append(pop, strip);
  pop.addEventListener('click', (e) => {
    const b = e.target.closest('[data-do]'); if (!b || b.disabled) return;
    const id = popTown, act = b.dataset.do;
    closePopup();
    if (act === 'route') { stripTown = id; api.selectTown(id, false); render(); const f = strip.querySelector('button'); if (f) f.focus(); }
    else if (act === 'market') api.openMarket(id);
    else if (act === 'notebook') api.openNotebook(id);
  });
  strip.addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    if (b.dataset.kind) { const w = api.activeWagon(); if (w) api.setRouteKind(w.uid, stripTown, b.dataset.kind); render(); return; }
    if (b.dataset.close !== undefined) { closeStrip(); api.selectTown(null, false); return; }
    if (b.dataset.send === undefined || busy) return;
    busy = true;
    const r = await sendTo(stripTown);
    busy = false;
    if (!r) return; // the player backed out of loading
    if (r.ok) closeStrip(); else if (r.error && !r.told) toast(r.error, 2500);
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !pop.hidden) closePopup(); });
  onDraw(place);
}

/** A town was tapped, or the open map (null): then true if there was a popup to put away. */
export function pick(id) {
  if (!id) { const open = Boolean(popTown); closePopup(); return open; }
  if (stripTown && stripTown !== id) closeStrip();
  popTown = id; lastPop = '';
  render();
  return true;
}

function closePopup() { popTown = null; if (pop) pop.hidden = true; }
function closeStrip() { stripTown = null; if (strip) strip.hidden = true; area.classList.remove('has-strip'); }

export function update(state, now) { N = now; if (pop) render(); }

function render() {
  const w = api.activeWagon();
  if (popTown) {
    const here = Boolean(w && !w.trip && w.location === popTown), seen = api.seenAt(popTown);
    const coming = w && (w.trip || w.loading || {}).to === popTown;
    const first = here ? '<button class="btn" data-do="market">Open Market</button>'
      : `<button class="btn" data-do="route" ${w && !coming ? '' : 'disabled'}>${coming ? 'On the way' : 'Route Here'}</button>
         <button class="btn alt" data-do="market" ${seen ? '' : 'disabled'}>${seen ? 'Last Market' : 'No prices seen yet'}</button>`;
    const html = `<h3>${api.townName(popTown)}</h3>${first}<button class="btn alt" data-do="notebook">Due Diligence</button>`;
    if (html !== lastPop) { lastPop = html; pop.innerHTML = html; }
    pop.setAttribute('aria-label', api.townName(popTown));
    pop.hidden = false;
    place();
  }
  if (!stripTown) return;
  // the pick was cleared elsewhere (the Map tab, the trip started or ended): the strip goes with it
  if (!w || api.selectedTown() !== stripTown || w.location === stripTown || (w.trip || w.loading || {}).to === stripTown) { closeStrip(); return; }
  const q = api.quoteTrip(w.uid, stripTown), kind = api.routeKind(w.uid, stripTown);
  const rows = (q.options || []).filter((o) => !o.dup), picked = rows.find((o) => o.kind === kind || o.same.includes(kind)) || rows[0];
  const opts = rows.map((o) => `<button class="mp-route" data-kind="${o.kind}" aria-pressed="${o === picked}">
      <b>${[o.kind, ...o.same].map((k) => NAME[k]).join(', ')}</b>
      <span>${num(o.distanceMiles)} mi, ${durH(o.etaH - Math.floor(N))}</span>
      <span>wear ${Math.round(o.wear * 100)}%${o.danger ? `, danger ${o.danger.word}` : ''}${o.ferryFee > 0 ? `, ferry ${money(o.ferryFee)}` : ''}</span></button>`).join('');
  const html = `<div class="mp-head"><b>${w.trip ? 'Reroute' : 'Send'} ${api.wagonName(w)} to ${api.townName(stripTown)}</b>
      <button class="btn" data-send ${rows.length ? '' : 'disabled'}>${w.trip ? 'Reroute' : 'Send'}</button><button class="mp-x" data-close aria-label="Close routes">\u00d7</button></div>
    ${rows.length ? `<div class="mp-routes">${opts}</div>` : `<p>${noRoad(q)}</p>`}`;
  if (html !== lastStrip || strip.hidden) {
    const row = strip.querySelector('.mp-routes'), left = row ? row.scrollLeft : 0;
    lastStrip = html; strip.innerHTML = html;
    const next = strip.querySelector('.mp-routes'); if (next) next.scrollLeft = left;
  }
  strip.setAttribute('aria-label', `Routes to ${api.townName(stripTown)}`);
  strip.hidden = false;
  area.classList.add('has-strip');
}

// The popup sits above its town, or below it near the top edge, and follows the map.
function place() {
  if (!popTown || pop.hidden) return;
  const p = screenPoint(popTown); if (!p) return;
  const w = pop.offsetWidth, h = pop.offsetHeight, W = area.clientWidth, H = area.clientHeight;
  if (p.x < 0 || p.y < 0 || p.x > W || p.y > H) { closePopup(); return; } // panned out of view
  const y = p.y - h - 22 >= 6 ? p.y - h - 22 : p.y + 22;
  pop.style.left = `${Math.round(Math.max(6, Math.min(W - w - 6, p.x - w / 2)))}px`;
  pop.style.top = `${Math.round(Math.max(6, Math.min(H - h - 6, y)))}px`;
}
