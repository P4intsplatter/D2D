// Shared by the Town and Inventory panels: the list of a wagon's buying and selling in progress,
// with buttons to move a job up or down the queue or cancel it.
import { money, num, JOB_STATUS } from './fmt.js';

const VERB = { buy: 'Buying', sell: 'Selling' };

/** HTML for a wagon's jobs. Buttons carry data-move="id,-1|1" and data-cancel="id|all". */
export function jobsHtml(api, list) {
  if (!list.length) return '';
  const rows = list.map((j, i) => {
    const g = api.data.goods.find(x => x.id === j.good);
    const nm = g ? g.name : j.good;
    return `<div class="job"><span><b>${VERB[j.kind]} ${j.total} ${nm}</b>: ${j.done} done, ${money(j.money)}<small>${JOB_STATUS[j.status] || 'Working'}</small></span>
      <span class="job-btns"><button class="btn alt" data-move="${j.id},-1" aria-label="Move up" ${i === 0 ? 'disabled' : ''}>\u25B2</button><button class="btn alt" data-move="${j.id},1" aria-label="Move down" ${i === list.length - 1 ? 'disabled' : ''}>\u25BC</button><button class="btn alt" data-cancel="${j.id}">Cancel</button></span></div>`;
  }).join('');
  return rows + (list.length > 1 ? '<button class="btn alt" data-cancel="all">Cancel all</button>' : '');
}

/** Handle a click on one of those buttons. Returns true if it was one. */
export function jobsClick(api, uid, b) {
  if (b.dataset.move) { const [id, d] = b.dataset.move.split(',').map(Number); api.moveOrder(uid, id, d); return true; }
  if (b.dataset.cancel) { api.cancelOrder(uid, b.dataset.cancel === 'all' ? null : +b.dataset.cancel); return true; }
  return false;
}
