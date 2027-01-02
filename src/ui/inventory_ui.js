// Fleet panel: fleet, cargo and wagon shop.
// api needs: activeWagon(), setActiveWagon(uid), wagonName(w), townName(id), capacityFor(uid), cargoWeight(uid),
//            alongside(uid, goodId), data:{goods,wagons}, buyWagon(typeId) -> {ok, error?},
//            repairQuote(uid) -> {hp,max,full,inTown,canTravel,cost,healsPerDay}, repair(uid) -> {ok, cost?, error?},
//            guardQuote(uid) -> {guards,slots,cost,canHire,reason}, hireGuard(uid) -> {ok, cost?, error?},
//            moneyPartners(uid) -> [{uid,cash}], transferMoney(from,to,amount) -> {ok,error?},
//            openFreight(uid), sellQuote(uid) -> {ok,value,reason,receivers}, sellWagon(uid,toUid) -> {ok,value,carried,receiver,error?}
//            craftOf(uid), setCraft(uid, id), setCraftMaterial(uid, good)
import { money, lbs, num, durH, pretty, ART } from './fmt.js';
import { toast } from './dialog.js';

// Why a wagon cannot be sold (the reasons come from fleet.js sellQuote)
const NO_SALE = {
  LAST_WAGON: 'You can\u2019t sell your only wagon',
  NOT_IN_TOWN: 'Park this wagon in a town first',
  HAS_CARGO: 'Empty this wagon first',
  NO_PARTNER: 'Park another wagon here first', // it takes the money
};

const open = new Set(); // uids of the wagons whose cargo is unfolded: folded again when the player leaves Fleet
let found = null; // { uid, good } picked in Inventory: that row is tinted
let root, api, S, N = 0, last = '', note = { text: '', good: true }, confirmSell = null, moneyBox = null, dir = 'send', other = null;

export function mount(rootEl, state, a) {
  root = rootEl; api = a; S = state;
  root.innerHTML = '<p class="note" role="status"></p><div class="inv"></div>';
  root.onclick = e => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    if (b.dataset.sell) { // selling asks twice
      const can = api.sellQuote(b.dataset.sell);
      if (!can.ok) { confirmSell = null; toast(NO_SALE[can.reason] || 'This wagon can\u2019t be sold'); render(); return; }
      if (confirmSell !== b.dataset.sell) { confirmSell = b.dataset.sell; render(); return; }
      confirmSell = null;
      const q = api.sellQuote(b.dataset.sell);
      const w = S.wagons.find(x => x.uid === b.dataset.sell);
      const active = api.activeWagon();
      const to = q.receivers.includes(active && active.uid) ? active.uid : q.receivers[0];
      const name = w ? api.wagonName(w) : 'Wagon';
      const r = api.sellWagon(b.dataset.sell, to);
      note = r.ok
        ? { text: `Sold the ${name} for ${money(r.value)}.${r.carried ? ` The ${money(r.carried)} it carried went along.` : ''}${r.guardsLeft ? ` Its ${r.guardsLeft} guard${r.guardsLeft === 1 ? '' : 's'} went with it.` : ''}`, good: true }
        : { text: r.error, good: false };
    } else if (b.dataset.freight) { confirmSell = null; api.openFreight(b.dataset.freight); return; }
    else if (b.dataset.moneyfor) { openMoney(b.dataset.moneyfor); return; }
    else if (b.dataset.use) { confirmSell = null; api.setActiveWagon(b.dataset.use); }
    else if (b.dataset.cargo) { if (!open.delete(b.dataset.cargo)) open.add(b.dataset.cargo); }
    else if (b.dataset.craftset !== undefined) { const r = api.setCraft(b.dataset.craftfor, b.dataset.craftset || null); if (!r.ok) toast(r.error); }
    else if (b.dataset.craftmat !== undefined) { const r = api.setCraftMaterial(b.dataset.craftfor, b.dataset.craftmat || null); if (!r.ok) toast(r.error); }
    else if (b.dataset.hire) {
      const r = api.hireGuard(b.dataset.hire);
      note = r.ok ? { text: `Guard hired for ${money(r.cost)}.`, good: true } : { text: r.error || 'Could not hire a guard.', good: false };
    } else if (b.dataset.repair) {
      const r = api.repair(b.dataset.repair);
      note = r.ok ? { text: `Repaired for ${money(r.cost)}.`, good: true } : { text: r.error || 'Repair failed.', good: false };
    } else if (b.dataset.shop) {
      const r = api.buyWagon(b.dataset.shop);
      note = r.ok ? { text: 'Wagon purchased.', good: true } : { text: r.error || 'Purchase failed.', good: false };
    }
    render();
  };
  render();
}

