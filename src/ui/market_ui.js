// The market inside the Town panel (shown when the active wagon is parked in the town). It opens on the town's five places
// (data/locales.json), its Contracts (the bulletin board) and Current Freight; picking one shows its goods, or the notices. Current Freight
// is about the wagon: its load, the docks, repairs, and one of two lists of goods from every place at once (what is aboard, or what is made here).
// Quantities: each good has a small − n + stepper. Buying is instant (the goods are loaded when the wagon leaves:
// town_ui.js); a big sale needs dock time and asks whether to hire hands. While timed work is running, buying and selling are switched off so the queue stays short.
// api needs: activeWagon, getPrice, quoteLot, quoteOrder, order, jobsOf, cancelOrder, moveOrder, produces, places, storage, dockRate,
//            loadRate, capacityFor, volumeFor, cargoWeight, cargoVolume, workAt, wagonName, townName, openLedger, contracts,
//            acceptContract, canBuy, wagonFor, hats, hatEdge, hatsForSale, wearHat, buyHat, repairQuote, repair, data.goods
// Goods the wagon may not buy (haul.js) are not listed, unless some are aboard: those can be sold.
import { money, lbs, num, units, durH, ART } from './fmt.js';
import { jobsHtml, jobsClick } from './jobs_view.js';
import { ask, toast } from './dialog.js';
import * as contractsUi from './contracts_ui.js';

const LIMIT_MARGIN = 0.3; // default price limit: stop if the price moves 30% against you

let root, api, S, N = 0, view = 'wagon'; // Current Freight's list: 'wagon' (what is aboard) or 'here' (what the town makes), never both
let note = { text: '', good: true }, last = '', parts = {}, townKey = null;
const BOARD = 'board'; // Contracts, the town's bulletin board: a place with work instead of goods
const FREIGHT = 'freight'; // Current Freight: the wagon itself
let place = null; // id of the place being visited, or null at the list of places
const qtys = new Map(); // good id -> how many the stepper is set to

const pct = (a, b) => (b > 0 ? Math.round((a / b) * 100) : 0);

export function mount(rootEl, state, a) {
  root = rootEl; api = a; S = state;
  root.innerHTML = `<div class="mk-top"></div><div class="mk-place"></div>
    <div class="filters" role="group" aria-label="What to show">
      <button class="tog" data-view="wagon">On my wagon</button><button class="tog" data-view="here">Made here</button></div>
    <p class="note" role="status"></p><div class="mk-jobs"></div><div class="mk-list"></div>`;
  const [top, head, filters, nt, jobsEl, list] = root.children;
  parts = { top, head, filters, nt, jobsEl, list };
  root.onclick = async e => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    if (b.dataset.place !== undefined) { visit(b.dataset.place || null); return; }
    if (b.dataset.view) view = b.dataset.view;
    else if (b.dataset.repair !== undefined) {
      const r = api.repair(api.activeWagon().uid); note = r.ok ? { text: `Repaired for ${money(r.cost)}.`, good: true } : { text: r.error || 'Repair failed.', good: false };
    } else if (b.dataset.cancel || b.dataset.move) {
      jobsClick(api, api.activeWagon().uid, b);
      if (b.dataset.cancel) note = { text: 'Cancelled. Goods and money already moved stay where they are.', good: true };
    } else if (b.dataset.stopload !== undefined) {
      const r = api.stopLoading(api.activeWagon().uid); note = r.ok ? { text: 'Loading stopped. The goods are still yours, but have to be loaded from the start.', good: true } : { text: r.error, good: false };
    } else if (b.dataset.sundries !== undefined) {
      const r = api.sellSundries(api.activeWagon().uid); note = r.ok ? { text: `Sold ${r.bundles} ${r.bundles === 1 ? 'bundle' : 'bundles'} of sundries for ${money(r.money)}.`, good: true } : { text: r.error, good: false };
    } else if (b.dataset.q) {
      const [gid, how] = b.dataset.q.split(',');
      const w = api.activeWagon();
      const cur = qtys.get(gid) || 1;
      if (how === 'max') qtys.set(gid, Math.max(1, open(w, gid) ? maxBuy(w, gid) : 0, queuedFree(w, gid))); // as many as you could buy, or all you carry: each button uses what it can
      else qtys.set(gid, Math.max(1, cur + (+how)));
    } else if (b.dataset.hat !== undefined) {
      const r = api.wearHat(api.activeWagon().uid, b.dataset.hat || null); note = { text: r.ok ? '' : r.error, good: r.ok };
      render();
      const again = parts.list.querySelector(`[data-hat="${b.dataset.hat}"]`); if (again) again.focus({ preventScroll: true });
      return;
    } else if (b.dataset.buyhat) {
      const h = api.hatsForSale(place).find(x => x.id === b.dataset.buyhat), r = api.buyHat(api.activeWagon().uid, b.dataset.buyhat);
      note = r.ok ? { text: `${h.name} bought for ${money(r.price)}. ${r.worn ? 'You have it on.' : 'You have traded here already, so wear it from the next town.'}`, good: true } : { text: r.error, good: false };
    } else if (b.dataset.accept) {
      const r = api.acceptContract(b.dataset.accept);
      note = r.ok ? { text: 'Contract accepted. It is in your Notebook.', good: true } : { text: r.error || 'Could not accept.', good: false };
    } else if (b.dataset.act) await trade(b.dataset.act, b.dataset.good);
    render();
  };
  render();
}

