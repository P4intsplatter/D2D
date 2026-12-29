// What sits on top of the map after a tap on a town: a small popup (Route Here, Prices), and the slim strip of routes
// along the bottom that Route Here opens, so the map stays in view while you choose. Send starts the journey at once. If
// the wagon cannot leave, the strip says what it is waiting for, and leads to Idle Pursuits if time will mend it. If snow
// would trap the wagon where it is going, the strip says so before it is sent.
// Prices opens the Town panel at its prices, or at what you have heard. The town your active wagon is in offers Open Market.
// On a phone held upright the picked town also has a card along the bottom: its picture, name, people and a line about it.
// The strip takes the card's place while it is open. Whichever is up, its height is in --dock on the map area, so the
// buttons at the bottom of the map and the messages (dialog.js toast) sit above it.
// api needs: activeWagon, town, townName, population, blurb, quoteTrip, routeKind, setRouteKind, heldUp, waitFor, selectedTown,
//            selectTown, openMarket, wagonName
import { onDraw, screenPoint } from './map_view.js';
import { sendTo, waitOut, noRoad, snowNote, picture, facts } from './town_ui.js';
import { toast } from './dialog.js';
import { num, durH, money, upright, fitName } from './fmt.js';

const NAME = { shortest: 'Shortest', fastest: 'Fastest', easiest: 'Easiest', safest: 'Safest', other: 'Another way' };
let area, api, pop, strip, card, N = 0, popTown = null, stripTown = null, lastPop = '', lastStrip = '', lastCard = '', busy = false;

