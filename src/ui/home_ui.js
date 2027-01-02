// Home panel (under the Freight tab, once the letter from the family has come): where to settle, what the home does, and the
// road from a shop to an opera house. Only the next step shows its price and all it does; the later ones only hint (docs/HANG_YOUR_HAT.md).
// api needs: home() -> {open, home: {town, built, since_h, safe, crop, last, store} | null, steps, standing: [{id, label, art}], hasSafe,
//                       farm: step | null, bar: step | null, stores,
//                       lift: 0 to 1, booms, pricesUp: %, next: step | null, quote, wagonsHome: [uid], thrives},
//            buildHome(uid), useSafe(uid, amount), collectHarvest(uid), moveGoods(uid, good, qty), handiwork(), data.goods, activeWagon, setActiveWagon, wagonName, townName, wagonCash, dateOf, openJournal
import { money, num, ART } from './fmt.js';
import { ask, toast } from './dialog.js';
import { picture, prosperity } from './town_ui.js';

const AMOUNTS = [1000, 5000, 10000, 50000];
const LOTS = [[1, '1'], [10, '10'], [Infinity, 'All']]; // how many the warehouse's buttons move
let lot = Infinity;
let root, api, S, N = 0, last = '', note = { text: '', good: true };

export function mount(rootEl, state, a) {
  root = rootEl; api = a; S = state;
  root.onclick = async (e) => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    const w = api.activeWagon();
    note = { text: '', good: true };
    if (b.dataset.use) api.setActiveWagon(b.dataset.use);
    else if (b.dataset.letter !== undefined) { api.openJournal('letters'); return; }
    else if (b.dataset.put || b.dataset.take) {
      const r = api.useSafe(w.uid, b.dataset.put ? +b.dataset.put : -b.dataset.take);
      note = r.ok ? { text: `${b.dataset.put ? 'Put' : 'Took'} ${money(r.moved)} ${b.dataset.put ? 'in' : 'from'} the safe.`, good: true } : { text: r.error, good: false };
    } else if (b.dataset.lot) lot = LOTS[+b.dataset.lot][0];
    else if (b.dataset.store || b.dataset.fetch) {
      const r = api.moveGoods(w.uid, b.dataset.store || b.dataset.fetch, b.dataset.store ? lot : -lot);
      if (!r.ok) toast(r.error);
    } else if (b.dataset.collect !== undefined) {
      const r = api.collectHarvest(w.uid);
      toast(r.ok ? r.text : r.error); // the note at the top may be out of view
    } else if (b.dataset.build !== undefined) await build(w);
    update(S, N);
  };
}

// The first step settles the player for good, so it asks once more.
async function build(w) {
  const h = api.home(), where = api.townName(h.quote.town);
  if (!h.home) {
    const sure = await ask({
      title: `Settle in ${where}?`,
      body: `This is for good: ${where} will be your home, and you cannot move. The shop costs ${money(h.next.price)}.${h.thrives ? ` ${where} prospers with or without you. A smaller town has more to gain from someone who stays.` : ''}`,
      choices: [{ label: `Settle in ${where}`, value: true }, { label: 'Not yet', value: null, alt: true }],
    });
    if (!sure) return;
  }
  const r = api.buildHome(w.uid);
  note = r.ok ? { text: r.text, good: true } : { text: r.error, good: false };
}

function safeCard(h, w, atHome) {
  const inSafe = h.home.safe, onWagon = w ? api.wagonCash(w.uid) : 0;
  const row = (verb, key, have) => `<h4>${verb}</h4><div class="hm-amts">${AMOUNTS.map((a) => `<button class="btn alt" data-${key}="${a}" ${have >= a ? '' : 'disabled'}>${money(a)}</button>`).join('')}
      <button class="btn alt" data-${key}="${Math.floor(have / 2)}" ${have >= 2 ? '' : 'disabled'}>Half</button><button class="btn alt" data-${key}="${have}" ${have > 0 ? '' : 'disabled'}>All</button></div>`;
  return `<section class="card"><div class="card-h"><h3>The safe</h3><b class="hm-safe">${money(inSafe)}</b></div>
    ${atHome ? `<small class="cash-line">On ${api.wagonName(w)}: <b>${money(onWagon)}</b></small>${row('Put in', 'put', onWagon)}${row('Take out', 'take', inSafe)}`
      : `<small>Open to any of your wagons parked in ${api.townName(h.home.town)}.</small>`}</section>`;
}

