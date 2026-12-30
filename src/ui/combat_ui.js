// Combat modal. Shown whenever api.combat() returns a combatState; hidden when it returns null.
// Fight opens the shootout (minigames/shootout) in a frame over everything. That page only says what the player did; every
// result comes from combat.js through api.combatAction, so the page can't decide a fight.
// api needs: combat() -> combatState|null, combatAction(action, hit) -> combatState, fleeChance(), soundOn(),
//   combatResolve() -> {won, status, lootCash, cargoLost, damage, xp, xpSkill, levelUps}. It is called once, applies the result to state, and must clear combat() to null.
//   xp = XP gained in skill xpSkill (a name); levelUps = text like "Marksmanship is now level 2." or ''.
// combatState: see startCombat in combat.js. outlawHp is how many outlaws still stand, of outlawMax.
// combatResolve() also returns paid (dollars handed over when status is "paid").
import { money, num, pretty } from './fmt.js';
import { toast } from './dialog.js';

let root, api, S, box, last = '', result = null, shootout = null, slow = 0;

// ---- the shootout ----
const PLAYS = ['fight', 'shoot', 'late', 'duck', 'flee']; // what the page may ask for
function openShootout() {
  if (shootout) return;
  shootout = document.createElement('div');
  shootout.className = 'mg'; shootout.setAttribute('role', 'dialog'); shootout.setAttribute('aria-modal', 'true'); shootout.setAttribute('aria-label', 'Shootout');
  const ground = encodeURIComponent((api.combat() || {}).ground || '');
  shootout.innerHTML = `<iframe class="mg-frame" title="Shootout" src="minigames/shootout/index.html?fight&ground=${ground}"></iframe>`;
  document.body.appendChild(shootout);
  const frame = shootout.firstChild; frame.addEventListener('load', () => frame.focus());
  slow = setTimeout(() => { closeShootout(); toast('The shootout could not be loaded. Try again, or choose something else.'); }, 20000); // until it says it is ready
}
function closeShootout() { clearTimeout(slow); if (shootout) shootout.remove(); shootout = null; }

// The page asks { type: 'd2d-fight', id, what, hit? }; the answer is { type: 'd2d-fight-result', id, ...how things stand }.
function onMessage(e) {
  const frame = shootout && shootout.firstChild, m = e.data;
  if (!frame || e.source !== frame.contentWindow || e.origin !== location.origin || !m || m.type !== 'd2d-fight') return;
  if (m.what === 'leave') { closeShootout(); render(); return; }
  if (m.what === 'ready') clearTimeout(slow);
  if (PLAYS.includes(m.what) && api.combat() && api.combat().status === 'active') api.combatAction(m.what, m.hit === true);
  const c = api.combat(); if (!c) { closeShootout(); render(); return; }
  frame.contentWindow.postMessage({
    type: 'd2d-fight-result', id: m.id, status: c.status, last: c.last, left: c.outlawHp, hp: c.playerHp, hpMax: c.playerMax,
    ammo: c.ammo, slower: c.slower, odds: api.fleeChance(), sound: api.soundOn(),
  }, location.origin);
}

export function mount(rootEl, state, a) {
  root = rootEl; api = a; S = state;
  box = document.createElement('div');
  box.className = 'modal'; box.hidden = true;
  box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Outlaw attack');
  root.appendChild(box);
  window.addEventListener('message', onMessage);
  box.onclick = e => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    if (b.dataset.fight) { openShootout(); return; }
    if (b.dataset.act) api.combatAction(b.dataset.act);
    else if (b.dataset.done) result = null;
    else if (b.dataset.finish) result = api.combatResolve();
    render();
  };
}

export function update() { render(); }

const bar = (v, max, cls) => `<div class="cap ${cls}" role="img" aria-label="${num(v)} of ${num(max)}"><i style="width:${Math.max(0, Math.min(100, v / max * 100))}%"></i></div>`;

function render() {
  if (!box) return;
  const c = api.combat();
  if (!c) closeShootout(); // another game was loaded
  if (!c && !result) { if (!box.hidden) { box.hidden = true; last = ''; } return; }
  let html;
  if (result) {
    const lost = Object.entries(result.cargoLost || {}).map(([g, q]) => `${num(q)} ${pretty(g)}`).join(', ');
    const title = result.won ? 'The outlaws are beaten' : result.status === 'fled' ? 'You got away' : result.status === 'paid' ? 'You paid them off' : 'You lost the fight';
    html = `<h3>${title}</h3>
      ${result.paid ? `<p class="neg">Paid: ${money(result.paid)}</p>` : ''}
      ${result.lootCash ? `<p class="pos">Loot: ${money(result.lootCash)}</p>` : ''}
      ${lost ? `<p class="neg">Cargo lost: ${lost}</p>` : ''}
      ${result.damage ? `<p class="neg">Wagon damage: ${num(result.damage)}</p>` : ''}
      ${result.xp ? `<p class="pos">+${num(result.xp)} ${result.xpSkill || ''} XP</p>` : ''}
      ${result.levelUps ? `<p><b>${result.levelUps}</b></p>` : ''}
      <button class="btn" data-done="1">Continue</button>`;
  } else {
    const over = c.status !== 'active';
    const msg = { won: 'The outlaws are down.', lost: 'You are overwhelmed.', fled: 'You got away.', paid: 'They take the money and ride off.' }[c.status];
    html = `<h3>Outlaws!</h3>
      <small>Outlaws: ${num(c.outlawHp)} of ${num(c.outlawMax)}</small>${bar(c.outlawHp, c.outlawMax, 'foe')}
      <small>Your crew${c.guards ? `, with ${num(c.guards)} ${c.guards === 1 ? 'guard' : 'guards'}` : ''}</small>${bar(c.playerHp, c.playerMax, 'me')}
      <ul class="clog">${(c.log || []).slice(-4).map(l => `<li>${l}</li>`).join('')}</ul>
      ${over ? `<p><b>${msg}</b></p><button class="btn" data-finish="1">Continue</button>` : `<div class="acts">
        <button class="btn" data-fight="1">${c.fought ? 'Fight on' : 'Fight'}</button>
        <button class="btn" data-act="take_cover">Take cover</button>
        <button class="btn" data-act="flee">Flee</button>
        <button class="btn" data-act="payoff" ${((S.wagons.find(x => x.uid === c.wagonUid) || {}).cash || 0) >= c.payoffCost ? '' : 'disabled'}>Pay off ${money(c.payoffCost)}</button></div>`}`;
  }
  if (html === last) return;
  last = html; box.innerHTML = html; box.hidden = false;
}
