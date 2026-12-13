// Status bar (top) and navigation (tabs). The status bar reads left to right: what you are doing, the date and the
// clock controls, then money and assets. The tabs switch the panel beside the map (or the sheet under it on a phone).
import { money, durH, ART } from './fmt.js';
import { formatDate } from '../clock.js';

const TABS = [['map', 'Map'], ['town', 'Town'], ['inventory', 'Inventory'], ['news', 'News'], ['fleet', 'Fleet'], ['holdings', 'Holdings'], ['schedule', 'Schedule']];
let api, el = {}, appRoot = null;

function show(root, id) {
  root.dataset.tab = id; // the stylesheet uses this: on a phone the 'map' tab hides the panel
  root.querySelectorAll('[data-panel]').forEach(p => { p.hidden = p.dataset.panel !== id; });
  root.querySelectorAll('[data-tab]').forEach(b => {
    if (b.dataset.tab === id) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  const panel = root.querySelector('#panel'); if (panel) panel.scrollTop = 0;
}

export function mount(root, state, a) {
  api = a; appRoot = root;
  const hud = root.querySelector('#hud'), tabs = root.querySelector('#tabs');
  hud.innerHTML = `
    <div class="sb-left"><button class="wag" data-cycle title="Switch wagon"><b></b><span></span></button></div>
    <div class="sb-center"><b class="date"></b><span class="speeds" role="group" aria-label="Game speed">
      <button data-speed="0" aria-label="Pause" title="Pause (space)">II</button><button data-speed="1" aria-label="Normal speed" title="Normal speed">\u25B6</button><button data-speed="2" aria-label="Fast" title="Fast">\u25B6\u25B6</button></span></div>
    <div class="sb-right"><span class="purse"><b class="cash"></b><small class="tot"></small></span><span class="assets"></span>
      <button class="gear" data-settings aria-label="Settings" title="Settings">\u2699</button></div>`;
  el = { date: hud.querySelector('.date'), speeds: hud.querySelectorAll('[data-speed]'), cash: hud.querySelector('.cash'), tot: hud.querySelector('.tot'),
         assets: hud.querySelector('.assets'), wag: hud.querySelector('.wag b'), where: hud.querySelector('.wag span') };
  hud.onclick = e => {
    const sp = e.target.closest('[data-speed]');
    if (sp) api.setSpeed(Number(sp.dataset.speed));
    else if (e.target.closest('[data-settings]')) api.openSettings();
    else if (e.target.closest('[data-cycle]')) api.cycleWagon();
  };
  tabs.innerHTML = TABS.map(([id, label]) =>
    `<button data-tab="${id}" title="${label}"><img src="${ART.tab(id)}" alt="" width="26" height="26" onerror="this.remove()"><span>${label}</span></button>`).join('');
  tabs.onclick = e => {
    const b = e.target.closest('[data-tab]'); if (!b) return;
    if (b.dataset.tab === 'map') api.selectTown(null, false); // the Map tab clears the picked town and returns to the map
    show(root, b.dataset.tab);
  };
  show(root, 'map');
}

export function showTab(id) { if (appRoot) show(appRoot, id); }

/** The tab on screen: 'map', 'town', ... */
export function currentTab() {
  const b = appRoot && appRoot.querySelector('[data-tab][aria-current]');
  return b ? b.dataset.tab : null;
}

export function update(state, now) {
  const w = api.activeWagon();
  el.date.textContent = formatDate(state.clock.hour);
  el.speeds.forEach(b => { if (Number(b.dataset.speed) === state.clock.speed) b.setAttribute('aria-pressed', 'true'); else b.removeAttribute('aria-pressed'); });
  const all = api.totalCash();
  el.cash.textContent = money(all);
  el.tot.textContent = state.wagons.length > 1 && w ? `This wagon ${money(w.cash || 0)}` : `Level ${state.level}`;
  el.assets.textContent = `${state.wagons.length} ${state.wagons.length === 1 ? 'wagon' : 'wagons'}`;
  el.wag.textContent = w ? api.wagonName(w) : 'No wagon';
  el.where.textContent = !w ? '' : w.trip
    ? `On the trail to ${api.townName(w.trip.to)}, ${durH(w.trip.eta_h - now)}`
    : `In ${api.townName(w.location)}`;
}