export function update(state, now) { S = state; N = now; render(); }

// Walk into a place, or back out to the list (null). The view moves to it, and so does the keyboard focus.
function visit(id) {
  const was = place;
  place = id; note = { text: '', good: true };
  if (id === FREIGHT) view = 'wagon'; // it always opens on what is aboard
  render();
  const el = id ? parts.head : parts.list, panel = root.closest('#panel');
  if (panel) panel.scrollTop += el.getBoundingClientRect().top - panel.getBoundingClientRect().top;
  const f = id ? parts.head.querySelector('button') : parts.list.querySelector(`[data-place="${was}"]`);
  if (f) f.focus({ preventScroll: true });
}

const open = (w, gid) => api.canBuy(w.uid, gid); // may this wagon buy it at all?
const goodName = (gid) => api.data.goods.find(g => g.id === gid).name;

// ---- hats (data/hats.json) ----
const signed = (edge) => `${Math.round(Math.abs(edge) * 100)}% ${edge > 0 ? 'better' : 'worse'}`;
const edgeText = (edge) => `<b class="${edge > 0 ? 'pos' : 'neg'}">prices ${signed(edge)}</b>`;
// "General Store prices 5% better, Pawnbroker 5% worse"
function hatDoes(h) {
  const name = (id) => (api.places(api.activeWagon().location).find(p => p.id === id) || {}).name;
  return !h.pct ? 'Only for looks' : `${name(h.better)} prices ${h.pct}% better${h.worse ? `, ${name(h.worse)} ${h.pct}% worse` : ''}`;
}
// Your hats, above the places. Nothing until you own one.
function hatRack(w) {
  const { owned, worn, settled } = api.hats(w.uid);
  if (!owned.length) return '';
  const one = (id, name, pic) => `<button class="hat" data-hat="${id}" aria-pressed="${id === (worn ? worn.id : '')}" ${settled ? 'disabled' : ''}>${pic}<span>${name}</span></button>`;
  return `<div class="hats" role="group" aria-label="Your hats">${one('', 'No hat', '<i aria-hidden="true"></i>')}${owned.map(h => one(h.id, h.name, `<img src="${ART.hat(h.id)}" alt="" width="48" height="48">`)).join('')}</div>
    <p class="hat-line">${worn ? `<b>${worn.name}:</b> ${hatDoes(worn)}. ` : ''}${settled ? 'You have traded here, so it is settled until you leave.' : 'Change it as you like until your first trade here.'}</p>`;
}
// Hats this place sells: the ones that help go above its goods, the ones for looks below.
const hatShop = (w, list) => list.map(h => `<div class="row hat-row"><img src="${ART.hat(h.id)}" alt="" width="48" height="48">
    <div class="nm"><b>${h.name}</b><small>${h.about}</small><small>${hatDoes(h)}</small></div>
    <button class="px" data-act="buy" data-buyhat="${h.id}" ${(w.cash || 0) < h.price ? 'disabled' : ''}><span>Buy</span><b>${money(h.price)}</b></button></div>`).join('');

