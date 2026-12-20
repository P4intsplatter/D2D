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
    blurb: "Five-Card Stud, Five-Card Draw or Texas Hold'em, against fellow travellers on the trail or townsfolk at the saloon table.",
  },
];

let overlay = null;

export function mount(root) {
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
    <iframe class="mg-frame" src="minigames/${game.id}/index.html" title="${game.title}"></iframe>`;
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