function farmCard(h, w, atHome) {
  const rows = Object.entries(h.farm.grows).map(([id, month]) => {
    const g = api.data.goods.find((x) => x.id === id);
    return `<div class="row hm-crop"><img src="${ART.good(id)}" alt="" width="40" height="40" onerror="this.style.visibility='hidden'"><div class="nm"><b>${g.name}</b><small>${num(month)} a month</small></div><b>${num(h.home.crop[id] || 0)}</b></div>`;
  }).join('');
  const some = Object.keys(h.home.crop).length > 0;
  return `<section class="card"><div class="card-h"><h3>The homestead</h3>${atHome ? `<button class="btn" data-collect ${some ? '' : 'disabled'}>Load wagon</button>` : ''}</div>
    ${rows}<small>The harvest comes in on the first of the month. The barn holds ${h.farm.keeps_months} months of it.</small></section>`;
}

const barCard = (h) => `<section class="card"><div class="card-h"><h3>The saloon</h3>${h.home.last ? `<b class="hm-safe">${money(h.home.last.money)}</b>` : ''}</div>
    <small>${h.home.last ? 'Earned last month. ' : ''}The takings go in your safe on the first of the month.</small></section>`;

function storeCard(h, w, atHome) {
  const on = (atHome && w.cargo) || {}, goods = api.data.goods.filter((g) => h.home.store[g.id] || on[g.id] > 0);
  const rows = goods.map((g) => {
    const here = (h.home.store[g.id] || { n: 0 }).n, aboard = on[g.id] || 0;
    return `<div class="row ${atHome ? '' : 'hm-crop'}"><img src="${ART.good(g.id)}" alt="" width="40" height="40" onerror="this.style.visibility='hidden'"><div class="nm"><b>${g.name}</b><small>${num(here)} stored${atHome ? `, ${num(aboard)} on wagon` : ''}</small></div>
      ${atHome ? `<button class="px" data-store="${g.id}" aria-label="Store ${g.name}" ${aboard ? '' : 'disabled'}>Store</button><button class="px" data-fetch="${g.id}" aria-label="Load ${g.name}" ${here ? '' : 'disabled'}>Load</button>` : ''}</div>`;
  }).join('');
  return `<section class="card"><div class="card-h"><h3>The warehouse</h3>${atHome && goods.length ? `<div class="hm-lots" role="group" aria-label="How many at a time">${LOTS.map(([n, t], i) => `<button class="tog" data-lot="${i}" aria-pressed="${n === lot}">${t}</button>`).join('')}</div>` : ''}</div>
    ${rows}<small>${goods.length ? 'Nothing spoils here.' : 'Empty. Goods on a wagon parked here can be stored, and nothing spoils.'}</small></section>`;
}

// Pieces made on the road and kept (crafts.js).
function shelfCard() {
  const c = api.handiwork().collection;
  return c.length ? `<section class="card"><div class="card-h"><h3>Made by your own hand</h3></div>${c.some((p) => p.art) ? `<div class="hm-shelf">${c.filter((p) => p.art).map((p) => `<img src="${ART.craft(p.id)}" alt="${p.name}" width="72" height="72">`).join('')}</div>` : ''}<small>${c.map((p) => p.name).join(', ')}</small></section>` : '';
}

// What your gifts have done for the town. A boomtown boomed before you came, so there they only keep the hard times away.
function townCard(h) {
  const where = api.townName(h.home.town);
  const text = h.booms ? `${where} was booming before you came. Thanks to you, it will never go bust.`
    : `${h.lift >= 1 ? `Thanks to you, ${where} booms for good.` : `Thanks to you, ${where} will never go bust.`} Prices run about ${h.pricesUp}% higher than they used to, whether you buy or sell.`;
  return `<section class="card"><div class="card-h"><h3>The town</h3></div>${prosperity(h.home.town)}<small>${text}</small></section>`;
}