// The five places, then the board and Current Freight side by side. The big one (what the town is known for: locales.js) comes first and gets the full width.
function placeCards(w, places, stock) {
  const posted = api.contracts(N, w.location).available.length;
  const use = places.filter(p => p.goods.some(g => open(w, g) || (w.cargo[g] || 0) > 0)); // a place with nothing for this wagon is not shown
  const worn = api.hats(w.uid).worn;
  return `${hatRack(w)}<div class="places">${use.sort((a, b) => b.big - a.big).map(p => {
    const n = p.goods.filter(g => open(w, g) && units(stock[g]) > 0).length, own = p.goods.filter(g => (w.cargo[g] || 0) > 0), made = p.made.filter(g => open(w, g)), hat = api.hatsForSale(p.id).length, edge = worn ? api.hatEdge(worn.id, p.id) : 0;
    return `<button class="place${p.big ? ' big' : ''}" data-place="${p.id}" ${n || own.length || hat ? '' : 'disabled'}><img src="${ART.good(p.sign)}" alt="" width="40" height="40">
      <span><b>${p.name}</b><small>${n ? `${n} ${n === 1 ? 'good' : 'goods'} for sale` : hat ? 'Only hats for sale' : 'Nothing for sale'}</small>${edge ? `<small>Your hat: ${edgeText(edge)}</small>` : ''}${p.big && made.length ? `<small>Made here: ${made.map(goodName).join(', ')}</small>` : ''}${own.length ? `<small class="own">On your wagon: ${own.length === 1 ? goodName(own[0]) : `${own.length} goods`}</small>` : ''}</span></button>`;
  }).join('')}<button class="place board" data-place="${BOARD}" ${posted ? '' : 'disabled'}><img src="${ART.board}" alt="" width="40" height="40">
      <span><b>Contracts</b><small>${posted ? `${posted} ${posted === 1 ? 'contract' : 'contracts'} posted` : 'Nothing posted'}</small></span></button>
    <button class="place" data-place="${FREIGHT}"><img src="${ART.freight}" alt="" width="40" height="40">
      <span><b>Current Freight</b><small>${num(api.cargoWeight(w.uid))} of ${lbs(api.capacityFor(w.uid))}</small></span></button></div>`;
}

// Current Freight: how full the wagon is, what the docks and the warehouse can take, sundries to sell, and repairs.
function freight(w) {
  const cap = api.capacityFor(w.uid), load = api.cargoWeight(w.uid);
  const vcap = api.volumeFor(w.uid), vload = api.cargoVolume(w.uid);
  const room = api.storage(w.location), act = api.workAt(w.location), crowd = act.working + act.waiting + act.blocked;
  const lq = api.loadQuote(w.uid), sd = api.sundries(w.uid), rq = api.repairQuote(w.uid);
  return `<p><b>${api.wagonName(w)} is here.</b></p>
    <div class="cap" role="img" aria-label="Load ${lbs(load)} of ${lbs(cap)}"><i style="width:${Math.min(100, load / cap * 100)}%"></i></div>
    <small>Weight ${lbs(load)} of ${lbs(cap)}${Number.isFinite(vcap) ? ` | Space ${num(vload)} of ${num(vcap)} cu ft` : ''}</small>
    <small>Docks handle ${num(api.dockRate(w.location))} lb/h (your crew ${num(api.loadRate(w.uid))} lb/h)${crowd > 1 ? ` | ${crowd} of your wagons are working here` : ''}</small>
    <small>Town warehouse ${pct(room.used, room.capacity)}% full</small>${!w.loading && lq.needed ? `
    <small>To load when you leave: ${lbs(lq.lbs)}, about ${durH(lq.hours)} for your crew</small>` : ''}
    <div class="card-h fr-fix"><small>Condition ${num(rq.hp)}/${num(rq.max)}</small><button class="px" data-repair ${!rq.full && (w.cash || 0) >= rq.cost ? '' : 'disabled'}><span>Repair wagon</span><b>${money(rq.cost)}</b></button></div>${!sd.bundles ? '' : `
    <div class="busy-note card-h"><span><b>Sundries:</b> ${sd.bundles} ${sd.bundles === 1 ? 'bundle' : 'bundles'}${sd.sellable < sd.bundles ? `, ${sd.sellable ? 'some' : 'all'} packed here (sell in another town)` : ''}</span>${sd.sellable ? `<button class="btn" data-sundries>Sell ${sd.sellable} for ${money(sd.value)}</button>` : ''}</div>`}`;
}

const queuedFree = (w, gid) => (w.cargo[gid] || 0) - (w.jobs || []).filter(j => (j.kind === 'sell' || j.kind === 'store') && j.good === gid).reduce((n, j) => n + j.qty, 0);

// How many more of a good fit on the wagon, by pounds and cubic feet.
function roomFor(w, gid) {
  const g = api.data.goods.find(x => x.id === gid);
  const byW = Math.floor((api.capacityFor(w.uid) - api.cargoWeight(w.uid)) / Math.max(1, g.weight));
  const vol = api.volumeFor(w.uid), gv = Number(g.volume) || 0;
  const byV = gv > 0 && Number.isFinite(vol) ? Math.floor((vol - api.cargoVolume(w.uid)) / gv) : Infinity;
  return Math.max(0, Math.min(byW, byV));
}

