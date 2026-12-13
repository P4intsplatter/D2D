import { money, lbs, num, units, durH, ART } from './fmt.js';

const LOTS = [1, 5, 10, 25, 'all'];
const STATUS = {
  working: 'Working',
  queued: 'Waiting for dock room',
  limit: 'Waiting: price is outside your limit',
  cash: 'Out of money on this wagon',
  stock: 'The town has none left',
  wagon_full: 'Wagon is full',
  storage: 'The town warehouse is full',
};
const LIMIT_MARGIN = 0.3; // default price limit: stop if the price moves 30% against you

let root, api, S, N = 0, lot = 5, note = { text: '', good: true }, last = '', parts = {};

// A line under the town name when it is booming or busting, so the unusual prices make sense.
const MOOD = {
  boom: '<p class="mood boom"><b>Boom town.</b> Money is flowing: prices run high, and producers have plenty on the shelves.</p>',
  bust: '<p class="mood bust"><b>Bust town.</b> Nobody can afford much: prices are low, but the shelves are nearly bare.</p>',
};

const pct = (a, b) => (b > 0 ? Math.round((a / b) * 100) : 0);

export function mount(rootEl, state, a) {
  root = rootEl; api = a; S = state;
  root.innerHTML = `<div class="mk-top"></div>
    <div class="chips" role="group" aria-label="Lot size"></div>
    <p class="note" role="status"></p><div class="mk-jobs"></div><div class="mk-list"></div>`;
  const [top, lots, nt, jobsEl, list] = root.children;
  parts = { top, lots, nt, jobsEl, list };
  lots.innerHTML = LOTS.map(n => `<button class="chip" data-lot="${n}">${n === 'all' ? 'All' : 'Lot of ' + n}</button>`).join('');
  root.onclick = e => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    if ('ledger' in b.dataset) { const w = api.activeWagon(); api.openLedger(w && w.location); return; }
    if (b.dataset.lot) lot = b.dataset.lot === 'all' ? 'all' : +b.dataset.lot;
    else if (b.dataset.cancel) {
      const w = api.activeWagon();
      api.cancelOrder(w.uid, b.dataset.cancel === 'all' ? null : +b.dataset.cancel);
      note = { text: 'Cancelled. Goods and money already moved stay where they are.', good: true };
    } else if (b.dataset.act) {
      const w = api.activeWagon(), buy = b.dataset.act === 'buy', gid = b.dataset.good;
      const price = api.getPrice(w.location, gid, buy ? 'buy' : 'sell');
      const q = lot === 'all' ? (buy ? maxBuy(w, gid) : queuedFree(w, gid)) : lot;
      const limit = buy ? Math.ceil(price * (1 + LIMIT_MARGIN)) : Math.floor(price * (1 - LIMIT_MARGIN));
      const r = q >= 1 ? api.order(w.uid, buy ? 'buy' : 'sell', gid, q, Math.max(1, limit)) : { ok: false, error: buy ? 'There is no room, money or stock for that.' : 'Nothing left to sell.' };
      note = r.ok
        ? { text: `${buy ? 'Buying' : 'Selling'} ${q} started. Handling takes game time; the clock must be running.`, good: true }
        : { text: r.error || 'Could not start that.', good: false };
    }
    render();
  };
  render();
}

export function update(state, now) { S = state; N = now; render(); }

const queuedFree = (w, gid) => (w.cargo[gid] || 0) - (w.jobs || []).filter(j => j.kind === 'sell' && j.good === gid).reduce((n, j) => n + j.qty, 0);

// The most of a good the wagon could load right now: stock, space (pounds and cubic feet) and money all count.
function maxBuy(w, gid) {
  const g = api.data.goods.find(x => x.id === gid);
  const avail = units(S.towns[w.location].stock[gid]);
  const price = Math.max(1, api.getPrice(w.location, gid, 'buy'));
  const byW = Math.floor((api.capacityFor(w.uid) - api.cargoWeight(w.uid)) / Math.max(1, g.weight));
  const vol = api.volumeFor(w.uid), gv = Number(g.volume) || 0;
  const byV = gv > 0 && Number.isFinite(vol) ? Math.floor((vol - api.cargoVolume(w.uid)) / gv) : Infinity;
  const byC = Math.floor((Math.max(0, w.cash || 0)) / price);
  return Math.max(0, Math.min(avail, byW, byV, byC));
}