export function mount(rootEl, state, a) {
  area = rootEl; api = a;
  pop = document.createElement('div');
  pop.className = 'mp-pop'; pop.hidden = true; pop.setAttribute('role', 'dialog');
  strip = document.createElement('div');
  strip.className = 'mp-strip'; strip.hidden = true; strip.setAttribute('role', 'group');
  card = document.createElement('div');
  card.className = 'town-card'; card.hidden = true; card.setAttribute('role', 'region');
  area.append(card, pop, strip);
  pop.addEventListener('click', (e) => {
    const b = e.target.closest('[data-do]'); if (!b || b.disabled) return;
    const id = popTown, act = b.dataset.do;
    closePopup();
    if (act === 'route') { stripTown = id; api.waitFor(api.activeWagon().uid, id); api.selectTown(id, false); render(); const f = strip.querySelector('button'); if (f) f.focus(); }
    else if (act === 'market') api.openMarket(id);
  });
  strip.addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    if (b.dataset.kind) { const w = api.activeWagon(); if (w) api.setRouteKind(w.uid, stripTown, b.dataset.kind); render(); return; }
    if (b.dataset.close !== undefined) { closeStrip(); api.selectTown(upright() ? api.selectedTown() : null, false); return; } // on a phone the town's card comes back
    if (b.dataset.wait !== undefined) { const id = stripTown; closeStrip(); waitOut(id); return; }
    if (b.dataset.send === undefined || busy) return;
    busy = true;
    const r = await sendTo(stripTown);
    busy = false;
    if (!r) return; // the player backed out of loading
    if (r.ok) closeStrip(); else if (r.error && !r.told) toast(r.error);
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
function closeStrip() { stripTown = null; if (strip) strip.hidden = true; }

export function update(state, now) {
  N = now;
  if (!pop) return;
  render();
}

function render() {
  const w = api.activeWagon();
  renderStrip(w);
  renderCard();
  area.style.setProperty('--dock', `${dock()}px`);
  if (popTown) {
    const here = Boolean(w && !w.trip && w.location === popTown);
    const coming = w && (w.trip || w.loading || {}).to === popTown;
    const html = `<h3>${api.townName(popTown)}</h3>${here ? '<button class="btn" data-do="market">Open Market</button>'
      : `<button class="btn" data-do="route" ${w && !coming ? '' : 'disabled'}>${coming ? 'On the way' : 'Route Here'}</button><button class="btn alt" data-do="market">Prices</button>`}`;
    if (html !== lastPop) { lastPop = html; pop.innerHTML = html; }
    pop.setAttribute('aria-label', api.townName(popTown));
    pop.hidden = false;
    place();
  }
}

function renderCard() {
  const id = stripTown ? null : api.selectedTown();
  card.hidden = !id;
  if (!id) return;
  const html = `${picture(id)}<div class="tc-text"><div class="tc-head"><h2 class="town-name sign">${api.townName(id)}</h2>${facts(id)}</div><p>${api.blurb(id)}</p></div>`;
  if (html !== lastCard) { lastCard = html; card.innerHTML = html; card.setAttribute('aria-label', api.townName(id)); }
  fitName(card.querySelector('.sign'));
}

function renderStrip(w) {
  if (!stripTown) return;
  // the pick was cleared elsewhere (the Map tab, the trip started or ended): the strip goes with it
  if (!w || api.selectedTown() !== stripTown || w.location === stripTown || (w.trip || w.loading || {}).to === stripTown) { closeStrip(); return; }
  const q = api.quoteTrip(w.uid, stripTown), kind = api.routeKind(w.uid, stripTown);
  const rows = (q.options || []).filter((o) => !o.dup), picked = rows.find((o) => o.kind === kind || o.same.includes(kind)) || rows[0];
  const opts = rows.map((o) => `<button class="mp-route" data-kind="${o.kind}" aria-pressed="${o === picked}">
      <b>${[o.kind, ...o.same].map((k) => NAME[k]).join(', ')}</b>
      <span>${num(o.distanceMiles)} mi, ${durH(o.etaH - Math.floor(N))}</span>
      <span>wear ${Math.round(o.wear * 100)}%${o.danger ? `, danger ${o.danger.word}, weather ${o.danger.weatherWord}` : ''}${o.ferryFee > 0 ? `, ferry ${money(o.ferryFee)}` : ''}</span></button>`).join('');
  const held = api.heldUp(w.uid, stripTown) || (rows.length ? null : { text: noRoad(q), wait: false }), verb = w.trip ? 'Reroute' : 'Send';
  const html = `<div class="mp-head"><b>${held ? `${api.wagonName(w)} cannot leave for ${api.townName(stripTown)}` : `${verb} ${api.wagonName(w)} to ${api.townName(stripTown)}`}</b>
      ${held && held.wait ? '<button class="btn" data-wait>Idle Pursuits</button>' : `<button class="btn" data-send ${held ? 'disabled' : ''}>${verb}</button>`}<button class="mp-x" data-close aria-label="Close routes">\u00d7</button></div>
    ${held ? `<p>${held.text}</p>` : `${snowNote(stripTown, picked.etaH)}<div class="mp-routes">${opts}</div>`}`;
  if (html !== lastStrip || strip.hidden) {
    const row = strip.querySelector('.mp-routes'), left = row ? row.scrollLeft : 0;
    lastStrip = html; strip.innerHTML = html;
    const next = strip.querySelector('.mp-routes'); if (next) next.scrollLeft = left;
  }
  strip.setAttribute('aria-label', `Routes to ${api.townName(stripTown)}`);
  strip.hidden = false;
}

/** How much of the map's bottom edge the card or the strip covers, in CSS pixels (0 when neither is on screen). */
export const dock = () => (strip ? Math.max(strip.offsetHeight, card.offsetHeight) : 0);

// The popup sits above its town, or below it near the top edge, and follows the map.
function place() {
  if (!popTown || pop.hidden) return;
  const p = screenPoint(popTown); if (!p) return;
  const w = pop.offsetWidth, h = pop.offsetHeight, W = area.clientWidth, H = area.clientHeight - dock();
  if (p.x < 0 || p.y < 0 || p.x > W || p.y > area.clientHeight) { closePopup(); return; } // panned out of view
  const y = p.top - h - 6 >= 6 ? p.top - h - 6 : p.bottom + 6;
  pop.style.left = `${Math.round(Math.max(6, Math.min(W - w - 6, p.x - w / 2)))}px`;
  pop.style.top = `${Math.round(Math.max(6, Math.min(H - h - 6, y)))}px`;
}
