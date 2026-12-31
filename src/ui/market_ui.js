// The market inside the Town panel (shown when the active wagon is parked in the town). It opens on the player (Tailor's Togs,
// the hat they have on, room for clothes, and their portrait), then a line for each of the town's places (data/locales.json),
// Contracts (the bulletin board), Current Freight and the ledger; picking a place shows its goods, or the notices. Current Freight
// is about the wagon: its load, the docks, repairs, and one of two lists of goods from every place at once (what is aboard, or what is made here).
// Quantities: each good has a small − n + stepper. Buying is instant (the goods are loaded when the wagon leaves:
// town_ui.js); a big sale needs dock time and asks whether to hire hands. While timed work is running, buying and selling are switched off so the queue stays short.
// api needs: activeWagon, getPrice, quoteLot, quoteOrder, order, jobsOf, cancelOrder, moveOrder, produces, places, storage, dockRate,
//            loadRate, capacityFor, volumeFor, cargoWeight, cargoVolume, alongside, workAt, wagonName, townName, openLedger, contracts,
//            acceptContract, deliverContract, giveUpContract, home, dateOf, townIcon, canBuy, wagonFor, gender, hats, hatEdge, hatsForSale, wearHat, buyHat, repairQuote, repair, data.goods
// Goods the wagon may not buy (haul.js) are not listed, unless some are aboard: those can be sold.
import { money, lbs, num, units, durH, ART, playerLayers } from './fmt.js';
import { jobsHtml, jobsClick } from './jobs_view.js';
import { ask, toast } from './dialog.js';
import * as contractsUi from './contracts_ui.js';

const LIMIT_MARGIN = 0.3; // default price limit: stop if the price moves 30% against you

let root, api, S, N = 0, view = 'wagon'; // Current Freight's list: 'wagon' (what is aboard) or 'here' (what the town makes), never both
let note = { text: '', good: true }, last = '', parts = {}, townKey = null;
const BOARD = 'board'; // Contracts, the town's bulletin board: a place with work instead of goods
export const FREIGHT = 'freight'; // Current Freight: the wagon itself
const TOGS = 'togs'; // Tailor's Togs: hats and clothes, in every town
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
    } else if (b.dataset.clothes !== undefined) {
      await pickClothes();
      render();
      const again = parts.list.querySelector('[data-clothes]'); if (again) again.focus({ preventScroll: true });
      return;
    } else if (b.dataset.buyclothes) {
      const c = api.clothesForSale().find(x => x.id === b.dataset.buyclothes), r = api.buyClothes(api.activeWagon().uid, b.dataset.buyclothes);
      note = r.ok ? { text: `${c.name} bought for ${money(r.price)}. You have it on for the road.`, good: true } : { text: r.error, good: false };
    } else if (b.dataset.hats !== undefined) {
      await pickHat();
      render();
      const again = parts.list.querySelector('[data-hats]'); if (again) again.focus({ preventScroll: true });
      return;
    } else if (b.dataset.buyhat) {
      const h = api.hatsForSale().find(x => x.id === b.dataset.buyhat), r = api.buyHat(api.activeWagon().uid, b.dataset.buyhat);
      note = r.ok ? { text: `${h.name} bought for ${money(r.price)}. ${r.worn ? 'You have it on.' : 'You have traded here already, so wear it from the next town.'}`, good: true } : { text: r.error, good: false };
    } else if (b.dataset.accept) {
      const r = api.acceptContract(b.dataset.accept);
      note = r.ok ? { text: 'Contract accepted. It is in your Journal.', good: true } : { text: r.error || 'Could not accept.', good: false };
    } else if (b.dataset.deliver) { // who ordered it says thank you in a message of its own (main.js)
      const r = api.deliverContract(b.dataset.deliver);
      note = r.ok ? { text: `Delivered. Earned ${money(r.reward)}.`, good: true } : { text: r.error || 'Could not deliver.', good: false };
    } else if (b.dataset.drop) note = (await contractsUi.giveUp(api, b.dataset.drop, N)) || note;
    else if (b.dataset.act) await trade(b.dataset.act, b.dataset.good);
    render();
  };
  render();
}

