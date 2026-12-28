// Idle Pursuits panel (still `saloon` in the code; not the saloon you can buy, home.js): minigames to play while wagons travel.
// Each game is its own page, minigames/<id>/index.html (see minigames/README.md). Playing one opens it
// full screen over the game in a frame; the game keeps running underneath.
import { roundButton } from './news_ui.js';

const PACKING = { id: 'packing', title: 'Packing the Wagon' }; // not on the list: it comes up when a wagon leaves town (packWagon)
const GAMES = [
  {
    id: 'poker',
    title: 'Poker',
    blurb: "Five-Card Stud, Five-Card Draw or Texas Hold'em: round the campfire with fellow travellers while your wagon is on the trail, or at the saloon table with the townsfolk while it is in town.",
    // The table follows the active wagon: on the road, the campfire game; in a town, that town's saloon.
    query: (api) => {
      const w = api && api.activeWagon();
      if (!w) return '';
      const where = w.trip ? 'trail' : 'town';
      const place = api.townName(w.trip ? w.trip.to : w.location) || '';
      return `?where=${where}&place=${encodeURIComponent(place)}`;
    },
  },
  {
    id: 'weevil',
    title: 'Whack-a-Weevil',
    blurb: 'Varmints are into the storeroom flour. Whack the weevils and rats as they poke out from behind the sacks or dash across the floor, but leave the scorpions be. They come faster the longer you last; let ten get away and the storeroom is theirs.',
  },
  {
    id: 'weaving',
    title: 'Atłʼóóh: the Weaver',
    titleHtml: 'At<span class="l-stroke">l</span>ʼóóh: the Weaver', // the bundled EB Garamond has no l with a stroke
    blurb: 'Weave twenty rugs on an upright Navajo loom. Lift thread groups, choose a yarn and send it across, one row at a time, to match each order in as few moves as you can. Every set of five earns a bale of Wool Blankets.',
  },
  {
    id: 'checkers',
    title: 'Checkers',
    blurb: 'A board painted on a barrel head, and somebody across it with time to spare. Take red or white, pick who you play, and settle the house rules before the first move. Leave whenever you like: the board will be as you left it.',
  },
];
const titleOf = (g) => (g.titleHtml ? `<span role="text" aria-label="${g.title}">${g.titleHtml}</span>` : g.title);

// Minigame winnings cashed out for goods that go into the active wagon. Each game's page shows its own
// prizes (PRIZES in minigames/<game>/index.html): keep them in step. A game can claim only its own.
// A prize that is earned, not traded for, has a note for the news instead of a cost; its game gives it only once.
const wovenSet = (set) => ({ game: 'weaving', good: 'wool_blankets', note: `Given a bale of Wool Blankets for weaving all five ${set} rugs.` });
const PRIZES = {
  whiskey: { game: 'poker',  good: 'gateway_whiskey', cost: 150, unit: 'poker chips', label: 'a case of Frontier Whiskey' },
  watch:   { game: 'poker',  good: 'pocket_watches',  cost: 250, unit: 'poker chips', label: 'a Railroad Watch' },
  peaches: { game: 'weevil', good: 'canned_peaches',  cost: 400, unit: 'points of rat bounty', label: 'a case of Canned Peaches' },
  coffee:  { game: 'weevil', good: 'coffee_beans',    cost: 500, unit: 'points of rat bounty', label: 'a sack of Roasted Coffee' },
  bands:       wovenSet('Bands'),
  blankets:    wovenSet('Blankets'),
  diamonds:    wovenSet('Diamonds'),
  eyedazzlers: wovenSet('Eyedazzlers'),
};

let overlay = null, panel = null, talk = null, idle = null, lastTalk = '', lastIdle = '', note = '';
let openGame = null;   // id of the game in the overlay
let api = null;
let onPacked = null;   // set while a real load is being packed: told once, true (packed well) or false

// The open minigame asks to cash out: { type: 'd2d-cashout', id, prize }. We answer
// { type: 'd2d-cashout-result', id, ok, error?, wagon? }; the game takes its chips or points only on ok.
function onMessage(e) {
  const frame = overlay && overlay.querySelector('iframe');
  if (!frame || e.source !== frame.contentWindow || e.origin !== location.origin) return;
  const m = e.data;
  if (m && m.type === 'd2d-packed') { if (onPacked) close(m.won === true); return; }
  if (m && m.type === 'd2d-leave') { close(); api.showTab('map'); return; } // Whack-a-Weevil: "Leave 'em be" goes back to the Map
  if (!m || m.type !== 'd2d-cashout') return;
  const p = Object.hasOwn(PRIZES, m.prize) && PRIZES[m.prize].game === openGame ? PRIZES[m.prize] : null;
  const r = p ? api.grantPrize(p.good, p.note || `Traded ${p.cost} ${p.unit} for ${p.label}.`) : { ok: false, error: 'No such prize.' };
  frame.contentWindow.postMessage({ type: 'd2d-cashout-result', id: m.id, ...r }, location.origin);
}

