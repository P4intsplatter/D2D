// Journal tab: "Due Diligence", the entrepreneur's notebook, drawn as one (style.css, .nb): a leather cover, the contracts
// you have taken tucked into it (contracts_ui.js), and a page with a ribbon bookmark for each section. Papers and letters
// are pasted in, the rest is written by hand:
//   Headlines  always true, but only as fresh as your last stop in a town (press.js)
//   Rumors     hearsay, right or wrong, with what became of each (rumors.js); a round of drinks buys another
//   Almanac    the seasons a player can plan by: passes and high water (travel.js almanac)
//   Letters    from the family (home.js); the button is there once one has come
//   Fame       your own big moments; Daybook: daily business (news.js)
// The Town panel shows what it says about a town whose prices the player has not seen (heardOf).
// api needs: headlines(), readAt(), rumors(), rumorRound(), buyRound(), almanac(), journal(section), town, townName, dateOf,
//            letters(), contracts(now), deliverContract(id), giveUpContract(id)
import { money, num, agoH } from './fmt.js';
import * as contractsUi from './contracts_ui.js';

const SECTIONS = [['headlines', 'Headlines'], ['rumors', 'Rumors'], ['almanac', 'Almanac'], ['fame', 'Fame'], ['daybook', 'Daybook'], ['letters', 'Letters']];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const RESULT = { true: 'This proved true', false: 'This proved false', old: 'Too long ago to tell' };
let root, api, last = '', section = 'headlines', note = '', job = null, N = 0, S; // job: what came of the last delivery, { text, good }

export function mount(rootEl, state, a) {
  root = rootEl; api = a; S = state;
  root.addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    if (b.dataset.sec) { section = b.dataset.sec; note = ''; job = null; }
    else if (b.dataset.deliver) { const r = api.deliverContract(b.dataset.deliver); job = r.ok ? { text: `Delivered. Earned ${money(r.reward)}.`, good: true } : { text: r.error || 'Could not deliver.', good: false }; }
    else if (b.dataset.drop) job = (await contractsUi.giveUp(api, b.dataset.drop, N)) || job;
    else if (b.dataset.round !== undefined) { const r = api.buyRound(); note = r.ok ? '' : r.error; }
    else return;
    update(S, N);
    const again = root.querySelector(b.dataset.sec ? `[data-sec="${b.dataset.sec}"]` : '[data-round]');
    if (again) again.focus({ preventScroll: true });
  });
  update(state, 0);
}

/** Open the Journal on a section. */
export function open(sec = 'headlines') { section = sec; note = ''; job = null; if (root) update(S, N); }

const card = (line, text, extra = '') => `<article class="paper"><small class="dateline">${line}</small><p>${text}</p>${extra}</article>`;
const empty = (text) => `<p class="empty">${text}</p>`;
/** Entries written on the ruled page, newest first; a day's date is written once. */
const written = (list) => { let day = ''; return `<div class="nb-lines">${list.map((x) => { const d = api.dateOf(x.h), html = `<article class="nb-entry">${d === day ? '' : `<small class="dateline">${d}</small>`}<p>${x.t}</p></article>`; day = d; return html; }).join('')}</div>`; };

const rumor = (x) => card(`${api.dateOf(x.h)} | ${x.src}${x.at ? `, ${api.townName(x.at)}` : ''}`, x.t, x.res ? `<small class="nb-res ${x.res}">${RESULT[x.res]}</small>` : '');

/** Everything read in the papers or heard about a town, with dates, newest first ('' if nothing). */
export const heardOf = (id) => [
  ...api.headlines().filter((x) => x.town === id).map((x) => ({ h: x.h, html: card(`${api.dateOf(x.h)} | From the paper`, x.t) })),
  ...api.rumors().filter((x) => x.about === id).map((x) => ({ h: x.h, html: rumor(x) })),
].sort((a, b) => b.h - a.h).map((x) => x.html).join('');

