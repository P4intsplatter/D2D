// Idle Pursuits panel (still `saloon` in the code; not the saloon you can buy, home.js): minigames to play while wagons travel.
// Each game is its own page, minigames/<id>/index.html (see minigames/README.md). Playing one opens it
// full screen over the game in a frame; the game keeps running underneath. The menu has only their names: what a game is
// about is told inside it.
import { roundButton } from './news_ui.js';
import { playerLayers } from './fmt.js';

const PACKING = { id: 'packing', title: 'Packing the Wagon' }; // not on the list: it comes up when a wagon leaves town (packWagon). Endless Load is the same page
const GAMES = [
  {
    id: 'poker',
    title: 'Poker',
    // The table follows the active wagon: on the road, the campfire game; in a town, that town's saloon. me: the pictures that
    // make up the player as they are dressed now (art/player), for their portrait at the table.
    query: (api) => {
      const w = api && api.activeWagon();
      if (!w) return '';
      const where = w.trip ? 'trail' : 'town';
      const place = api.townName(w.trip ? w.trip.to : w.location) || '';
      const me = playerLayers(api.gender(), [api.clothes(w.uid).worn, api.hats(w.uid).worn].filter(Boolean).map((x) => x.id)).map((f) => f.slice(f.lastIndexOf('/') + 1, -5));
      return `?where=${where}&place=${encodeURIComponent(place)}${me.length ? `&me=${me.join(',')}` : ''}`;
    },
  },
  { id: 'weaving', title: 'Atłʼóóh: the Weaver', titleHtml: 'At<span class="l-stroke">l</span>ʼóóh: the Weaver' }, // the bundled EB Garamond has no l with a stroke
  { id: 'checkers', title: 'Checkers' },
  { id: 'endless', page: 'packing', title: 'Endless Load', query: () => '?endless' }, // Packing the Wagon without an end (owner, 2 Jan 2027)
  // the ones for a town come last, under their own heading, with Rumors and waiting after them
  { id: 'weevil', title: 'Whack-a-Weevil', townOnly: true }, // a storekeeper's storeroom
  { id: 'soap', title: 'Soap with a Prize Inside!', townOnly: true }, // Soapy sells in town, not on the trail
];
const titleOf = (g) => (g.titleHtml ? `<span role="text" aria-label="${g.title}">${g.titleHtml}</span>` : g.title);

// Minigame winnings cashed out for goods that go into the active wagon. Each game's page shows its own
// prizes (PRIZES in minigames/<game>/index.html): keep them in step. A game can claim only its own.
// Prizes wait in their game until the player loads them. note: words for the news. One with `many` can be asked for several
// at a time (n in the message); as many as fit are loaded.
const PRIZES = {
  whiskey: { game: 'poker',  good: 'gateway_whiskey', many: true, note: (n) => `Traded poker chips for ${n > 1 ? `${n} cases` : 'a case'} of Frontier Whiskey.` },
  watch:   { game: 'poker',  good: 'pocket_watches',  many: true, note: (n) => `Traded poker chips for ${n > 1 ? `${n} Railroad Watches` : 'a Railroad Watch'}.` },
  hardtack: { game: 'weevil', good: 'hard_tack',     many: true, note: (n) => `Rat bounty paid in Hard Tack${n > 1 ? `, ${n} boxes` : ', a box'}.` },
  peaches: { game: 'weevil', good: 'canned_peaches', many: true, note: (n) => `Rat bounty paid in Canned Peaches${n > 1 ? `, ${n} cases` : ', a case'}.` },
  coffee:  { game: 'weevil', good: 'coffee_beans',   many: true, note: (n) => `Rat bounty paid in Roasted Coffee${n > 1 ? `, ${n} sacks` : ', a sack'}.` },
  blanket: { game: 'weaving', good: 'wool_blankets', many: true, note: (n) => (n > 1 ? `Wove ${n} Wool Blankets.` : 'Wove a Wool Blanket.') },
};

let overlay = null, panel = null, talk = null, idle = null, lastTalk = '', lastIdle = '', note = '';
let openGame = null;   // id of the game in the overlay
let api = null;
let onPacked = null;   // set while a real load is being packed: told once, true (packed well) or false