// The most of a good the wagon could load right now: stock, space and money all count.
function maxBuy(w, gid) {
  const avail = units(S.towns[w.location].stock[gid]);
  const price = Math.max(1, api.getPrice(w.location, gid, 'buy', w.uid));
  const byC = Math.floor((Math.max(0, w.cash || 0)) / price);
  return Math.max(0, Math.min(avail, roomFor(w, gid), byC));
}

async function trade(kind, gid) {
  const w = api.activeWagon();
  const buy = kind === 'buy';
  const want = qtys.get(gid) || 1;
  const q = Math.min(want, buy ? maxBuy(w, gid) : queuedFree(w, gid));
  if (q < 1) {
    if (buy && roomFor(w, gid) < 1) toast('Wagon overloaded');
    note = { text: buy ? 'There is no room, money or stock for that.' : 'Nothing left to sell.', good: false };
    return;
  }
  const g = api.data.goods.find(x => x.id === gid);
  const price = api.getPrice(w.location, gid, buy ? 'buy' : 'sell', w.uid);
  const limit = Math.max(1, buy ? Math.ceil(price * (1 + LIMIT_MARGIN)) : Math.floor(price * (1 - LIMIT_MARGIN)));
  const quote = api.quoteOrder(w.uid, kind, gid, q);
  let hands = false;
  if (quote.ok && quote.timed > 0) { // a big deal: the first few items go at once, the rest takes dock time
    const saves = quote.handsHours < quote.hours; // hired hands are only worth offering when they save time
    const choice = await ask({
      title: 'That is a big load',
      body: `${quote.instant} ${quote.instant === 1 ? 'item is' : 'items are'} ${buy ? 'loaded' : 'unloaded'} at once. The other ${quote.timed} take about <b>${durH(quote.hours)}</b> with your own crew${saves ? `. Hired hands do it in about <b>${durH(quote.handsHours)}</b>` : ''}.`,
      choices: [
        ...(saves ? [{ label: `Hire hands (${money(quote.handsCost)}), about ${durH(quote.handsHours)}`, value: 'hands', disabled: (w.cash || 0) < quote.handsCost }] : []),
        { label: `${saves ? 'Use my own crew' : 'Go ahead'}, about ${durH(quote.hours)}`, value: 'crew', alt: saves },
        { label: 'Cancel', value: null, alt: true },
      ],
    });
    if (!choice) return;
    hands = choice === 'hands';
  }
  const r = api.order(w.uid, kind, gid, q, limit, { hands });
  if (!r.ok) { note = { text: r.error || 'Could not do that.', good: false }; return; }
  if (!buy && quote.ok && quote.units < q) toast('Town warehouse is full'); // what does not fit waits
  const done = r.instant.units, verb = buy ? 'Bought' : 'Sold';
  note = r.timed > 0
    ? { text: `${done ? `${verb} ${done} at once. ` : ''}${r.timed} more ${buy ? 'loading' : 'unloading'}${hands ? ' with hired hands' : ''}: the clock is running until it is done.`, good: true }
    : { text: `${verb} ${done} ${g.name} for ${money(Math.round(r.instant.money))}.`, good: true };
}

// Inside a place: what the hat you have on does here.
function hatHere(w, at) {
  const { worn } = api.hats(w.uid), edge = worn ? api.hatEdge(worn.id, at.id) : 0;
  return edge ? `<p class="hat-here"><img src="${ART.hat(worn.id)}" alt="" width="36" height="36"><span>Your ${worn.name} ${edge > 0 ? 'goes down well here' : 'looks out of place here'}: ${edgeText(edge)}.</span></p>` : '';
}

