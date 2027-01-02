// Skills (inside the Fleet panel): the player's level, the points to spend, and the four skills with what each of their levels brings.
// api needs: skills() -> {player:{level,xp,need,pct}, points, skills:[{id,name,level,max,boons (data/skills.json)}]}, spendPoint(id)
import { num } from './fmt.js';

let root, api, last = '';

export function mount(rootEl, state, a) {
  root = rootEl; api = a; last = '';
  root.innerHTML = '<div class="sk"></div>';
  root.onclick = (e) => {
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

function render() {
  if (!root) return;
  const { player, points, skills } = api.skills();
  const pNeed = player.need > 0 ? `${num(player.xp)} / ${num(player.need)} XP to level ${player.level + 1}` : 'Max level';
  const html = `<div class="card sk-card">${head('Player', `Level ${player.level}`)}
    ${bar(player.pct, pNeed)}<small>${pNeed}</small>
    <small>${points > 0 ? `<b class="pos">You have ${num(points)} skill ${points === 1 ? 'point' : 'points'} to spend.</b> A point spent stays spent.` : 'Each level brings 2 skill points and better contracts.'} Traveling, trading, contracts and fights all earn XP.</small></div>
    ${skills.map((s) => skill(s, points)).join('')}`;
  if (html === last) return;
  last = html;
  root.querySelector('.sk').innerHTML = html;
}