/** Show one wagon in Fleet with its cargo unfolded and a good picked out (a place tapped in Inventory). */
export function reveal(uid, good) {
  api.showTab('fleet');
  open.add(uid); found = { uid, good };
  api.redraw();
  const panel = root.closest('#panel'), row = root.querySelector('.inv-cargo.found'), card = row && row.closest('.card');
  if (!card) return;
  const top = panel.getBoundingClientRect().top + panel.clientTop; // inside its frame
  panel.scrollTop += card.getBoundingClientRect().top - top - 8;
  const over = row.getBoundingClientRect().bottom - top - panel.clientHeight; // a long load on a small screen: the good matters most
  if (over > 0) panel.scrollTop += over + 8;
}

export function update(state, now) {
  S = state; N = now;
  if (root && root.closest('[data-panel]').hidden) { open.clear(); found = null; }
  render(); if (moneyBox) paintMoney(moneyUid);
}

function cargoRows(w) {
  const goods = Object.entries(w.cargo || {}).filter(([, q]) => q > 0), shown = open.has(w.uid);
  if (!goods.length) return '<small>No cargo</small>';
  if (found && found.uid === w.uid) goods.sort(([a], [b]) => (b === found.good) - (a === found.good)); // first, so that it shows together with Sell Goods
  const rows = !shown ? [] : goods.map(([id, q]) => {
    const g = api.data.goods.find(x => x.id === id) || { name: pretty(id), weight: 0 };
    const beside = api.alongside(w.uid, id).walking;
    return `<div class="row inv-cargo${found && found.uid === w.uid && found.good === id ? ' found' : ''}"><img src="${ART.good(id)}" alt="" width="40" height="40" onerror="this.style.visibility='hidden'">
      <div class="nm"><b>${g.name}</b><small>${num(q)} units, ${lbs(q * g.weight)}${beside ? `, ${beside} of them alongside` : ''}</small></div></div>`;
  });
  return `<button class="fl-fold" data-cargo="${w.uid}" aria-expanded="${shown}">Cargo: ${goods.length} ${goods.length === 1 ? 'good' : 'goods'}</button>${rows.join('')}`;
}

// What is made on this wagon while it travels. Picked in town, and it stays until it is changed.
function craftBox(w) {
  const c = api.craftOf(w.uid); if (!c) return '';
  const off = c.inTown ? '' : 'disabled', tog = (key, id, label, on) => `<button class="tog" data-craftfor="${w.uid}" data-${key}="${id}" aria-pressed="${on}" ${off}>${label}</button>`;
  const mat = c.materials && c.materials.find((m) => m.good === c.material), name = (m) => (api.data.goods.find((g) => g.id === m.good) || {}).name;
  const free = (c.crafts.find((x) => x.id === c.craft) || {}).free;
  const done = c.ready ? `${c.ready} ${c.ready === 1 ? 'piece' : 'pieces'} finished, to unpack in town. ` : '';
  return `<div class="fl-craft"><small>Craft on the road</small>
    <div class="togs" role="group" aria-label="Craft on the road">${tog('craftset', '', 'None', !c.craft)}${c.crafts.map((x) => tog('craftset', x.id, x.name, x.id === c.craft)).join('')}</div>
    ${c.craft ? `<small>${done}Next piece ${Math.floor(c.pct * 100)}% done.${c.inTown ? '' : ' Can be changed in town.'}</small>` : ''}
    ${c.materials ? `<small>Made from</small><div class="togs" role="group" aria-label="Made from">${tog('craftmat', '', free, !mat)}${c.materials.map((m) => tog('craftmat', m.good, `${name(m)} (${num(m.n)})`, mat === m)).join('')}</div>
      <small>${!mat ? 'This costs nothing. Goods from your warehouse give a better chance of a rare piece.' : mat.n ? `Each piece uses up one from the warehouse, and may become a rare ${mat.name.charAt(0).toLowerCase()}${mat.name.slice(1)}.` : 'None left in the warehouse. The work goes on without, with the usual chance of a rare piece.'}</small>` : ''}</div>`;
}

