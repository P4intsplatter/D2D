// Freight contracts, drawn in two places: the notices on a town's bulletin board (market_ui.js) and the contracts you have
// taken, at the top of the Notebook (news_ui.js). Those panels handle the buttons: data-accept and data-deliver.
// api needs: contracts(now, townId) -> {available:[V], active:[V]}, data.goods
// V = {id, title, goodId, qty, fromName, toName, reward, deadlineH|null, deadlineDays, untilH|null, minLevel, locked, needs (name of the wagon it takes, or null), canDeliver}
import { money, num, durH, pretty, ART } from './fmt.js';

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

/** The contracts you have taken ('' if none), the most urgent first. */
export function taken(api, now) {
  return [...api.contracts(now).active].sort((a, b) => (a.deadlineH ?? Infinity) - (b.deadlineH ?? Infinity)).map((c) => card(api, c, `from ${c.fromName} to ${c.toName}`,
    !c.deadlineH ? '' : c.deadlineH > now ? `${durH(c.deadlineH - now)} left` : '<b class="neg">Overdue</b>',
    `<button class="btn" data-deliver="${c.id}" ${c.canDeliver ? '' : 'disabled'}>Deliver</button>`)).join('');
}
