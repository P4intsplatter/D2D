// Freight contracts. In a town (market_ui.js): the notices on its board, the contracts you have taken, and a button above the
// places for each one due there. In the Journal (news_ui.js): the contracts you have taken. Those panels handle the buttons:
// data-accept, data-deliver and data-drop (giveUp here asks first).
// api needs: contracts(now, townId) -> {available:[V], active:[V]}, data.goods
// V = {id, title, goodId, qty, fromName, toName, toId, reward, have, deadlineH|null, deadlineDays, untilH|null, minLevel, locked, needs (name of the wagon it takes, or null), canDeliver}
import { money, num, durH, pretty, ART } from './fmt.js';
import { ask } from './dialog.js';

const FROM_THE_NEWS = { agent: 'A government agent is paying well for aid.', merchant: 'Local merchants need a restock at once.' };
const days = (n) => `${n} ${n === 1 ? 'day' : 'days'}`;

function card(api, c, where, time, btn, needs = '') {
  const g = api.data.goods.find((x) => x.id === c.goodId) || { name: pretty(c.goodId) };
  return `<div class="row ct-row"><img src="${ART.good(c.goodId)}" alt="" width="40" height="40" onerror="this.style.visibility='hidden'">
    <div class="nm"><b>${c.title}</b><small>${num(c.qty)} ${g.name} ${where}</small><small>Pays ${money(c.reward)}${time ? ` | ${time}` : ''}</small>${needs}</div>${btn}</div>`;
}

/** The notices on a town's board. */
export function board(api, townId, now) {
  return api.contracts(now, townId).available.map((c) => card(api, c, `to ${c.toName}`, c.deadlineDays != null ? `${days(c.deadlineDays)} to deliver` : '',
    `<button class="btn" data-accept="${c.id}" ${c.locked || c.needs ? 'disabled' : ''}>${c.locked ? `Level ${c.minLevel}` : 'Accept'}</button>`,
    `${c.by ? `<small><i>${FROM_THE_NEWS[c.by]}</i></small>` : ''}${c.needs ? `<small><b>Needs a ${c.needs}</b></small>` : ''}`)).join('')
    || '<p class="empty">Nothing is posted right now. New work goes up every week or so.</p>';
}

// The contracts you have taken, the most urgent first, and how long there is left for one.
const active = (api, now) => [...api.contracts(now).active].sort((a, b) => (a.deadlineH ?? Infinity) - (b.deadlineH ?? Infinity));
const left = (c, now) => (!c.deadlineH ? '' : c.deadlineH > now ? `${durH(c.deadlineH - now)} left` : '<b class="neg">Overdue</b>');

// Do you have the goods?
const all = (qty) => (qty === 1 ? 'Aboard' : `All ${num(qty)} aboard`);
const aboard = (have, qty) => (have >= qty ? `<b class="pos">${all(qty)}</b>` : `<b class="neg">${num(have)} of ${num(qty)} aboard, ${num(qty - have)} short</b>`);

const buttons = (c, deliver) => `<div class="ct-btns">${deliver}<button class="btn alt drop" data-drop="${c.id}" aria-label="Give up: ${c.title}">Give up</button></div>`;
/** Give up was tapped: ask, then do it. Resolves with a note to show, { text, good }, or null if the player thinks better of it. */
export async function giveUp(api, id, now) {
  const c = api.contracts(now).active.find((x) => x.id === id);
  if (!c || !(await ask({ title: 'Give up this contract?', body: `${c.title}, for ${money(c.reward)}. It costs you nothing, but you cannot take it back. Any goods you have for it stay yours.`, choices: [{ label: 'Give it up', value: true }, { label: 'Keep it', value: false, alt: true }] }))) return null;
  const r = api.giveUpContract(id);
  return r.ok ? { text: 'You gave up the contract.', good: true } : { text: r.error, good: false };
}

/** In a town's Contracts: the ones you have taken ('' if none), and whether you have the goods. */
export const mine = (api, now, busy) => active(api, now).map((c) => card(api, c, `to ${c.toName}`, left(c, now),
  buttons(c, c.canDeliver ? `<button class="btn" data-deliver="${c.id}" ${busy ? 'disabled' : ''}>Deliver</button>` : ''),
  `<small>${aboard(c.have, c.qty)}</small>`)).join('');

/** Above a town's places: a button for each contract due there, the ones you can hand over first. It works once a wagon
 *  parked there has all the goods. */
export const due = (api, w, now, busy) => active(api, now).filter((c) => c.toId === w.location && !(c.deadlineH && c.deadlineH < now)).sort((a, b) => b.canDeliver - a.canDeliver).map((c) => `<button class="place due" data-deliver="${c.id}" ${c.canDeliver && !busy ? '' : 'disabled'}><img src="${ART.good(c.goodId)}" alt="" width="60" height="60"><span><b>Deliver</b><small>${c.title}</small>
    <small>${c.canDeliver ? all(c.qty) : `<b class="neg">${num(w.cargo[c.goodId] || 0)} of ${num(c.qty)} aboard</b>`}${c.deadlineH ? ` | ${left(c, now)}` : ''}</small></span><b class="pay">${money(c.reward)}</b></button>`).join('');

/** In the Journal: the contracts you have taken ('' if none). */
export function taken(api, now) {
  return active(api, now).map((c) => card(api, c, `from ${c.fromName} to ${c.toName}`, left(c, now),
    buttons(c, `<button class="btn" data-deliver="${c.id}" ${c.canDeliver ? '' : 'disabled'}>Deliver</button>`))).join('');
}