export function update(state, now) { S = state; N = now; render(); }

// The way back out to the list, by the town's icon on the map: only a town that is doing well has a Main Street.
const street = (id) => (['boom', 'city', 'hub'].includes(api.townIcon(id)) ? 'Main Street' : 'Thoroughfare');
const back = (id) => `<button class="btn back" data-place="">${street(id)}</button>`;

// Walk into a place, or back out to the list (null). The view moves to it, and so does the keyboard focus.
export function visit(id) {
  const was = place;
  place = id; note = { text: '', good: true };
  if (id === FREIGHT) view = 'wagon'; // it always opens on what is aboard
  render();
  const el = id ? parts.head : parts.list, panel = root.closest('#panel');
  if (panel) panel.scrollTop += el.getBoundingClientRect().top - panel.getBoundingClientRect().top - panel.clientTop; // clientTop: its frame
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
// An outfit's picture for whoever you play, or an empty frame until it is drawn.
const outfit = (c, size) => { const src = c ? ART.clothes(c.id, api.gender()) : ''; return src ? `<img src="${src}" alt="" width="${size}" height="${size}">` : ''; };
// The player, above the places: the shop for hats and clothes, the hat and the clothes this wagon's driver has on, and the
// Character Profile: the base figure, man or woman (Player page), with the clothes and then the hat laid over it once they are drawn.
function playerRow(w) {
  const { owned, worn, settled } = api.hats(w.uid), { worn: dress, owned: dresses } = api.clothes(w.uid), me = playerLayers(api.gender(), [dress, worn].filter(Boolean).map(x => x.id));
  return `<div class="player"><div class="tiles">
      <button class="tile" data-place="${TOGS}"><img src="${ART.hat('top_hat')}" alt="" width="64" height="64"><span>Tailor's Togs</span></button>
      <button class="tile" data-hats aria-label="Your hat: ${worn ? worn.name : 'none'}"><i>${worn ? `<img src="${ART.hat(worn.id)}" alt="" width="56" height="56">` : ''}</i><span>Current</span></button>
      <button class="tile" data-clothes aria-label="Your clothes: ${dress ? dress.name : 'shirt and trousers'}"><i>${outfit(dress, 56) || (dress ? `<small>${dress.name}</small>` : '')}</i><span>Current</span></button></div>
    <p class="hat-line">${worn ? `<b>${worn.name}:</b> ${hatDoes(worn)}. ` : ''}${settled ? 'You have traded here, so the hat stays on until you leave.' : owned.length ? 'Change as you like until your first trade here.' : 'The right hat brings better prices.'}<br>${dress ? `<b>${dress.name}:</b> ${dress.does}.` : dresses.length ? 'You are in your plain shirt and trousers.' : 'The right clothes help on the road.'}</p>
    <div class="figure profile">${me.length ? `<div role="img" aria-label="Character Profile">${me.map(src => `<img src="${src}" alt="">`).join('')}</div>` : '<b>Character Profile</b>'}</div>${wagonBar(w)}</div>`;
}
// How full the wagon is, right above the places (the owner's sketch, 27 Dec 2026). The bar goes by weight.
function wagonBar(w) {
  const cap = api.capacityFor(w.uid), load = api.cargoWeight(w.uid), vcap = api.volumeFor(w.uid), room = Number.isFinite(vcap) ? `${num(api.cargoVolume(w.uid))} of ${num(vcap)} cu ft` : '';
  return `<p class="wagon-line"><b>Wagon</b> ${lbs(load)} of ${lbs(cap)}${room ? ` | ${room}` : ''}</p>
    <div class="cap" role="img" aria-label="Load ${lbs(load)} of ${lbs(cap)}${room ? `, ${room}` : ''}"><i style="width:${Math.min(100, load / cap * 100)}%"></i></div>`;
}
// The hat you have on was tapped: choose another of yours, or go and buy one.
async function pickHat() {
  const uid = api.activeWagon().uid, { owned, worn, settled } = api.hats(uid);
  if (!owned.length) { visit(TOGS); return; }
  if (settled) { toast('You have traded here. Change hats in the next town.'); return; }
  const id = await ask({
    title: 'Your hats', body: 'Which one will you wear in town?',
    choices: [
      ...owned.map(h => ({ label: `<img src="${ART.hat(h.id)}" alt="" width="44" height="44"><span><b>${h.name}</b><small>${worn && worn.id === h.id ? 'You have it on' : hatDoes(h)}</small></span>`, value: h.id, disabled: Boolean(worn && worn.id === h.id), alt: true })),
      { label: 'No hat', value: '', disabled: !worn, alt: true }, { label: 'Cancel', value: null, alt: true },
    ],
  });
  if (id === null) return;
  const r = api.wearHat(uid, id || null); note = { text: r.ok ? '' : r.error, good: r.ok };
}
// Your clothes were tapped: choose other ones for the road, or go and buy some.
async function pickClothes() {
  const uid = api.activeWagon().uid, { owned, worn, cameIn } = api.clothes(uid);
  if (!owned.length) { visit(TOGS); return; }
  const id = await ask({
    title: 'Your clothes', body: `What will you wear on the road? The next town sees you arrive in it.${cameIn ? ` This one saw your ${cameIn.name}.` : ''}`,
    choices: [
      ...owned.map(c => ({ label: `${outfit(c, 44)}<span><b>${c.name}</b><small>${worn && worn.id === c.id ? 'You have it on' : c.does}</small></span>`, value: c.id, disabled: Boolean(worn && worn.id === c.id), alt: true })),
      { label: 'Plain shirt and trousers', value: '', disabled: !worn, alt: true }, { label: 'Cancel', value: null, alt: true },
    ],
  });
  if (id === null) return;
  const r = api.wearClothes(uid, id || null); note = { text: r.ok ? '' : r.error, good: r.ok };
}
// Tailor's Togs: every outfit you do not own yet, then the hats.
const clothesShop = (w) => api.clothesForSale().map(c => `<div class="row hat-row">${outfit(c, 48) || '<i class="undrawn"></i>'}
    <div class="nm"><b>${c.name}</b><small>${c.about}</small><small>${c.does}</small></div>
    <button class="px" data-act="buy" data-buyclothes="${c.id}" ${(w.cash || 0) < c.price ? 'disabled' : ''}><span>Buy</span><b>${money(c.price)}</b></button></div>`).join('') || '<p class="empty">The tailor has no more clothes to sell you.</p>';
// Every hat you do not own yet, the ones that help first.
const hatShop = (w) => api.hatsForSale().map(h => `<div class="row hat-row"><img src="${ART.hat(h.id)}" alt="" width="48" height="48">
    <div class="nm"><b>${h.name}</b><small>${h.about}</small><small>${hatDoes(h)}</small></div>
    <button class="px" data-act="buy" data-buyhat="${h.id}" ${(w.cash || 0) < h.price ? 'disabled' : ''}><span>Buy</span><b>${money(h.price)}</b></button></div>`).join('') || '<p class="empty">You own every hat there is.</p>';

// One line of the town: its picture, its name, what is there and, at the right, what you carry that belongs there.
const line = (attr, pic, name, subs, own = '') => `<button class="place" ${attr}>${pic}<span><b>${name}</b>${subs.filter(Boolean).map(s => `<small>${s}</small>`).join('')}</span>${own ? `<small class="own">On your wagon: ${own}</small>` : ''}</button>`;
const sign = (src) => `<img src="${src}" alt="" width="60" height="60">`;
/** The ledger's line, also on the page of a town you are not in (town_ui.js, which opens it). */
export const ledgerLine = () => line('data-ledger', sign(ART.ledger), 'Mercantile Ledger', ['Compare the prices you have seen']);

/** The way to the Home page, last of all: where you could settle, and in the town where you have. Also on that town's page
 *  when you are not there (town_ui.js, which opens it). */
export function homeLine(id, here) {
  const h = api.home(), mine = Boolean(h.home && h.home.town === id);
  if (!mine && !(here && h.open && !h.home)) return '';
  return line('data-home', sign(ART.sub('home')), mine ? 'Your home' : 'Build a home here', [mine ? `Settled ${api.dateOf(h.home.since_h)}` : `Settle down in ${api.townName(id)}`]);
}

// The five places (what the town is known for first: locales.js), then the board, Current Freight, the ledger and the home.
function placeLines(w, places, stock, busy) {
  const { available: { length: posted }, active: { length: mine } } = api.contracts(N, w.location), worn = api.hats(w.uid).worn;
  const use = places.filter(p => p.goods.some(g => open(w, g) || (w.cargo[g] || 0) > 0)); // a place with nothing for this wagon is not shown
  return `<div class="places">${contractsUi.due(api, w, N, busy)}${use.sort((a, b) => b.big - a.big).map(p => {
    const n = p.goods.filter(g => open(w, g) && units(stock[g]) > 0).length, own = p.goods.filter(g => (w.cargo[g] || 0) > 0), made = p.made.filter(g => open(w, g)), edge = worn ? api.hatEdge(worn.id, p.id) : 0;
    return line(`data-place="${p.id}" ${n || own.length ? '' : 'disabled'}`, sign(ART.good(p.sign)), p.name,
      [n ? `${n} ${n === 1 ? 'good' : 'goods'} for sale` : 'Nothing for sale', edge && `Your hat: ${edgeText(edge)}`, p.big && made.length && `Made here: ${made.map(goodName).join(', ')}`],
      own.length && (own.length === 1 ? goodName(own[0]) : `${own.length} goods`));
  }).join('')}${line(`data-place="${BOARD}" ${posted || mine ? '' : 'disabled'}`, sign(ART.board), 'Contracts', [posted ? `${posted} ${posted === 1 ? 'contract' : 'contracts'} posted` : 'Nothing posted', mine && `You have ${mine} to deliver`])}
    ${line(`data-place="${FREIGHT}"`, sign(ART.freight), 'Current Freight', [`${num(api.cargoWeight(w.uid))} of ${lbs(api.capacityFor(w.uid))}`])}
    ${ledgerLine()}${homeLine(w.location, true)}</div>`;
}

// Current Freight: how full the wagon is, what the docks and the warehouse can take, sundries to sell, and repairs.
function freight(w) {
  const cap = api.capacityFor(w.uid), load = api.cargoWeight(w.uid);
  const vcap = api.volumeFor(w.uid), vload = api.cargoVolume(w.uid);
  const beside = api.alongside(w.uid).total, room = api.storage(w.location), act = api.workAt(w.location), crowd = act.working + act.waiting + act.blocked;
  const lq = api.loadQuote(w.uid), sd = api.sundries(w.uid), rq = api.repairQuote(w.uid);
  return `<p><b>${api.wagonName(w)} is here.</b></p>
    <div class="cap" role="img" aria-label="Load ${lbs(load)} of ${lbs(cap)}"><i style="width:${Math.min(100, load / cap * 100)}%"></i></div>
    <small>Weight ${lbs(load)} of ${lbs(cap)}${Number.isFinite(vcap) ? ` | Space ${num(vload)} of ${num(vcap)} cu ft` : ''}${beside ? ` | ${beside} running alongside` : ''}</small>
    <small>Docks handle ${num(api.dockRate(w.location))} lb/h (your crew ${num(api.loadRate(w.uid))} lb/h)${crowd > 1 ? ` | ${crowd} of your wagons are working here` : ''}</small>
    <small>Town warehouse ${pct(room.used, room.capacity)}% full</small>${!w.loading && lq.needed ? `
    <small>To load when you leave: ${lbs(lq.lbs)}, ${lq.hours ? `about ${durH(lq.hours)} for your crew` : 'which your crew does at once'}</small>` : ''}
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

// The most of a good there is stock and money for, and the most the wagon could load right now, which takes room as well.
function affordable(w, gid) {
  const price = Math.max(1, api.getPrice(w.location, gid, 'buy', w.uid));
  return Math.min(units(S.towns[w.location].stock[gid]), Math.floor((Math.max(0, w.cash || 0)) / price));
}
const maxBuy = (w, gid) => Math.max(0, Math.min(affordable(w, gid), roomFor(w, gid)));

// The wagon has no room for another animal, but there is one aboard already: a few more can run alongside (herd.js).
// Resolves with how many, 0 if the player would rather not, or null if this is not about animals.
async function runAlongside(w, gid, want) {
  const { total, max, places } = api.alongside(w.uid, gid), can = affordable(w, gid);
  if (total >= max && api.data.goods.find(g => g.id === gid).category === 'livestock') { toast(`No more than ${max} can run alongside`); return 0; }
  if (!places || can < 1) return null;
  const n = Math.min(want, places, can);
  return (await ask({
    title: 'Wagon is full', body: 'Run them alongside? (this carries a risk of escape)',
    choices: [{ label: `Run ${n} alongside`, value: n }, { label: 'Cancel', value: 0, alt: true }],
  })) || 0;
}

async function trade(kind, gid) {
  const w = api.activeWagon();
  const buy = kind === 'buy';
  const want = qtys.get(gid) || 1;
  let q = Math.min(want, buy ? maxBuy(w, gid) : queuedFree(w, gid));
  const beside = q < 1 && buy && roomFor(w, gid) < 1 ? await runAlongside(w, gid, want) : null;
  if (beside) q = beside;
  if (q < 1) {
    if (beside === 0) { note = { text: '', good: true }; return; }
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
  const r = api.order(w.uid, kind, gid, q, limit, { hands, alongside: Boolean(beside) });
  if (!r.ok) { note = { text: r.error || 'Could not do that.', good: false }; return; }
  if (!buy && quote.ok && quote.units < q) toast('Town warehouse is full'); // what does not fit waits
  const done = r.instant.units, verb = buy ? 'Bought' : 'Sold';
  note = r.timed > 0
    ? { text: `${done ? `${verb} ${done} at once. ` : ''}${r.timed} more ${buy ? 'loading' : 'unloading'}${hands ? ' with hired hands' : ''}: the clock is running until it is done.`, good: true }
    : { text: `${verb} ${done} ${g.name} for ${money(Math.round(r.instant.money))}.${beside ? ' Running alongside.' : ''}`, good: true };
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
  if (w && w.location !== townKey) { townKey = w.location; qtys.clear(); place = null; note = { text: '', good: true }; }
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
    const places = api.places(w.location), at = places.find(p => p.id === place), onBoard = place === BOARD, onFreight = place === FREIGHT, onTogs = place === TOGS;
    if (onTogs) head = `<div class="card-h"><h3>Tailor's Togs</h3>${back(w.location)}</div><p class="sub">Hats help you trade, clothes help you on the road. Buy one once and any of your wagons can wear it.</p>`;
    if (onFreight) head = `<div class="card-h"><h3>Current Freight</h3>${back(w.location)}</div>${freight(w)}`;
    if (onBoard) head = `<div class="card-h"><h3>Contracts</h3>${back(w.location)}</div><p class="sub">Freight wanted out of ${api.townName(w.location)}. You supply the goods.</p>`;
    if (at) head = `<div class="card-h"><h3>${at.name}</h3>${back(w.location)}</div><p class="sub">${at.about}</p>${hatHere(w, at)}`;
    const shown = api.data.goods.filter(g => ((units(stock[g.id]) > 0 && open(w, g.id)) || (w.cargo[g.id] || 0) > 0)
      && (at ? at.goods.includes(g.id) : onFreight && (view === 'wagon' ? (w.cargo[g.id] || 0) > 0 : api.produces(w.location, g.id))));
    const mine = onBoard ? contractsUi.mine(api, N, busy) : '';
    list = onBoard ? `${mine && `<h3 class="sec">Your contracts</h3><div class="ct-mine">${mine}</div><h3 class="sec">Posted here</h3>`}${contractsUi.board(api, w.location, N)}` : onTogs ? `<h3 class="sec">Clothes</h3>${clothesShop(w)}<h3 class="sec">Hats</h3>${hatShop(w)}` : !at && !onFreight ? playerRow(w) + placeLines(w, places, stock, busy) : shown.map(g => {
      const own = w.cargo[g.id] || 0, beside = api.alongside(w.uid, g.id).walking;
      const free = queuedFree(w, g.id);
      const avail = units(stock[g.id]), may = open(w, g.id);
      const q = qtys.get(g.id) || 1;
      const buyQ = Math.min(q, Math.max(1, maxBuy(w, g.id) || 1)), sellN = Math.min(q, Math.max(1, free));
      const paid = own ? ` <span class="paid">(bought at ${Number(w.cost && w.cost[g.id]) > 0 ? '$' + num(w.cost[g.id]) : '?'})</span>` : '';
      const sellQ = api.quoteLot(w.location, g.id, sellN, 'sell', w.uid);
      const sellNote = sellQ.units > 1 ? `avg ${money(Math.round(sellQ.avg))}` : '';
      return `<div class="row"><img src="${ART.good(g.id)}" alt="" width="40" height="40" onerror="this.style.visibility='hidden'">
        <div class="nm"><b>${g.name}</b><small>${may ? `For sale: ${num(avail)}${api.produces(w.location, g.id) ? ' (made here)' : ''}` : `To buy more, you need a ${api.wagonFor(g.id)}`}</small><small>On wagon: ${num(own - beside)}${beside ? `, alongside: ${beside}` : ''}${paid}</small>
          <span class="qty" role="group" aria-label="How many ${g.name}"><button data-q="${g.id},-1" aria-label="One fewer">\u2212</button><b>${q}</b><button data-q="${g.id},1" aria-label="One more">+</button><button class="mx" data-q="${g.id},max">Max</button></span></div>
        <button class="px" data-act="buy" data-good="${g.id}" ${avail && may && !busy ? '' : 'disabled'}><span>Buy ${buyQ}</span><b>${money(api.getPrice(w.location, g.id, 'buy', w.uid))}</b></button>
        <button class="px" data-act="sell" data-good="${g.id}" ${free > 0 && !busy ? '' : 'disabled'}><span>Sell ${sellN}${sellNote ? ' ' + sellNote : ''}</span><b>${money(api.getPrice(w.location, g.id, 'sell', w.uid))}</b></button></div>`;
    }).join('') || `<p class="empty">${at ? 'Nothing is for sale here right now, and you carry nothing to sell here.' : view === 'wagon' ? 'Nothing is aboard.' : 'Nothing made here is for sale right now.'}</p>`;
  }
  parts.filters.hidden = place !== FREIGHT;
  parts.nt.hidden = !place && !note.text; // inside a place its line is kept free, so the goods do not jump
  const key = top + head + list + jobs + note.text + note.good + view;
  if (key === last) return;
  last = key;
  parts.top.innerHTML = top; parts.head.innerHTML = head; parts.list.innerHTML = list; parts.jobsEl.innerHTML = jobs;
  parts.nt.textContent = note.text; parts.nt.className = 'note ' + (note.good ? 'pos' : 'neg');
}
