// Saloon panel: minigames to play while wagons travel.
// Each game is its own page, minigames/<id>/index.html (see minigames/README.md). Playing one opens it
// full screen over the game in a frame; the game keeps running underneath.
const GAMES = [
  {
    id: 'packing',
    title: 'Packing the Wagon',
    blurb: 'Goods come in over the tailgate. Turn them and fit them snug; every full row is lashed and pushed forward. Stow eight bundles to load the wagon.',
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
];

// Poker chips cashed out for goods that go into the active wagon. The poker page shows the same
// prizes (PRIZES in minigames/poker/index.html): keep the two in step.
const PRIZES = {
  whiskey: { good: 'gateway_whiskey', chips: 150, label: 'a case of Frontier Whiskey' },
  watch:   { good: 'pocket_watches',  chips: 250, label: 'a Railroad Watch' },
};

let overlay = null;
let api = null;

// The open minigame asks to cash out: { type: 'd2d-cashout', id, prize }. We answer
// { type: 'd2d-cashout-result', id, ok, error?, wagon? }; the game takes the chips only on ok.
function onMessage(e) {
  const frame = overlay && overlay.querySelector('iframe');
  if (!frame || e.source !== frame.contentWindow || e.origin !== location.origin) return;
  const m = e.data;
  if (!m || m.type !== 'd2d-cashout') return;
  const p = PRIZES[m.prize];
  const r = p ? api.grantPrize(p.good, `Traded ${p.chips} poker chips for ${p.label}.`) : { ok: false, error: 'No such prize.' };
  frame.contentWindow.postMessage({ type: 'd2d-cashout-result', id: m.id, ...r }, location.origin);
}

export function mount(root, _state, gameApi) {
  api = gameApi;
  window.addEventListener('message', onMessage);
  root.innerHTML = `<h2 class="town-name">Saloon</h2>
    <p class="saloon-intro">A quiet table while the wagons roll.</p>
    ${GAMES.map((g) => `<div class="card">
      <div class="card-h"><h3>${g.title}</h3><button class="btn" data-game="${g.id}">Play</button></div>
      <p>${g.blurb}</p>
    </div>`).join('')}`;
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-game]');
    if (b) open(GAMES.find((g) => g.id === b.dataset.game));
  });
}

export function update() { /* nothing to refresh */ }

function onKey(e) {
  if (e.key === 'Escape') { e.stopPropagation(); close(); }
}

function open(game) {
  if (!game) return;
  close();
  overlay = document.createElement('div');
  overlay.className = 'mg';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', game.title);
  overlay.innerHTML = `<div class="mg-bar"><span class="mg-title">${game.title}</span>
    <button class="btn alt mg-close">Back to the Saloon</button></div>
    <iframe class="mg-frame" src="minigames/${game.id}/index.html${game.query ? game.query(api) : ''}" title="${game.title}"></iframe>`;
  overlay.querySelector('.mg-close').addEventListener('click', close);
  const frame = overlay.querySelector('iframe');
  frame.addEventListener('load', () => { try { frame.contentWindow.focus(); } catch (e) { /* not reachable */ } });
  document.addEventListener('keydown', onKey, true);
  (document.getElementById('app') || document.body).appendChild(overlay);
}

function close() {
  if (!overlay) return;
  document.removeEventListener('keydown', onKey, true);
  overlay.remove();
  overlay = null;
}