/** The button for another rumor, also used by the Saloon. */
export function roundButton(q) {
  if (!q.town) return '<p class="nb-round">Rumors are heard in town. Your wagon is on the road.</p>';
  if (q.left < 1) return `<p class="nb-round">You have heard all the talk in ${api.townName(q.town)} for this week.</p>`;
  return `<p class="nb-round"><button class="btn" data-round ${q.cash < q.cost ? 'disabled' : ''}>Buy a round (${money(q.cost)})</button> <span>Loosens tongues in ${api.townName(q.town)}: one rumor.${q.cameIn && (q.cameIn.truth || q.cameIn.truth_times) ? ` They saw you arrive in your ${q.cameIn.name}.` : ''}</span></p>`;
}

const VIEW = {
  headlines() {
    const items = api.headlines(), at = api.readAt();
    const head = `<p class="sub">${at < 0 ? 'You will read the paper in the next town.' : N - at < 24 ? 'Today\u2019s paper.' : `The paper you read ${agoH(N - at)}. You get a fresh one when a wagon pulls into a town.`}</p>`;
    return head + (items.map((x) => card(api.dateOf(x.h), x.t)).join('') || empty('Nothing in the paper yet.'));
  },
  rumors() {
    return `<p class="sub">Hearsay. Some of it is even true.</p>${roundButton(api.rumorRound())}`
      + (api.rumors().length ? `<div class="nb-lines">${api.rumors().map(rumor).join('')}</div>` : empty('You have heard nothing yet.'));
  },
  almanac() {
    const { passes, melt } = api.almanac();
    const span = ([a, b]) => (a === b ? MONTHS[a - 1] : `${MONTHS[a - 1]} to ${MONTHS[b - 1]}`);
    const rows = passes.map((p) => `<tr><th scope="row">${p.name}</th><td>${span(p.months)}</td><td class="${p.shut ? 'neg' : ''}">${p.shut ? `Shut until ${api.dateOf(p.change)}` : `Open until ${api.dateOf(p.change)}`}</td></tr>`).join('');
    return `<h3 class="sec">Mountain passes</h3><table class="tbl nb-alm"><thead><tr><th>Pass</th><th>Snowed in</th><th>Now</th></tr></thead><tbody>${rows}</tbody></table>`
      + (melt ? `<h3 class="sec">High water</h3><p>Snowmelt swells the rivers in ${melt.months.map((m) => MONTHS[m - 1]).join(' and ')}. Every ford then takes about ${melt.mult === 2 ? 'twice' : `${num(melt.mult)} times`} as long.${melt.on ? ' <b class="neg">The rivers are high now.</b>' : ''}</p>` : '');
  },
  letters() {
    return api.letters().map((x) => `<article class="paper letter"><small class="dateline">${x.from}, handed to you in ${api.townName(x.town)}, ${api.dateOf(x.h)}</small>${x.text.map((p) => `<p>${p}</p>`).join('')}</article>`).join('');
  },
  fame() {
    return api.journal('fame').length ? written(api.journal('fame')) : empty('Your name is not yet known. Levels, wagons and great sights will be written here.');
  },
  daybook() {
    return api.journal('daybook').length ? written(api.journal('daybook')) : empty('No business yet. Arrivals, sales and trouble on the trail will be written here.');
  },
};

export function update(state, now) {
  S = state; N = now;
  if (!root || root.hidden) return; // drawn when it is opened
  const post = api.letters().length > 0;
  if (section === 'letters' && !post) section = 'headlines'; // another game was loaded
  const jobs = contractsUi.taken(api, now);
  const html = `<div class="nb"><h2 class="nb-title">Due Diligence</h2>
    ${job ? `<p class="note nb-slip ${job.good ? 'pos' : 'neg'}" role="status">${job.text}</p>` : ''}${jobs ? `<h3 class="sec">Contracts to deliver</h3><div class="nb-jobs">${jobs}</div>` : ''}
    <div class="nb-page ${section}">
    <div class="nb-ribbons" role="group" aria-label="Sections">${SECTIONS.filter(([id]) => id !== 'letters' || post).map(([id, label]) => `<button class="rb-${id}" data-sec="${id}" aria-pressed="${id === section}"><span>${label}</span></button>`).join('')}</div>
    ${note ? `<p class="note neg" role="status">${note}</p>` : ''}${VIEW[section]()}</div></div>`;
  if (html === last) return;
  last = html; root.innerHTML = html;
}
