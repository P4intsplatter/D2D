// Title screen: shown when the game opens (and from Player > Main menu). Continue, New Game, Load Game.
// api needs: hasSave() -> bool, summary() -> {level, cash, wagons, savedAt_ms}, newGame() -> {ok},
//   openLoad() (opens the load screen of the Player tab above this one). Art hook: --splash-art in style.css.
import { money } from './fmt.js';
import { GAME_VERSION } from '../config.js';

let el, api, S, step = 'menu', lastKey = '';

export function mount(rootEl, state, a) {
  api = a; S = state;
  el = document.createElement('div');
  el.className = 'splash'; el.hidden = true;
  el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Dust to Dollars');
  el.addEventListener('click', onClick);
  rootEl.appendChild(el);
}

export function show() { step = 'menu'; lastKey = ''; el.hidden = false; render(); const b = el.querySelector('.btn'); if (b) b.focus(); }
export function hide() { if (el) el.hidden = true; }
export function update(state) { S = state; if (el && !el.hidden && step === 'menu') render(); }

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// 12/27/26 5:59 PM
const two = (n) => String(n % 100).padStart(2, '0');
function savedOn(ms) {
  const d = new Date(ms);
  return `${two(d.getMonth() + 1)}/${two(d.getDate())}/${two(d.getFullYear())} ${d.getHours() % 12 || 12}:${two(d.getMinutes())} ${d.getHours() < 12 ? 'AM' : 'PM'}`;
}

function render() {
  const has = api.hasSave();
  const s = api.summary();
  const key = step + has + (s ? `${s.level}|${s.cash}|${s.wagons}|${s.savedAt_ms}` : '');
  if (key === lastKey) return; // only touch the DOM when something shown changed, so taps are never lost
  lastKey = key;
  const saved = s && s.savedAt_ms ? savedOn(s.savedAt_ms) : '';
  const inner = step === 'confirm_new'
    ? `<h2 class="sp-sub">Start a new game?</h2>
       <p>Your current game is backed up first. You can bring it back under Player, with "Undo last load or reset".</p>
       <div class="sp-menu"><button class="btn" data-do="apply_new">Start new game</button>
         <button class="btn alt" data-do="back">Go back</button></div>`
    : `<div class="sp-menu">
        ${has ? `<button class="btn sp-go" data-do="continue">Continue</button>
          <p class="sp-sum">Level ${s.level} | ${money(s.cash)} | ${s.wagons} wagon${s.wagons === 1 ? '' : 's'}${saved ? ` | Saved ${esc(saved)}` : ''}</p>` : ''}
        <div class="sp-row"><button class="btn ${has ? 'alt' : 'sp-main'}" data-do="new">New Game</button><button class="btn alt" data-do="load">Load Game</button></div>
      </div>`;
  el.innerHTML = `<div class="sp-card">
    <div class="sp-top"><small class="sp-ver">Version ${GAME_VERSION}</small>
      <div class="sp-art"><img src="art/title.webp" alt="" width="1200" height="450" onerror="this.parentElement.hidden=true"></div></div>
    <h1>Dust to Dollars</h1>
    <p class="sp-tag">Buy low, sell high. Manifest <em>your</em> destiny.</p>
    ${inner}</div>`;
}

function onClick(e) {
  const b = e.target.closest('[data-do]');
  if (!b) return;
  const act = b.dataset.do;
  if (act === 'continue') return hide();
  if (act === 'new') {
    if (!api.hasSave()) return hide();
    step = 'confirm_new'; lastKey = ''; render(); return;
  }
  if (act === 'back') { step = 'menu'; lastKey = ''; render(); return; }
  if (act === 'apply_new') { api.newGame(); step = 'menu'; return hide(); }
  if (act === 'load') return api.openLoad();
}