function render() {
  if (!root) return;
  const active = api.activeWagon();
  const fleet = S.wagons.map(w => {
    const cap = api.capacityFor(w.uid), load = api.cargoWeight(w.uid), isActive = active && active.uid === w.uid;
    const where = w.trip ? `To ${api.townName(w.trip.to)}, ${durH(w.trip.eta_h - N)}` : `${w.loading ? 'Loading in' : 'In'} ${api.townName(w.location)}`;
    const slots = (api.data.wagons.find(x => x.id === w.type_id) || {}).guard_slots || 0;
    const gq = api.guardQuote(w.uid);
    const hire = gq && gq.slots > 0 && gq.guards < gq.slots && !w.trip
      ? `<div class="card-h"><small>Guards may desert in boom towns.</small>
          <button class="px" data-hire="${w.uid}" ${gq.canHire ? '' : 'disabled'}><span>Hire guard</span><b>${money(gq.cost)}</b></button></div>`
      : '';
    // sell, transfer money, repair: always the same three in one line, greyed out when they cannot be used (Repair is also in Current Freight: market_ui.js)
    // (Sell Wagon can still be tapped then: it says why)
    const sq = api.sellQuote(w.uid), q = api.repairQuote(w.uid);
    const canFix = q && !q.full && q.inTown && (w.cash || 0) >= q.cost;
    const acts = `<div class="fl-acts"><button class="px" data-sell="${w.uid}" ${sq.ok ? '' : 'aria-disabled="true"'}><span>${confirmSell === w.uid ? 'Tap to confirm' : 'Sell Wagon'}</span><b>${money(sq.value || 0)}</b></button>
        <button class="px" data-moneyfor="${w.uid}" ${api.moneyPartners(w.uid).length ? '' : 'disabled'}><span>Transfer $</span></button>
        <button class="px" data-repair="${w.uid}" ${canFix ? '' : 'disabled'}><span>Repair</span><b>${money(q ? q.cost : 0)}</b></button></div>`;
    return `<section class="card"><div class="card-h"><h3>${api.wagonName(w)}</h3>
        <button class="btn sell-goods" data-freight="${w.uid}" ${w.trip ? 'disabled' : ''}>Sell Goods</button>
        <button class="btn" data-use="${w.uid}" ${isActive ? 'disabled' : ''}>${isActive ? 'Active' : 'Switch'}</button></div>
      <small>${where} | Condition ${num(q ? q.hp : w.hp)}/${num(q ? q.max : w.hp)} | Guards ${w.guards}/${slots}</small>
      <div class="cap" role="img" aria-label="Load ${lbs(load)} of ${lbs(cap)}"><i style="width:${Math.min(100, load / cap * 100)}%"></i></div>
      <small>Load ${lbs(load)} of ${lbs(cap)}${Number.isFinite(api.volumeFor(w.uid)) ? ` | ${num(api.cargoVolume(w.uid))} of ${num(api.volumeFor(w.uid))} cu ft` : ''}</small>
      <small class="cash-line">Money on this wagon: <b>${money(w.cash || 0)}</b> | Wages and feed: ${money(Math.round(api.upkeep(w.uid).total * 100) / 100)} a day${api.owed(w.uid) > 0 ? ` | <b class="neg">Owed: ${money(api.owed(w.uid))}</b>` : ''}</small>${hire}${acts}${craftBox(w)}${cargoRows(w)}</section>`;
  }).join('') || '<p class="empty">You have no wagons.</p>';

  const shop = api.data.wagons.map(t => {
    const buyer = api.activeWagon();
    const poor = !buyer || (buyer.cash || 0) < t.cost || !buyer.location || Boolean(buyer.trip);
    return `<div class="row inv-shop"><div class="nm"><b>${t.name}</b>
        <small>${lbs(t.capacity)}, ${t.speed_mph} mph</small><small>${t.trades}</small></div>
      <button class="px" data-shop="${t.id}" ${poor ? 'disabled' : ''}><span>Buy</span><b>${money(t.cost)}</b></button></div>`;
  }).join('');

  const buyerW = api.activeWagon();
  const shopNote = buyerW ? `<p class="cash-line"><small>Bought with the active wagon's money (<b>${money(buyerW.cash || 0)}</b>) while it is parked in a town. A new wagon starts with no money of its own.</small></p>` : '';
  const html = `${fleet}<h2 class="sec">Wagon shop</h2>${shopNote}${shop}`;
  const key = html + note.text + note.good + (confirmSell || '');
  if (key === last) return;
  last = key;
  root.querySelector('.inv').innerHTML = html;
  const n = root.querySelector('.note'); n.textContent = note.text; n.className = 'note ' + (note.good ? 'pos' : 'neg');
}