export function mount(root, _state, gameApi) {
  api = gameApi;
  window.addEventListener('message', onMessage);
  root.innerHTML = `<h2 class="town-name">Idle Pursuits</h2>
    <p class="saloon-intro">A quiet table while the wagons roll.</p>
    <div class="card sl-idle"></div>
    <div class="card sl-talk"></div>
    ${GAMES.map((g) => `<div class="card">
      <div class="card-h"><h3>${titleOf(g)}</h3><button class="btn" data-game="${g.id}">Play</button></div>
      <p>${g.blurb}</p>
    </div>`).join('')}`;
  panel = root;
  talk = root.querySelector('.sl-talk'); idle = root.querySelector('.sl-idle');
  root.addEventListener('click', (e) => {
    if (e.target.closest('[data-while]')) { api.whileAway(); return; }
    if (e.target.closest('[data-round]')) {
      const r = api.buyRound();
      note = r.ok ? `<article class="paper"><small class="dateline">${r.item.src}</small><p>${r.item.t}</p></article>` : `<p class="note neg">${r.error}</p>`;
      update();
      const again = talk.querySelector('[data-round]'); if (again) again.focus({ preventScroll: true });
      return;
    }
    const b = e.target.closest('[data-game]');
    if (b) open(GAMES.find((g) => g.id === b.dataset.game));
  });
}

// Waiting: what for, if the player was told (main.js holdUp), and the button that passes the time. The clock has no button
// of its own: it runs while a wagon is on the road, while the player waits here, and while a game is open.
function renderIdle() {
  const { travel, going, why } = api.idle();
  const how = travel ? (going ? 'A wagon is on the road, so time is passing already.' : 'Time passes until a wagon arrives.')
    : 'A day goes by. Time also passes while you play, about a day every two minutes.';
  const html = `${why ? `<p class="sl-why">${why}</p>` : ''}<button class="btn" data-while ${going ? 'disabled' : ''}>Just while away some hours...</button><small>${how}</small>`;
  if (html !== lastIdle) { lastIdle = html; idle.innerHTML = html; }
}

// The talk of the town: a round of drinks buys a rumor, which also goes in the Journal.
let talkTown = null;
export function update() {
  if (!talk || panel.hidden) return; // drawn when it is opened
  renderIdle();
  const q = api.rumorRound();
  if (q.town !== talkTown) { talkTown = q.town; note = ''; } // what you heard in the last town is in the Journal
  const html = `<div class="card-h"><h3>Rumors</h3></div>${roundButton(q)}<div role="status">${note}</div>`;
  if (html !== lastTalk) { lastTalk = html; talk.innerHTML = html; }
}

/** Is a minigame on screen? */
export const isOpen = () => Boolean(overlay);

/** Say something in the bar above an open game, in place of its title: nothing covers the game or takes a tap. */
export function notify(text) {
  const t = overlay && overlay.querySelector('.mg-title'); if (!t) return;
  t.textContent = text; t.classList.add('news'); t.setAttribute('role', 'status');
}

function onKey(e) {
  if (e.key === 'Escape') { e.stopPropagation(); close(); }
}

/** Pack a real load of `bundles` on the way out of town (town_ui.js). Resolves true if it was packed well. */
export function packWagon(bundles) {
  return new Promise((resolve) => {
    open({ ...PACKING, query: () => `?load=${bundles}` }, 'Give up packing');
    overlay.dataset.hold = ''; // the game clock waits (main.js clockBlocked)
    onPacked = resolve;
  });
}

function open(game, back = 'Back to Idle Pursuits') {
  if (!game) return;
  close();
  openGame = game.id;
  overlay = document.createElement('div');
  overlay.className = 'mg';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', game.title);
  overlay.innerHTML = `<div class="mg-bar"><span class="mg-title">${titleOf(game)}</span>
    <button class="btn alt mg-close">${back}</button></div>
    <iframe class="mg-frame" src="minigames/${game.id}/index.html${game.query ? game.query(api) : ''}" title="${game.title}"></iframe>`;
  overlay.querySelector('.mg-close').addEventListener('click', () => close());
  const frame = overlay.querySelector('iframe');
  frame.addEventListener('load', () => { try { frame.contentWindow.focus(); } catch (e) { /* not reachable */ } });
  document.addEventListener('keydown', onKey, true);
  (document.getElementById('app') || document.body).appendChild(overlay);
  if (game.id !== PACKING.id) api.playing(true); // time passes during a game, but not while a load is packed
}

function close(won = false) {
  if (!overlay) return;
  const tell = onPacked; onPacked = null;
  document.removeEventListener('keydown', onKey, true);
  overlay.remove();
  overlay = null;
  if (openGame !== PACKING.id) api.playing(false);
  openGame = null;
  if (tell) tell(won);
}