// The open minigame asks to cash out: { type: 'd2d-cashout', id, prize, n? }. We answer
// { type: 'd2d-cashout-result', id, ok, error?, wagon?, moved? }; the goods leave the game's own pile only on ok.
function onMessage(e) {
  const frame = overlay && overlay.querySelector('iframe');
  if (!frame || e.source !== frame.contentWindow || e.origin !== location.origin) return;
  const m = e.data;
  if (m && m.type === 'd2d-packed') { if (onPacked) close(m.won === true); return; }
  if (m && m.type === 'd2d-leave') { close(); api.showTab('map'); return; } // Whack-a-Weevil: "Leave 'em be" goes back to the Map
  // Soapy Smith's soap is played with the wagon's own money: { type: 'd2d-soap', id, what, amount } (main.js, api.soap)
  if (m && m.type === 'd2d-soap') { if (openGame === 'soap') frame.contentWindow.postMessage({ type: 'd2d-soap-result', id: m.id, ...api.soap(m.what, m.amount) }, location.origin); return; }
  if (!m || m.type !== 'd2d-cashout') return;
  const p = Object.hasOwn(PRIZES, m.prize) && PRIZES[m.prize].game === openGame ? PRIZES[m.prize] : null;
  const r = p ? api.grantPrize(p.good, p.note, p.many && Number.isInteger(m.n) ? Math.max(1, m.n) : 1) : { ok: false, error: 'No such prize.' };
  frame.contentWindow.postMessage({ type: 'd2d-cashout-result', id: m.id, ...r }, location.origin);
}

const gameCard = (g) => `<div class="card"><div class="card-h"><h3>${titleOf(g)}</h3><button class="btn" data-game="${g.id}">Play</button></div></div>`;
export function mount(root, _state, gameApi) {
  api = gameApi;
  window.addEventListener('message', onMessage);
  root.innerHTML = `<h2 class="town-name">Idle Pursuits</h2>
    <p class="saloon-intro">A quiet table while the wagons roll.</p>
    ${GAMES.filter((g) => !g.townOnly).map(gameCard).join('')}
    <p class="sl-sub" role="heading" aria-level="3">Only available in town</p>
    ${GAMES.filter((g) => g.townOnly).map(gameCard).join('')}
    <div class="card sl-talk"></div>
    <div class="card sl-idle"></div>`;
  panel = root;
  talk = root.querySelector('.sl-talk'); idle = root.querySelector('.sl-idle');
  root.addEventListener('click', (e) => {
    if (e.target.closest('[data-while]')) { api.whileAway(); return; }
    if (e.target.closest('[data-round]')) {
      const r = api.buyRound();
      note = r.ok ? `<article class="paper"><p>${r.item.t}</p></article>` : `<p class="note neg">${r.error}</p>`;
      update();
      const again = talk.querySelector('[data-round]'); if (again) again.focus({ preventScroll: true });
      return;
    }
    const b = e.target.closest('[data-game]');
    const g = b && GAMES.find((x) => x.id === b.dataset.game);
    if (g && !(g.townOnly && !inTown())) open(g);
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

/** Scroll down to the waiting button, for a player sent here because a wagon cannot leave (town_ui.js waitOut). */
export function showIdle() { panel.closest('#panel').scrollTop = 1e6; } // it is the last thing on the page

const inTown = () => { const w = api.activeWagon(); return Boolean(w && !w.trip); };
function renderTownOnly() {
  const here = inTown();
  for (const g of GAMES) if (g.townOnly) panel.querySelector(`[data-game="${g.id}"]`).disabled = !here;
}

// The talk of the town: a round of drinks buys a rumor, which also goes in the Journal.
let talkTown = null;
export function update() {
  if (!talk || panel.hidden) return; // drawn when it is opened
  renderIdle(); renderTownOnly();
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

function open(game, back = 'Back') {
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
    <iframe class="mg-frame" src="minigames/${game.page || game.id}/index.html${game.query ? game.query(api) : ''}" title="${game.title}"></iframe>`;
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
  if (openGame === 'soap') api.soap('home'); // leaving in the middle of a round is walking away
  if (openGame !== PACKING.id) api.playing(false);
  openGame = null;
  if (tell) tell(won);
}
