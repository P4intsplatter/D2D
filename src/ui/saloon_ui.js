// Saloon panel: minigames to play while wagons travel.
// Each game is its own page, minigames/<id>/index.html (see minigames/README.md). Playing one opens it
// full screen over the game in a frame; the game keeps running underneath.
import { roundButton } from './news_ui.js';

const GAMES = [
  {
    id: 'packing',
    title: 'Packing the Wagon',
    blurb: 'Goods come in over the tailgate. Turn them and fit them snug; every full row is lashed and pushed forward. Stow eight bundles to load the wagon. Packing here is for practice: a real load, with sundries to win, comes up when you leave a town.',
  },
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
    title: 'Atłʼóóh',
    titleHtml: 'At<span class="l-stroke">l</span>ʼóóh', // the bundled EB Garamond has no l with a stroke
    blurb: 'Weave twenty rugs on an upright Navajo loom. Lift thread groups, choose a yarn and send it across, one row at a time, to match each order in as few moves as you can. Every set of five earns a bale of Wool Blankets.',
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

let overlay = null, talk = null, lastTalk = '', note = '';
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
  if (!m || m.type !== 'd2d-cashout') return;
  const p = Object.hasOwn(PRIZES, m.prize) && PRIZES[m.prize].game === openGame ? PRIZES[m.prize] : null;
  const r = p ? api.grantPrize(p.good, p.note || `Traded ${p.cost} ${p.unit} for ${p.label}.`) : { ok: false, error: 'No such prize.' };
  frame.contentWindow.postMessage({ type: 'd2d-cashout-result', id: m.id, ...r }, location.origin);
}

export function mount(root, _state, gameApi) {
  api = gameApi;
  window.addEventListener('message', onMessage);
  root.innerHTML = `<h2 class="town-name">Saloon</h2>
    <p class="saloon-intro">A quiet table while the wagons roll.</p>
    <div class="card sl-talk"></div>
    ${GAMES.map((g) => `<div class="card">
      <div class="card-h"><h3>${titleOf(g)}</h3><button class="btn" data-game="${g.id}">Play</button></div>
      <p>${g.blurb}</p>
    </div>`).join('')}`;
  talk = root.querySelector('.sl-talk');
  root.addEventListener('click', (e) => {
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

// The talk of the town: a round of drinks buys a rumor, which also goes in the notebook.
let talkTown = null;
export function update() {
  if (!talk) return;
  const q = api.rumorRound();
  if (q.town !== talkTown) { talkTown = q.town; note = ''; } // what you heard in the last town is in the notebook
  const html = `<div class="card-h"><h3>Rumors</h3></div>${roundButton(q)}<div role="status">${note}</div>`;
  if (html !== lastTalk) { lastTalk = html; talk.innerHTML = html; }
}

/** Is a Saloon game on screen? */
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
    open({ ...GAMES[0], query: () => `?load=${bundles}` }, 'Give up packing');
    overlay.dataset.hold = ''; // the game clock waits (main.js clockBlocked)
    onPacked = resolve;
  });
}

function open(game, back = 'Back to the Saloon') {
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
}

function close(won = false) {
  if (!overlay) return;
  const tell = onPacked; onPacked = null;
  document.removeEventListener('keydown', onKey, true);
  overlay.remove();
  overlay = null;
  openGame = null;
  if (tell) tell(won);
}