// ---- move money between wagons parked in the same town ----
// Buttons only, no typing: this tab refreshes every second while a wagon travels, which would wipe a text field.
function closeMoney() { if (moneyBox) { moneyBox.remove(); moneyBox = null; } }

function openMoney(uid) {
  closeMoney();
  moneyUid = uid;
  dir = 'send'; other = null;
  moneyBox = document.createElement('div');
  moneyBox.className = 'modal moneybox';
  moneyBox.setAttribute('role', 'dialog'); moneyBox.setAttribute('aria-label', 'Move money');
  moneyBox.onclick = (e) => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    if (b.dataset.close) { closeMoney(); render(); return; }
    if (b.dataset.dir) dir = b.dataset.dir;
    else if (b.dataset.other) other = b.dataset.other;
    else if (b.dataset.amt) {
      const from = dir === 'send' ? uid : other, to = dir === 'send' ? other : uid;
      const have = api.wagonCash(from);
      const amount = b.dataset.amt === 'all' ? have : b.dataset.amt === 'half' ? Math.floor(have / 2) : +b.dataset.amt;
      const r = api.transferMoney(from, to, amount);
      moneyNote = r.ok ? { text: `Moved ${money(r.moved)}.`, good: true } : { text: r.error, good: false };
    }
    paintMoney(uid);
  };
  moneyNote = { text: '', good: true }; moneyLast = '';
  document.body.appendChild(moneyBox);
  paintMoney(uid);
}
let moneyNote = { text: '', good: true }, moneyUid = null, moneyLast = '';

function paintMoney(uid) {
  if (!moneyBox) return;
  const me = S.wagons.find(w => w.uid === uid);
  const partners = api.moneyPartners(uid);
  if (!me || !partners.length) { closeMoney(); render(); return; } // the wagons are no longer together
  if (!other || !partners.some(p => p.uid === other)) other = partners[0].uid;
  const their = S.wagons.find(w => w.uid === other);
  const from = dir === 'send' ? uid : other;
  const have = api.wagonCash(from);
  const amts = [100, 500, 1000, 5000].map(a => `<button class="btn alt" data-amt="${a}" ${have >= a ? '' : 'disabled'}>${money(a)}</button>`).join('');
  const html = `<div class="box"><h3>Move money</h3>
    <p><b>${api.wagonName(me)}</b>: ${money(api.wagonCash(uid))}</p>
    ${partners.length > 1 ? `<div class="opts" role="group" aria-label="Other wagon">${partners.map(p => { const pw = S.wagons.find(w => w.uid === p.uid); return `<button class="btn alt" data-other="${p.uid}" aria-pressed="${p.uid === other}">${api.wagonName(pw)} ${money(p.cash)}</button>`; }).join('')}</div>`
      : `<p><b>${api.wagonName(their)}</b>: ${money(api.wagonCash(other))}</p>`}
    <div class="opts" role="group" aria-label="Direction">
      <button class="btn alt" data-dir="send" aria-pressed="${dir === 'send'}">Send to ${partners.length > 1 ? 'it' : 'the other'}</button>
      <button class="btn alt" data-dir="take" aria-pressed="${dir === 'take'}">Take from ${partners.length > 1 ? 'it' : 'the other'}</button></div>
    <p class="sub">${dir === 'send' ? 'From' : 'From the other wagon:'} ${money(have)} available</p>
    <div class="opts">${amts}
      <button class="btn alt" data-amt="half" ${have >= 2 ? '' : 'disabled'}>Half</button>
      <button class="btn" data-amt="all" ${have > 0 ? '' : 'disabled'}>All ${money(have)}</button></div>
    <p class="note ${moneyNote.good ? 'pos' : 'neg'}" role="status">${moneyNote.text}</p>
    <div class="acts"><button class="btn alt" data-close="1">Done</button></div></div>`;
  if (html === moneyLast) return; // drawn anew at every tick, a click begun on the old button would be lost
  moneyLast = html; moneyBox.innerHTML = html;
}