function render() {
  if (!root) return;
  for (const b of parts.filters.children) b.setAttribute('aria-pressed', String(b.dataset.view === view));
  const w = api.activeWagon();
  let top = '', head = '', list = '', jobs = '';
  if (w && w.location !== townKey) { townKey = w.location; qtys.clear(); place = null; }
  if (!w) top = '<h2>No wagon</h2><p>Buy a wagon to start trading.</p>';
  else if (w.trip) {
    top = `<h2>On the trail</h2><p>${api.wagonName(w)} reaches ${api.townName(w.trip.to)} in ${durH(w.trip.eta_h - N)}. Trading opens when it arrives.</p>`;
  } else {
    const jl = api.jobsOf(w.uid);
    const busy = api.isWorking(w.uid) || Boolean(w.loading);
    // only while something is going on, and then in every place: it is why Buy and Sell are switched off
    top = w.loading ? `<div class="busy-note card-h"><span><b>Loading for ${api.townName(w.loading.to)}</b>, ${durH(w.loading.until - N)} to go. Buying and selling are switched off.</span><button class="btn alt" data-stopload>Stop loading</button></div>`
      : busy ? '<p class="busy-note"><b>Handling in progress.</b> Buying and selling are switched off until it finishes (or you cancel it).</p>'
      : jl.length ? '<p class="busy-note">An earlier order is waiting for its price. You can place another, or cancel it below.</p>' : '';
    jobs = jobsHtml(api, jl);
    const stock = S.towns[w.location].stock;
    const places = api.places(w.location), at = places.find(p => p.id === place), onBoard = place === BOARD, onFreight = place === FREIGHT;
    if (onFreight) head = `<div class="card-h"><h3>Current Freight</h3><button class="btn alt" data-place="">Return to Town Center</button></div>${freight(w)}`;
    if (onBoard) head = `<div class="card-h"><h3>Contracts</h3><button class="btn alt" data-place="">Return to Town Center</button></div><p class="sub">Freight wanted out of ${api.townName(w.location)}. You supply the goods.</p>`;
    if (at) head = `<div class="card-h"><h3>${at.name}</h3><button class="btn alt" data-place="">Return to Town Center</button></div><p class="sub">${at.about}</p>${hatHere(w, at)}`;
    const shown = api.data.goods.filter(g => ((units(stock[g.id]) > 0 && open(w, g.id)) || (w.cargo[g.id] || 0) > 0)
      && (at ? at.goods.includes(g.id) : onFreight && (view === 'wagon' ? (w.cargo[g.id] || 0) > 0 : api.produces(w.location, g.id))));
    const sold = at ? api.hatsForSale(at.id) : [], helps = sold.filter(h => h.pct), looks = sold.filter(h => !h.pct);
    list = onBoard ? contractsUi.board(api, w.location, N) : !at && !onFreight ? placeCards(w, places, stock) : hatShop(w, helps) + (shown.map(g => {
      const own = w.cargo[g.id] || 0;
      const free = queuedFree(w, g.id);
      const avail = units(stock[g.id]), may = open(w, g.id);
      const q = qtys.get(g.id) || 1;
      const buyQ = Math.min(q, Math.max(1, maxBuy(w, g.id) || 1)), sellN = Math.min(q, Math.max(1, free));
      const paid = own ? ` <span class="paid">(bought at ${Number(w.cost && w.cost[g.id]) > 0 ? '$' + num(w.cost[g.id]) : '?'})</span>` : '';
      const sellQ = api.quoteLot(w.location, g.id, sellN, 'sell', w.uid);
      const sellNote = sellQ.units > 1 ? `avg ${money(Math.round(sellQ.avg))}` : '';
      return `<div class="row"><img src="${ART.good(g.id)}" alt="" width="40" height="40" onerror="this.style.visibility='hidden'">
        <div class="nm"><b>${g.name}</b><small>${may ? `For sale: ${num(avail)}${api.produces(w.location, g.id) ? ' (made here)' : ''}` : `To buy more, you need a ${api.wagonFor(g.id)}`}</small><small>On wagon: ${num(own)}${paid}</small>
          <span class="qty" role="group" aria-label="How many ${g.name}"><button data-q="${g.id},-1" aria-label="One fewer">\u2212</button><b>${q}</b><button data-q="${g.id},1" aria-label="One more">+</button><button class="mx" data-q="${g.id},max">Max</button></span></div>
        <button class="px" data-act="buy" data-good="${g.id}" ${avail && may && !busy ? '' : 'disabled'}><span>Buy ${buyQ}</span><b>${money(api.getPrice(w.location, g.id, 'buy', w.uid))}</b></button>
        <button class="px" data-act="sell" data-good="${g.id}" ${free > 0 && !busy ? '' : 'disabled'}><span>Sell ${sellN}${sellNote ? ' ' + sellNote : ''}</span><b>${money(api.getPrice(w.location, g.id, 'sell', w.uid))}</b></button></div>`;
    }).join('') || `<p class="empty">${at ? 'Nothing is for sale here right now, and you carry nothing to sell here.' : view === 'wagon' ? 'Nothing is aboard.' : 'Nothing made here is for sale right now.'}</p>`) + hatShop(w, looks);
  }
  parts.filters.hidden = place !== FREIGHT;
  const key = top + head + list + jobs + note.text + note.good + view;
  if (key === last) return;
  last = key;
  parts.top.innerHTML = top; parts.head.innerHTML = head; parts.list.innerHTML = list; parts.jobsEl.innerHTML = jobs;
  parts.nt.textContent = note.text; parts.nt.className = 'note ' + (note.good ? 'pos' : 'neg');
}
