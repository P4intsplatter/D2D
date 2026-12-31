// Combat modal. Shown whenever api.combat() returns a combatState; hidden when it returns null.
// Fight opens the shootout (minigames/shootout) in a frame over everything. That page only says what the player did; every
// result comes from combat.js through api.combatAction, so the page can't decide a fight.
// Take cover does the same with minigames/cover, on ground it has a map for (api.coverGround()); elsewhere it is a throw of the dice.
// api needs: hidden() -> the Take Cover game as it stands (cover.js), combat() -> combatState|null, combatAction(action, hit) -> combatState, fleeChance(), combatOdds() -> odds in combat.js, gender(), hats(uid), soundOn(), gang() -> { id, name, story }|null,
//   combatResolve() -> {won, status, lootCash, cargoLost, damage, xp, xpSkill, levelUps}. It is called once, applies the result to state, and must clear combat() to null.
//   xp = XP gained in skill xpSkill (a name); levelUps = text like "Marksmanship is now level 2." or ''.
// combatState: see startCombat in combat.js. outlawHp is how many outlaws still stand, of outlawMax.
// combatResolve() also returns paid (dollars handed over when status is "paid").
import { money, num, pretty, ART } from './fmt.js';
import { sunk } from '../cover.js';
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
  box.className = 'modal fight'; box.hidden = true;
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

// ---- the two sides: a face for each outlaw, and for the crew a vest for each hit it can still take (in Take Cover: what it hides behind) ----
const COUNT = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const count = (n) => COUNT[n] || num(n), Cap = (s) => s[0].toUpperCase() + s.slice(1);
const often = (p) => { const n = Math.round(p * 10); return n === 5 ? 'about half the time' : `about ${n} times in 10`; };
const share = (p) => (p < .47 ? 'almost half' : p < .55 ? 'half' : p < .63 ? 'over half' : p < .71 ? 'two thirds' : p < .8 ? 'three quarters' : 'most');
const CROSS = '<svg viewBox="0 0 40 52" aria-hidden="true"><path d="M8 10L32 42M33 9L7 43"/></svg>';

function sides(c, over) {
  const w = S.wagons.find((x) => x.uid === c.wagonUid) || {}, o = api.combatOdds(), down = c.outlawMax - c.outlawHp, cargo = Object.values(w.cargo || {}).some((q) => q > 0);
  const faces = Array.from({ length: c.outlawMax }, (_, i) => `<span class="${i < down ? 'down' : ''}"><img src="${ART.outlaw(i, c.ground)}" alt="">${i < down ? CROSS : ''}</span>`).join('');
  const them = `<div><b>${down ? (c.outlawHp ? `${Cap(count(c.outlawHp))} of ${count(c.outlawMax)} left` : 'All of them are down') : `${Cap(count(c.outlawMax))} outlaws`}</b>
    <div class="faces" role="img" aria-label="${num(c.outlawHp)} of ${num(c.outlawMax)} standing">${faces}</div>${over ? '' : `<small>One hit drops each.${c.hide ? '' : ` They hit you ${often(o.theirAim)}.`}</small>`}</div>`;
  const lose = cargo ? `they take ${share(o.cargoShare)} ${o.cargoShare < .63 && o.cargoShare >= .55 ? '' : 'of '}your cargo` : 'they shoot up your wagon';
  let art, line;
  if (c.hide) {
    const up = c.hide.pieces.filter((p) => !sunk(p)).length;
    art = `<div class="hidden-by" role="img" aria-label="${num(up)} of ${num(c.hide.pieces.length)} still hold">${c.hide.pieces.map((p) => `<span class="${sunk(p) ? 'down' : ''}"><img src="${ART.coverPiece(p.art, c.hide.ground)}" alt="">${sunk(p) ? CROSS : ''}</span>`).join('')}</div>`;
    line = `Lose all of it, and ${lose}.`;
  } else {
    const hat = api.hats(c.wagonUid).worn, me = api.gender(), many = o.hitsMax > 15 ? ' many most' : o.hitsMax > 6 ? ' many' : o.hitsMax === 4 ? ' four' : '';
    art = `<span class="me ${me}"><img src="${ART.head(me, hat && hat.id)}" alt=""></span><div class="vests${many}" role="img" aria-label="${num(o.hitsLeft)} of ${num(o.hitsMax)} hits left">${Array.from({ length: o.hitsMax }, (_, i) => `<img class="${i < o.hitsLeft ? '' : 'gone'}" src="${ART.vest}" alt="">`).join('')}</div>`;
    line = `You can take about ${count(o.hitsLeft)} ${o.hitsLeft === o.hitsMax ? '' : 'more '}${o.hitsLeft === 1 ? 'hit' : 'hits'}. Lose, and ${lose}.`;
  }
  const crew = c.guards ? `You and ${count(c.guards)} ${c.guards === 1 ? 'guard' : 'guards'}` : 'You';
  return `<div class="sides">${them}<div><b>${c.hide ? 'Your cover' : crew}</b><div class="crew">${art}</div>${over ? '' : `<small>${line}</small>`}</div></div>`;
}

/** A choice: its icon, its name, and a line on what it means. */
const choice = (cls, attrs, what, name, line) => `<button class="btn ${cls}" ${attrs}>${icon(what)}<span>${name}<em>${line}</em></span></button>`;
const icon = (what) => `<img src="${ART.fight[what]}" alt="" width="40" height="40">`;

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
    const log = c.rounds && (c.log || []).length > 1 ? c.log.slice(-2) : [], cash = (S.wagons.find((x) => x.uid === c.wagonUid) || {}).cash || 0;
    const flee = over ? '' : choice('', 'data-act="flee"', 'flee', 'Flee', `${Math.round(api.fleeChance() * 100)} in 100`);
    html = `<h3>Outlaws!</h3>
      ${photo ? `<img class="gang-photo" src="${photo}" alt="">` : ''}${g ? `<p class="gang-story"><b>${g.name}.</b> ${g.story}</p>` : ''}
      ${log.length ? `<ul class="clog">${log.map((l) => `<li>${l}</li>`).join('')}</ul>` : ''}${sides(c, over)}
      ${over ? `<p><b>${msg}</b></p><button class="btn" data-finish="1">Continue</button>` : `<div class="acts">${c.hide ? choice('', 'data-page="cover"', 'cover', 'Back to cover', 'Your shot') + flee
        : choice('russet', 'data-page="shootout"', 'fight', c.fought ? 'Fight on' : 'Fight', 'Aim and shoot')
        + choice('', api.coverGround() ? 'data-page="cover"' : 'data-act="take_cover"', 'cover', 'Take cover', 'Hide and shoot') + flee
        + choice('clear', `data-act="payoff" ${cash >= c.payoffCost ? '' : 'disabled'}`, 'pay', 'Pay off', money(c.payoffCost))}</div>`}`;
  }
  if (html === last) return;
  last = html; box.innerHTML = html; box.hidden = false;
}
