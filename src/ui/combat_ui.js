// Combat modal. Shown whenever api.combat() returns a combatState; hidden when it returns null.
// Fight opens the shootout (minigames/shootout) in a frame over everything. That page only says what the player did; every
// result comes from combat.js through api.combatAction, so the page can't decide a fight.
// Take cover does the same with minigames/cover, on ground it has a map for (api.coverGround()); elsewhere it is a throw of the dice.
// api needs: hidden() -> the Take Cover game as it stands (cover.js), combat() -> combatState|null, combatAction(action, hit) -> combatState, fleeChance(), soundOn(), gang() -> { id, name, story }|null,
//   combatResolve() -> {won, status, lootCash, cargoLost, damage, xp, xpSkill, levelUps}. It is called once, applies the result to state, and must clear combat() to null.
//   xp = XP gained in skill xpSkill (a name); levelUps = text like "Marksmanship is now level 2." or ''.
// combatState: see startCombat in combat.js. outlawHp is how many outlaws still stand, of outlawMax.
// combatResolve() also returns paid (dollars handed over when status is "paid").
import { money, num, pretty, ART } from './fmt.js';
import { toast } from './dialog.js';

let root, api, S, box, last = '', result = null, frameBox = null, page = null, slow = 0;

// ---- the shootout and Take Cover ----
const PAGES = { // plays: what the page may ask for
  shootout: { name: 'Shootout', type: 'd2d-fight', plays: ['fight', 'shoot', 'late', 'duck', 'flee'], arg: (m) => m.hit === true, failed: 'The shootout could not be loaded.',
    tell: (c) => ({ last: c.last, left: c.outlawHp, hp: c.playerHp, hpMax: c.playerMax, ammo: c.ammo, slower: c.slower, sound: api.soundOn() }) },
  cover: { name: 'Take Cover', type: 'd2d-cover', plays: ['hide', 'shoot', 'flee'], arg: (m) => m.arg, failed: 'Take Cover could not be loaded.', tell: (c) => ({ state: c.hide || api.hidden() }) },
};
function openPage(which) {
  if (frameBox) return;
  page = PAGES[which];
  frameBox = document.createElement('div');
  frameBox.className = 'mg'; frameBox.setAttribute('role', 'dialog'); frameBox.setAttribute('aria-modal', 'true'); frameBox.setAttribute('aria-label', page.name);
  const ground = encodeURIComponent((api.combat() || {}).ground || '');
  frameBox.innerHTML = `<iframe class="mg-frame" title="${page.name}" src="minigames/${which}/index.html?fight&ground=${ground}"></iframe>`;
  document.body.appendChild(frameBox);
  const frame = frameBox.firstChild; frame.addEventListener('load', () => frame.focus());
  slow = setTimeout(() => { closePage(); toast(`${page.failed} Try again, or choose something else.`); }, 20000); // until it says it is ready
}
function closePage() { clearTimeout(slow); if (frameBox) frameBox.remove(); frameBox = null; }

// The page asks { type: 'd2d-fight', id, what, hit? }; the answer is { type: 'd2d-fight-result', id, ...how things stand }. Take Cover: 'd2d-cover', and `arg` for `hit`.
function onMessage(e) {
  const frame = frameBox && frameBox.firstChild, m = e.data;
  if (!frame || e.source !== frame.contentWindow || e.origin !== location.origin || !m || m.type !== page.type) return;
  if (m.what === 'leave') { closePage(); render(); return; }
  if (m.what === 'ready') clearTimeout(slow);
  if (page.plays.includes(m.what) && api.combat() && api.combat().status === 'active') api.combatAction(m.what, page.arg(m));
  const c = api.combat(); if (!c) { closePage(); render(); return; }
  frame.contentWindow.postMessage({ type: `${page.type}-result`, id: m.id, status: c.status, odds: api.fleeChance(), ...page.tell(c) }, location.origin);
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
    if (b.dataset.page) { openPage(b.dataset.page); return; }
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
  if (!c) closePage(); // another game was loaded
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
    const g = over ? null : api.gang(), photo = g && ART.gang(g.id, c.ground);
    const msg = { won: 'The outlaws are down.', lost: 'You are overwhelmed.', fled: 'You got away.', paid: 'They take the money and ride off.' }[c.status];
    html = `<h3>Outlaws!</h3>
      <small>Outlaws: ${num(c.outlawHp)} of ${num(c.outlawMax)}</small>${bar(c.outlawHp, c.outlawMax, 'foe')}
      <small>Your crew${c.guards ? `, with ${num(c.guards)} ${c.guards === 1 ? 'guard' : 'guards'}` : ''}</small>${bar(c.playerHp, c.playerMax, 'me')}
      <ul class="clog">${(c.log || []).slice(-4).map(l => `<li>${l}</li>`).join('')}</ul>
      ${photo ? `<img class="gang-photo" src="${photo}" alt="">` : ''}${g ? `<p class="gang-story"><b>${g.name}.</b> ${g.story}</p>` : ''}
      ${over ? `<p><b>${msg}</b></p><button class="btn" data-finish="1">Continue</button>` : `<div class="acts">${c.hide ? `
        <button class="btn" data-page="cover">Back to cover</button>
        <button class="btn" data-act="flee">Flee</button></div>` : `
        <button class="btn" data-page="shootout">${c.fought ? 'Fight on' : 'Fight'}</button>
        <button class="btn" ${api.coverGround() ? 'data-page="cover"' : 'data-act="take_cover"'}>Take cover</button>
        <button class="btn" data-act="flee">Flee</button>
        <button class="btn" data-act="payoff" ${((S.wagons.find(x => x.uid === c.wagonUid) || {}).cash || 0) >= c.payoffCost ? '' : 'disabled'}>Pay off ${money(c.payoffCost)}</button></div>`}`}`;
  }
  if (html === last) return;
  last = html; box.innerHTML = html; box.hidden = false;
}
