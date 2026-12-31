// Status bar (top) and navigation (tabs). The status bar is one line: the date, where the current wagon is, and money.
// The button by the money switches between the cash on this wagon and all you have. The tabs switch the panel beside the map (on a phone: the sheet under it, or the whole page for a town and for Home).
import { money, upright, ART } from './fmt.js';
import { formatDate, dateOf } from '../clock.js';
import { toast } from './dialog.js';

const TABS = [['map', 'Map'], ['town', 'Town'], ['holdings', 'Freight'], ['news', 'Journal'], ['saloon', 'Idle Pursuits'], ['settings', 'Player']];
// The Freight tab (`holdings` in the code) holds these panels, with their own row of buttons at the top. It always opens on the first. Home is
// hidden until the letter from the family has come.
const HOLDINGS = [['fleet', 'Fleet', 'fleet'], ['inventory', 'Inventory', 'inventory'], ['home', 'Home', 'home']]; // [panel, label, icon]
const tabOf = id => HOLDINGS.some(([p]) => p === id) ? 'holdings' : id;
const SHORT_MONTHS = ['Jan.', 'Feb.', 'Mar.', 'Apr.', 'May', 'June', 'July', 'Aug.', 'Sept.', 'Oct.', 'Nov.', 'Dec.'];
const PURSE_KEY = 'dtd_purse_view'; // which money the bar shows: 'hand' (this wagon) or 'total' (every wagon and the safe)
let api, el = {}, appRoot = null, purse = 'hand';

function show(root, want) {
  const id = want === 'holdings' ? HOLDINGS[0][0] : want, tab = tabOf(id);
  root.dataset.tab = tab; // the stylesheet uses this: on a phone the 'map' tab hides the panel, and 'town' covers the map
  root.dataset.page = id; // 'home' covers it too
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
  try { if (localStorage.getItem(PURSE_KEY) === 'total') purse = 'total'; } catch (e) { /* storage unavailable */ }
  const hud = root.querySelector('#hud'), tabs = root.querySelector('#tabs');
  hud.innerHTML = `<b class="date"></b><button class="where" data-cycle><span></span><i></i></button>
    <span class="purse"><b class="cash"></b><button class="purse-btn" data-purse><img alt="" width="29" height="29"></button></span>`;
  el = { date: hud.querySelector('.date'), where: hud.querySelector('.where'), cash: hud.querySelector('.cash'), purse: hud.querySelector('.purse-btn') };
  hud.onclick = e => {
    if (e.target.closest('[data-purse]')) {
      purse = purse === 'hand' ? 'total' : 'hand';
      try { localStorage.setItem(PURSE_KEY, purse); } catch (err) { /* storage unavailable */ }
      api.redraw();
    } else if (e.target.closest('[data-cycle]')) { api.cycleWagon(); toast(api.wagonName(api.activeWagon())); } // two wagons can be in one town: say which this is
  };
  tabs.innerHTML = TABS.map(([id, label]) =>
    `<button data-tab="${id}" title="${label}"><img src="${ART.tab(id)}" alt="" width="43" height="36" onerror="this.remove()"><span>${label}</span></button>`).join('');
  tabs.onclick = e => {
    const b = e.target.closest('[data-tab]'); if (!b) return;
    if (b.dataset.tab === 'settings') { api.openSettings(); return; } // a screen over the game, not a panel: the tab you were on stays put
    // The Map tab clears the picked town. On a phone held upright it first brings back the map, with the town's card still on it.
    if (b.dataset.tab === 'map' && (!upright() || currentTab() === 'map')) api.selectTown(null, false);
    if (b.dataset.tab === 'news') { api.openJournal(''); return; } // always on its ribbons
    show(root, b.dataset.tab); api.redraw();
  };
  const sub = root.querySelector('#subnav');
  sub.innerHTML = HOLDINGS.map(([id, label, icon]) =>
    `<button data-sub="${id}"><img src="${ART.sub(icon)}" alt="" width="36" height="30" onerror="this.remove()"><span>${label}</span></button>`).join('');
  sub.onclick = e => { const b = e.target.closest('[data-sub]'); if (b) { show(root, b.dataset.sub); api.redraw(); } };
  el.home = sub.querySelector('[data-sub="home"]');
  show(root, 'map');
}

export function showTab(id) { if (appRoot) show(appRoot, id); }

/** The tab on screen: 'map', 'town', 'holdings', ... */
export function currentTab() {
  return appRoot ? appRoot.dataset.tab : null;
}

// "2 days", "5 hours": the bar has no room for more. The Town page has the exact time.
function roughly(hours) {
  const h = Math.max(1, Math.round(hours)), [n, unit] = h < 24 ? [h, 'hour'] : [Math.round(h / 24), 'day'];
  return `${n} ${unit}${n === 1 ? '' : 's'}`;
}

function setAttr(node, name, v) { if (node.getAttribute(name) !== v) node.setAttribute(name, v); }

export function update(state, now) {
  const w = api.activeWagon(), d = dateOf(state.clock.hour);
  el.home.hidden = !api.home().open;
  if (el.home.hidden && el.home.getAttribute('aria-current')) show(appRoot, 'fleet'); // another game was loaded
  el.date.textContent = `${SHORT_MONTHS[d.month - 1]} ${d.day}, ${d.year}`;
  setAttr(el.date, 'title', formatDate(state.clock.hour));
  const [place, eta] = !w ? ['No wagon', '']
    : w.trip ? [`To ${api.townName(w.trip.to)}`, `, ${roughly(w.trip.eta_h - now)}`]
    : w.loading ? ['Loading', `, ${roughly(w.loading.until - now)}`]
    : [api.townName(w.location), ''], where = place + eta;
  el.where.firstChild.textContent = place; // a long name is cut short before the time is
  el.where.lastChild.textContent = eta;
  el.where.disabled = state.wagons.length < 2;
  setAttr(el.where, 'aria-label', w ? `${api.wagonName(w)}: ${where}${el.where.disabled ? '' : '. Switch wagon'}` : where);
  setAttr(el.where, 'title', el.where.disabled ? (w ? api.wagonName(w) : '') : `${api.wagonName(w)} (tap to switch wagon)`);
  const all = purse === 'total';
  el.cash.textContent = money(all ? api.totalCash() : w ? w.cash || 0 : 0);
  setAttr(el.purse.firstChild, 'src', all ? ART.purse.total : ART.purse.hand);
  const label = all ? 'All your money. Show the cash on this wagon' : 'Cash on this wagon. Show all your money';
  setAttr(el.purse, 'aria-label', label); setAttr(el.purse, 'title', label);
}
