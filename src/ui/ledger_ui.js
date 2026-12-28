// Mercantile Ledger: full-screen overlay comparing the prices you have seen in two towns (see src/ledger.js): the goods for
// sale in either, and what is in your wagons. A dash under Buy: that town had none for sale.
// A toggle limits the rows to goods in your wagons, and carried goods show what you paid.
// A circled buy means you have seen that good sell for more elsewhere; a double-underlined sell means you have seen it for less elsewhere.
// Opens on the selected wagon's last town and the town it compares best with (ledger.js openingPair); two dropdowns, in
// line with their columns, choose any pair of visited towns.
// api needs: data.goods, townName(id), canBuy(uid, goodId), openLedger is provided by main.js and calls open() below.
// Art hooks for later: set --ledger-art on :root (see style.css), or restyle the .lg-* classes.
import { build, recentTowns, openingPair } from '../ledger.js';
import { agoH, num, pretty } from './fmt.js';

const CATS = ['all', 'food', 'livestock', 'ore', 'lumber', 'textile', 'tool', 'weapon', 'luxury', 'fuel', 'medicine'];
let el, api, S, N = 0, cat = 'all', onlyHeld = false, hl = null, last = '', pickKey = '';
let sel = null; // null = follow the two most recently visited towns; otherwise [idA, idB] chosen by the player
let parts = {};

export function mount(rootEl, state, a) {
  api = a; S = state;
  el = document.createElement('div');
  el.className = 'ledger'; el.hidden = true;
  el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Mercantile Ledger');
  el.innerHTML = `<div class="lg-book">
    <header class="lg-head"><h2>Mercantile Ledger</h2><button class="lg-close" data-close aria-label="Close ledger">\u00d7</button></header>
    <div class="lg-pick"><select data-show aria-label="Goods to show"></select><select data-slot="0" aria-label="First town"></select><select data-slot="1" aria-label="Second town"></select></div>
    <p class="lg-note" role="status"></p>
    <div class="lg-scroll" tabindex="0"><table class="lg-table"></table></div>
    <div class="lg-legend" aria-label="Key to the marks"></div></div>`;
  rootEl.appendChild(el);
  parts = { pick: el.querySelectorAll('[data-slot]'), legend: el.querySelector('.lg-legend'), show: el.querySelector('[data-show]'),
            note: el.querySelector('.lg-note'), scroll: el.querySelector('.lg-scroll'), table: el.querySelector('.lg-table') };
  parts.show.innerHTML = `<option value="all">All goods</option><option value="held">In my wagons</option>${CATS.slice(1).map(c => `<option value="${c}">${pretty(c)}</option>`).join('')}`;
  parts.legend.innerHTML = `<span><i class="mk ring"></i> good buy</span><span><i class="mk dbl"></i> good sell</span>
    <span><i class="fl boom"></i> boom</span><span><i class="fl bust"></i> bust</span><span><i class="mk stamp">stale</i> old</span>`;
  el.onclick = e => {
    if (e.target.closest('[data-close]') || e.target === el) return close();
    const g = e.target.closest('.lg-good');
    if (g) { hl = hl === g.dataset.good ? null : g.dataset.good; last = ''; render(); }
  };
  el.onchange = e => {
    if (e.target === parts.show) { onlyHeld = parts.show.value === 'held'; cat = onlyHeld ? 'all' : parts.show.value; last = ''; render(); return; }
    const s = e.target.closest('select[data-slot]');
    if (!s) return;
    const slot = Number(s.dataset.slot), pair = shown().slice();
    const old = pair[slot];
    pair[slot] = s.value;
    if (pair[1 - slot] === s.value) pair[1 - slot] = old; // picking the other column's town swaps them
    sel = pair; last = ''; render();
  };
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !el.hidden) close(); });
}

// townId: the town the player opened the ledger from (the Town panel).
export function open(townId) {
  sel = openingPair(S, api.activeWagon(), townId);
  pickNote = townId && !api.seenAt(townId) ? `No entries for ${api.townName(townId)} yet. Visit it to fill in its page.` : '';
  el.hidden = false; last = ''; pickKey = '';
  render();
  el.querySelector('[data-close]').focus();
}
let pickNote = '';

function close() { el.hidden = true; }

export function update(state, now) { S = state; N = now; if (el && !el.hidden) render(); }

const shown = () => (sel && sel.length ? sel : recentTowns(S, 2));