/** The road ahead: what is built is ticked, the next step has its price and what it brings, and the later ones a hint each. */
export function road(h, why = '', show = '') {
  return `<ol class="hm-road">${h.steps.map((s, i) => {
    if (h.next && h.next.id === s.id) return `<li class="next" aria-current="step"><i>${i + 1}</i><section class="card"><div class="card-h"><h3>${s.name}</h3>
      <button class="px hm-build" data-build ${h.quote.ok ? '' : 'disabled'}><span>${s.buy}</span><b>${money(s.price)}</b></button></div>
      <small>${s.text}${show}</small>${why ? `<small><b>${why}</b></small>` : ''}</section></li>`;
    const built = Boolean(h.home && h.home.built.includes(s.id)), now = built && s.stages && h.standing.find((x) => x.id === s.id); // the mansion, while it goes up
    return `<li class="${built ? 'built' : 'later'}"><i ${built ? 'role="img" aria-label="Built"' : ''}>${built ? '\u2713' : i + 1}</i><div><b>${now ? now.label : s.name}</b><small>${s.hint}</small></div></li>`;
  }).join('')}</ol>`;
}

function roadCard(h, w) {
  const s = h.next, q = h.quote;
  const show = s && s.patron && h.booms ? ` ${api.townName(h.home.town)} already booms, so ${h.lift ? 'this is only for show.' : 'this only keeps the hard times away.'}` : '';
  const why = q.reason === 'INSUFFICIENT_CASH' ? `You have ${money(q.have)} here${h.hasSafe ? ', with the safe' : ` on ${api.wagonName(w)}`}.`
    : q.reason === 'NOT_AT_HOME' ? `Paid by a wagon parked in ${api.townName(h.home.town)}.`
    : q.reason === 'NOT_IN_TOWN' ? 'Your wagon is on the road. You can settle in any town it stops in.' : '';
  return `<h3 class="sec">${s ? 'The road ahead' : 'What you have built'}</h3>${s ? '<p class="sub">Each step opens the next.</p>' : ''}${road(h, why, show)}${s ? '' : '<p class="empty">You have built everything there is to build here.</p>'}`;
}

export function update(state, now) {
  S = state; N = now;
  if (!root || root.hidden) return; // drawn when it is opened
  const h = api.home(), w = api.activeWagon();
  let html = '';
  if (h.open) {
    const town = h.home ? h.home.town : h.quote.town, atHome = Boolean(h.home && w && h.wagonsHome.includes(w.uid));
    const others = h.home && !atHome ? h.wagonsHome : [];
    html = `${picture(town)}
      <h2 class="town-name">${h.home ? `Home in ${api.townName(town)}` : town ? `Build a home in ${api.townName(town)}` : 'Build a home'}</h2>
      ${h.home ? `<p class="sub">Settled ${api.dateOf(h.home.since_h)}</p>`
        : `<p>Settling usually happens only once in a game, and it is for good. It ties you to ${town ? api.townName(town) : 'the town you choose'}: its prices, its good times and its hard times become yours.</p><div class="row-btns"><button class="btn alt" data-letter>Read your sister\u2019s letter</button></div>`}
      ${note.text ? `<p class="note ${note.good ? 'pos' : 'neg'}" role="status">${note.text}</p>` : ''}
      ${others.length ? `<div class="row-btns">${others.map((uid) => `<button class="btn alt" data-use="${uid}">Use ${api.wagonName(S.wagons.find((x) => x.uid === uid))}, which is at home</button>`).join('')}</div>` : ''}
      ${h.hasSafe ? safeCard(h, w, atHome) : ''}
      ${h.stores ? storeCard(h, w, atHome) : ''}${h.farm ? farmCard(h, w, atHome) : ''}${h.bar ? barCard(h) : ''}${h.lift ? townCard(h) : ''}${h.home ? shelfCard() : ''}
      ${roadCard(h, w)}`;
  }
  if (html === last) return;
  last = html; root.innerHTML = html;
}
