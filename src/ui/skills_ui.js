// Skills (inside the Fleet panel): the player's level, the points to spend, and the four skills with what each of their levels brings, and the crafts.
// api needs: skills() -> {player:{level,xp,need,pct}, points, skills:[{id,name,level,max,boons (data/skills.json)}]}, spendPoint(id),
//            crafts() -> {open, level, points, branches (data/crafts.json), list:[{id,name,text,learned,ranks}]}, learnCraft(id, branch?)
import { num } from './fmt.js';

let root, api, last = '';

export function mount(rootEl, state, a) {
  root = rootEl; api = a; last = '';
  root.innerHTML = '<div class="sk"></div>';
  root.onclick = (e) => {
    const c = e.target.closest('[data-craft]');
    if (c) {
      const key = `[data-craft="${c.dataset.craft}"]`; api.learnCraft(c.dataset.craft, c.dataset.branch || null); render();
      const again = root.querySelector(`${key}[data-branch="${c.dataset.branch || 'hands'}"]`) || root.querySelector(key); if (again) again.focus({ preventScroll: true });
      return;
    }
    const b = e.target.closest('[data-point]'); if (!b) return;
    const id = b.dataset.point; api.spendPoint(id); render();
    const again = root.querySelector(`[data-point="${id}"]`); if (again) again.focus({ preventScroll: true });
  };
  render();
}

export function update() { render(); }

const bar = (pct, label) =>
  `<div class="cap" role="img" aria-label="${label}"><i style="width:${Math.round(Math.max(0, Math.min(1, pct)) * 100)}%"></i></div>`;
const head = (name, right) => `<div class="sk-head" style="display:flex;justify-content:space-between;gap:8px"><b>${name}</b><span>${right}</span></div>`;

/** A boon at `n` levels: "+12%", "-5%", "+6", or the share itself where there is one before the first level ("57%"). */
function worth(b, n, whole) {
  const pct = b.show.endsWith('%'), v = (n * b.per_level + (whole && b.from ? b.from : 0)) * (pct ? 100 : 1);
  return `${whole && b.from ? '' : v ? b.show[0].replace('-', '−') : ''}${Math.round(v * 10) / 10}${pct ? '%' : ''}`;
}

function skill(s, points) {
  const rows = s.boons.map((b) => `<tr><td>${b.name}</td>${b.soon ? `<td colspan="2"><small>${b.soon}</small></td>` : `<td>${worth(b, 1)}</td><td class="pos">${worth(b, s.level, true)}</td>`}</tr>`).join('');
  return `<div class="card sk-card">${head(s.name, `Level ${s.level} / ${s.max}`)}
    ${bar(s.level / s.max, `Level ${s.level} of ${s.max}`)}
    <table class="sk-boons"><thead><tr><th></th><th>Each level</th><th>Now</th></tr></thead><tbody>${rows}</tbody></table>
    ${points > 0 && s.level < s.max ? `<button class="btn" data-point="${s.id}" aria-label="Spend a point on ${s.name}">Spend a point</button>` : ''}</div>`;
}

function craft(c, branches, points) {
  if (!c.learned) return `<div class="card sk-card">${head(c.name, 'Not learned')}<small>${c.text}</small>${points > 0 ? `<button class="btn" data-craft="${c.id}">Learn it for a point</button>` : ''}</div>`;
  const rows = branches.map((b) => `<div class="sk-branch"><div><b>${b.name}</b> ${c.ranks[b.id]} / ${b.max_level}<small>${b.what}: ${worth(b, 1)} each level, ${worth(b, c.ranks[b.id], true)} now</small></div>
      ${points > 0 && c.ranks[b.id] < b.max_level ? `<button class="btn" data-craft="${c.id}" data-branch="${b.id}" aria-label="Spend a point on ${b.name} in ${c.name}">Add</button>` : ''}</div>`).join('');
  return `<div class="card sk-card">${head(c.name, 'Learned')}<small>${c.text}</small>${rows}</div>`;
}

function craftsPart() {
  const c = api.crafts();
  return `<h2 class="sec">Crafts</h2>${c.open ? `<p class="sk-note"><small>Made on the road, to sell or to keep for your home. Choose a craft for each wagon, above.</small></p>${c.list.map((x) => craft(x, c.branches, c.points)).join('')}`
    : `<p class="sk-note"><small>At level ${c.level} you can learn a craft, and make things to sell or keep while you travel.</small></p>`}`;
}

function render() {
  if (!root) return;
  const { player, points, skills } = api.skills();
  const pNeed = player.need > 0 ? `${num(player.xp)} / ${num(player.need)} XP to level ${player.level + 1}` : 'Max level';
  const html = `<div class="card sk-card">${head('Player', `Level ${player.level}`)}
    ${bar(player.pct, pNeed)}<small>${pNeed}</small>
    <small>${points > 0 ? `<b class="pos">You have ${num(points)} skill ${points === 1 ? 'point' : 'points'} to spend.</b> A point spent stays spent.` : 'Each level brings 2 skill points and better contracts.'} Traveling, trading, contracts and fights all earn XP.</small></div>
    ${skills.map((s) => skill(s, points)).join('')}${craftsPart()}`;
  if (html === last) return;
  last = html;
  root.querySelector('.sk').innerHTML = html;
}