function head(c) {
  const flag = c.st === 'boom' ? '<span class="stat boom"><i class="fl boom"></i>Boom</span>'
    : c.st === 'bust' ? '<span class="stat bust"><i class="fl bust"></i>Bust</span>' : '';
  const t = agoH(c.age).replace(' ago', '');
  const age = c.ageClass === 'live' ? '<span class="age">here now</span>'
    : c.ageClass === 'stale' ? `<span class="age"><i class="mk stamp">stale</i> ${t}</span>`
    : c.ageClass === 'aging' ? `<span class="age">~ ${t}</span>`
    : `<span class="age">${t}</span>`;
  return `<th colspan="3" class="lg-town age-${c.ageClass}" data-town="${c.id}"><span class="sr">${c.name}</span>${flag}${age}</th>`;
}

// "bought at": the average price per unit paid for what is in your wagons now ("?" for cargo from before purchases were tracked)
function paidLine(h) {
  return h ? `<small class="paid">bought at: ${h.avg == null ? '?' : '$' + num(h.avg)}</small>` : '';
}

function cell(c, x) {
  const base = `age-${c.ageClass}`;
  const none = '<span class="none">\u2013</span>';
  if (!x) return `<td class="buy ${base}">${none}</td><td class="${base}">${none}</td><td class="cnt ${base}"></td>`;
  const buy = `<span class="v${x.goodBuy ? ' ring' : ''}">${num(x.buy)}</span>${x.goodBuy ? '<span class="sr">good buy: sells for more somewhere you have seen</span>' : ''}`;
  const sell = `<span class="v${x.goodSell ? ' dbl' : ''}">${num(x.sell)}</span>${x.goodSell ? '<span class="sr">good sell: costs less somewhere you have seen</span>' : ''}`;
  return `<td class="buy ${base}">${x.stock ? buy : none}</td><td class="sell ${base}">${sell}</td><td class="cnt ${base}">${x.stock ? num(x.stock) : ''}</td>`;
}

// the two pickers: rebuilt only when the list of visited towns changes, so an open dropdown is never disturbed
function syncPickers(visited, pair) {
  const names = visited.slice().sort((a, b) => a.name.localeCompare(b.name));
  const key = names.map(v => v.id).join(',');
  parts.pick.forEach((s, i) => {
    if (pickKey !== key) {
      s.innerHTML = names.length ? names.map(v => `<option value="${v.id}">${v.name}</option>`).join('') : '<option value="">(none yet)</option>';
    }
    s.disabled = !names.length || (i === 1 && names.length < 2);
    if (i === 1 && names.length < 2) s.innerHTML = '<option value="">(none yet)</option>';
    else if (pair[i] && s.value !== pair[i]) s.value = pair[i];
  });
  pickKey = key;
}

function render() {
  if (!el || el.hidden) return;
  const pair = shown();
  const { cols, rows, visited, heldCount } = build(S, api.data.goods, api.townName, N, cat, pair, { onlyHeld, may: (id) => S.wagons.some((w) => api.canBuy(w.uid, id)) });
  syncPickers(visited, pair);
  const emptyNote = !visited.length ? 'The ledger is blank. Prices are written in as you reach each town.'
    : onlyHeld && !rows.length ? (heldCount ? 'None of your cargo is in this category.' : 'Your wagons are empty. Buy goods in the Town panel.')
    : !rows.length ? 'None of this was for sale in these towns.'
    : pickNote;
  parts.note.textContent = emptyNote;
  let html = '';
  if (cols.length) {
    // fixed column widths in percent so two towns always fit the screen without sideways scrolling
    const goodsW = 28, unit = (100 - goodsW) / cols.length;
    const colgroup = `<colgroup><col style="width:${goodsW}%">${cols.map(() =>
      `<col style="width:${(unit * 0.36).toFixed(2)}%"><col style="width:${(unit * 0.36).toFixed(2)}%"><col style="width:${(unit * 0.28).toFixed(2)}%">`).join('')}</colgroup>`;
    html = `${colgroup}<thead><tr><th class="lg-corner" rowspan="2">Goods</th>${cols.map(head).join('')}</tr>
      <tr>${cols.map(c => `<th class="sub age-${c.ageClass}">Buy $</th><th class="sub age-${c.ageClass}">Sell $</th><th class="sub age-${c.ageClass}">Qty</th>`).join('')}</tr></thead>
      <tbody>${rows.map(r => `<tr${hl === r.good.id ? ' class="hl"' : ''}><th class="lg-good" data-good="${r.good.id}" scope="row">${r.good.name}${paidLine(r.held)}</th>${cols.map(c => cell(c, r.cells[c.id])).join('')}</tr>`).join('')}</tbody>`;
  }
  if (html !== last) { parts.table.innerHTML = html; last = html; }
}
