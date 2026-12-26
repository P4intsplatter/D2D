// Status bar (top) and navigation (tabs). The status bar reads left to right: what you are doing, the date and the
// clock button, then money and assets. The tabs switch the panel beside the map (or the sheet under it on a phone).
import { money, durH, ART } from './fmt.js';
import { formatDate } from '../clock.js';

const TABS = [['map', 'Map'], ['town', 'Town'], ['holdings', 'Holdings'], ['news', 'Notebook'], ['saloon', 'Idle Pursuits'], ['settings', 'Settings']];
// The Holdings tab holds these panels, with their own row of buttons at the top. It always opens on the first. Home is
// hidden until the letter from the family has come; it borrows the Town icon until it has one of its own.
const HOLDINGS = [['fleet', 'Fleet', 'fleet'], ['inventory', 'Inventory', 'inventory'], ['home', 'Home', 'town']]; // [panel, label, icon]
const tabOf = id => HOLDINGS.some(([p]) => p === id) ? 'holdings' : id;
let api, el = {}, appRoot = null;

function show(root, want) {
  const id = want === 'holdings' ? HOLDINGS[0][0] : want, tab = tabOf(id);
  root.dataset.tab = tab; // the stylesheet uses this: on a phone the 'map' tab hides the panel
  root.querySelectorAll('[data-panel]').forEach(p => { p.hidden = p.dataset.panel !== id; });
  root.querySelectorAll('[data-tab]').forEach(b => {
    if (b.dataset.tab === tab) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  root.querySelector('#subnav').hidden = tab !== 'holdings';
  root.querySelectorAll('[data-sub]').forEach(b => {
    if (b.dataset.sub === id) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  const panel = root.querySelector('#panel'); if (panel) panel.scrollTop = 0;
}

export function mount(root, state, a) {
  api = a; appRoot = root;
  const hud = root.querySelector('#hud'), tabs = root.querySelector('#tabs');
  hud.innerHTML = `
    <div class="sb-left"><button class="wag" data-cycle title="Switch wagon"><b></b><span></span></button></div>
    <div class="sb-center"><b class="date"></b><button class="go" data-go title="Space bar"></button></div>
    <div class="sb-right"><span class="purse"><b class="cash"></b><small class="tot"></small></span><span class="assets"></span></div>`;
  el = { date: hud.querySelector('.date'), go: hud.querySelector('.go'), cash: hud.querySelector('.cash'), tot: hud.querySelector('.tot'),
         assets: hud.querySelector('.assets'), wag: hud.querySelector('.wag b'), where: hud.querySelector('.wag span') };
  hud.onclick = e => {
    if (e.target.closest('[data-go]')) api.go();
    else if (e.target.closest('[data-cycle]')) api.cycleWagon();
  };
  tabs.innerHTML = TABS.map(([id, label]) =>
    `<button data-tab="${id}" title="${label}"><img src="${ART.tab(id)}" alt="" width="26" height="26" onerror="this.remove()"><span>${label}</span></button>`).join('');
  tabs.onclick = e => {
    const b = e.target.closest('[data-tab]'); if (!b) return;
    if (b.dataset.tab === 'settings') { api.openSettings(); return; } // a screen over the game, not a panel: the tab you were on stays put
    if (b.dataset.tab === 'map') api.selectTown(null, false); // the Map tab clears the picked town and returns to the map
    show(root, b.dataset.tab); api.redraw();
  };
  const sub = root.querySelector('#subnav');
  sub.innerHTML = HOLDINGS.map(([id, label, icon]) =>
    `<button data-sub="${id}"><img src="${ART.tab(icon)}" alt="" width="22" height="22" onerror="this.remove()"><span>${label}</span></button>`).join('');
  sub.onclick = e => { const b = e.target.closest('[data-sub]'); if (b) { show(root, b.dataset.sub); api.redraw(); } };
  el.home = sub.querySelector('[data-sub="home"]');
  show(root, 'map');
}

export function showTab(id) { if (appRoot) show(appRoot, id); }

/** The tab on screen: 'map', 'town', 'holdings', ... */
export function currentTab() {
  return appRoot ? appRoot.dataset.tab : null;
}

export function update(state, now) {
  const w = api.activeWagon();
  el.home.hidden = !api.home().open;
  if (el.home.hidden && el.home.getAttribute('aria-current')) show(appRoot, 'fleet'); // another game was loaded
  el.date.textContent = formatDate(state.clock.hour);
  const { travel, going } = api.goAction();
  el.go.textContent = travel ? 'Wagons ho!' : 'Wait a day';
  el.go.disabled = going; // already under way: the clock stops by itself
  const all = api.totalCash();
  el.cash.textContent = money(all);
  el.tot.textContent = w && (state.wagons.length > 1 || all !== w.cash) ? `This wagon ${money(w.cash || 0)}` : `Level ${state.level}`;
  el.assets.textContent = `${state.wagons.length} ${state.wagons.length === 1 ? 'wagon' : 'wagons'}`;
  el.wag.textContent = w ? api.wagonName(w) : 'No wagon';
  el.where.textContent = !w ? '' : w.trip
    ? `On the trail to ${api.townName(w.trip.to)}, ${durH(w.trip.eta_h - now)}`
    : w.loading ? `Loading for ${api.townName(w.loading.to)}, ${durH(w.loading.until - now)}`
    : `In ${api.townName(w.location)}`;
}