function jobLine(w, j) {
  const g = api.data.goods.find(x => x.id === j.good);
  const verb = j.kind === 'sell' ? 'Selling' : 'Buying';
  const st = STATUS[j.status] || 'Working';
  return `<div class="job"><span><b>${verb} ${j.total} ${g ? g.name : j.good}</b>: ${j.done} done, ${money(j.money)}<small>${st}</small></span>
    <button class="btn alt" data-cancel="${j.id}">Cancel</button></div>`;
}

function render() {
  if (!root) return;
  parts.lots.querySelectorAll('[data-lot]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.lot) === String(lot)));
  const w = api.activeWagon();
  let top = '', list = '', jobs = '';
  if (!w) top = '<h2>No wagon</h2><p>Buy a wagon to start trading.</p>';
  else if (w.trip) {
    top = `<h2>On the trail</h2><p>${api.wagonName(w)} reaches ${api.townName(w.trip.to)} in ${durH(w.trip.eta_h - N)}. Trading opens when it arrives.</p>`;
  } else {
    const cap = api.capacityFor(w.uid), load = api.cargoWeight(w.uid);
    const vcap = api.volumeFor(w.uid), vload = api.cargoVolume(w.uid);
    const room = api.storage(w.location), act = api.workAt(w.location);
    const crowd = act.working + act.waiting + act.blocked;
    top = `<h2>${api.townName(w.location)}</h2>
      <div class="cap" role="img" aria-label="Load ${lbs(load)} of ${lbs(cap)}"><i style="width:${Math.min(100, load / cap * 100)}%"></i></div>
      <small>Weight ${lbs(load)} of ${lbs(cap)}${Number.isFinite(vcap) ? ` | Space ${num(vload)} of ${num(vcap)} cu ft` : ''}</small>
      <small>Docks handle ${num(api.dockRate(w.location))} lb/h (your crew ${num(api.loadRate(w.uid))} lb/h)${crowd > 1 ? ` | ${crowd} of your wagons are working here` : ''}</small>
      <small>Town warehouse ${pct(room.used, room.capacity)}% full</small>${MOOD[api.townStatus(w.location)] || ''}`;
    const jl = api.jobsOf(w.uid);
    if (jl.length) jobs = jl.map(j => jobLine(w, j)).join('') + (jl.length > 1 ? '<button class="btn alt" data-cancel="all">Cancel all</button>' : '');
    const stock = S.towns[w.location].stock;
    // only what can be done here: goods the town has for sale, and goods you are carrying (any town will buy those)
    list = api.data.goods.filter(g => units(stock[g.id]) > 0 || (w.cargo[g.id] || 0) > 0).map(g => {
      const own = w.cargo[g.id] || 0;
      const free = queuedFree(w, g.id);
      const avail = units(stock[g.id]);
      const paid = own ? ` <span class="paid">(bought at ${Number(w.cost && w.cost[g.id]) > 0 ? '$' + num(w.cost[g.id]) : '?'})</span>` : '';
      const q = lot === 'all' ? null : lot;
      const sellQ = api.quoteLot(w.location, g.id, q || Math.max(1, free), 'sell');
      const sellNote = sellQ.units > 1 ? `avg ${money(Math.round(sellQ.avg))}` : '';
      return `<div class="row"><img src="${ART.good(g.id)}" alt="" width="40" height="40" onerror="this.style.visibility='hidden'">
        <div class="nm"><b>${g.name}</b><small>For sale: ${num(avail)}</small><small>On wagon: ${num(own)}${paid}</small></div>
        <button class="px" data-act="buy" data-good="${g.id}" ${avail ? '' : 'disabled'}><span>Buy</span><b>${money(api.getPrice(w.location, g.id, 'buy'))}</b></button>
        <button class="px" data-act="sell" data-good="${g.id}" ${free > 0 ? '' : 'disabled'}><span>Sell ${sellNote}</span><b>${money(api.getPrice(w.location, g.id, 'sell'))}</b></button></div>`;
    }).join('') || '<p class="empty">Nothing is for sale here right now, and your wagon is empty.</p>';
  }
  top += '<button class="btn alt" data-ledger>Open Mercantile Ledger</button>';
  const key = top + list + jobs + note.text + note.good;
  if (key === last) return;
  last = key;
  parts.top.innerHTML = top; parts.list.innerHTML = list; parts.jobsEl.innerHTML = jobs;
  parts.nt.textContent = note.text; parts.nt.className = 'note ' + (note.good ? 'pos' : 'neg');
}
