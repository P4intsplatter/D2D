// progression.js: pure. The player's level, and the skills (data/skills.json) bought with the points each level brings.
// Everything the player does earns experience (awards.js); it only raises the level. state.ranks = { skill id: 0 to 10 }. Crafts (crafts.js) take points too.
// The ids are the skills' first names (trailcraft is now the Pioneer): a save has them, so they stay.
let SKILLS = [];

export const POINTS_PER_LEVEL = 2, MAX_LEVEL = 30;
const XP_SHARE = 0.35; // of what a deed is worth in awards.js, this much counts toward the level

export function init(data) {
  if (data && typeof data === "object") SKILLS = Array.isArray(data.skills) ? data.skills : [];
}

const skillDef = (id) => SKILLS.find((s) => s && s.id === id) || null;
const maxRank = (def) => Number(def?.max_level) || 10;

// ---- skills ----
/** The level of a skill, 0 to 10. */
export function rank(state, skillId) {
  return Math.max(0, Math.min(maxRank(skillDef(skillId)), Math.floor(Number(state?.ranks?.[skillId]) || 0)));
}
/** What a skill does now: its level times the boon's `per_level` (0.12 = 12%). */
export function boon(state, skillId, boonId) {
  const b = skillDef(skillId)?.boons.find((x) => x.id === boonId);
  return b ? rank(state, skillId) * b.per_level : 0;
}

/** Skill points: { earned, spent, left }. state.extraPoints: for what an old save had learned beyond its level (fromOldSkills). */
export function points(state) {
  const level = Math.max(1, Math.floor(Number(state?.level) || 1));
  const earned = (level - 1) * POINTS_PER_LEVEL + Math.max(0, Math.floor(Number(state?.extraPoints) || 0));
  const sum = (o) => Object.values(o || {}).reduce((n, r) => n + (Number(r) || 0), 0);
  const spent = sum(state?.ranks) + Object.values(state?.crafts || {}).reduce((n, c) => n + 1 + sum(c), 0); // a craft: one to learn it, and one for each level of its branches
  return { earned, spent, left: Math.max(0, earned - spent) };
}
/** Spend one point on a skill: { ok, rank } or { ok: false, error }. */
export function spend(state, skillId) {
  const def = skillDef(skillId);
  if (!def) return { ok: false, error: "SKILL_UNKNOWN" };
  if (rank(state, skillId) >= maxRank(def)) return { ok: false, error: "SKILL_FULL" };
  if (points(state).left < 1) return { ok: false, error: "NO_POINTS" };
  state.ranks = { ...(state.ranks || {}), [skillId]: rank(state, skillId) + 1 };
  return { ok: true, rank: state.ranks[skillId] };
}

// ---- the player's level ----
const EARLY = 0.6; // levels 2 to 10 take this much of the experience they once did, so that the first skill points come sooner (docs/BALANCE.md)
const needFor = (level) => Math.round(100 * Math.pow(level, 1.6) * (level < 10 ? EARLY : 1));

/** { level, xp, need, pct }: progress toward the next level (need is 0 at the last one). */
export function playerProgress(state) {
  const level = Math.max(1, Number(state?.level) || 1), xp = Math.max(0, Number(state?.xp) || 0);
  const need = level >= MAX_LEVEL ? 0 : needFor(level);
  // a save from before EARLY may hold more than its level now needs: it goes up at the next deed
  return { level, xp: need > 0 ? Math.min(xp, need) : xp, need, pct: need > 0 ? Math.min(1, xp / need) : 1 };
}

/** What a deed worth `amount` (awards.js) adds to the player's experience. */
export const gained = (amount) => Math.round(Math.max(0, Number(amount) || 0) * XP_SHARE);

/** Add experience for a deed. Returns the levels gained. */
export function addXp(state, amount) {
  const before = Number(state.level) || 1;
  state.xp = (Number(state.xp) || 0) + gained(amount);
  state.level = before;
  while (state.level < MAX_LEVEL && state.xp >= needFor(state.level)) { state.xp -= needFor(state.level); state.level += 1; }
  return state.level - before;
}

// ---- saves ----
/** The saved fields, checked: { ranks, crafts, extraPoints? }. Levels nobody could have paid for are all given back as points. */
export function sanitize(state, level) {
  const extra = Math.max(0, Math.min(40, Math.floor(Number(state.extraPoints) || 0))), ranks = {};
  for (const id of Object.keys(OLD_CURVES)) { const r = Math.max(0, Math.min(10, Math.floor(Number(state.ranks?.[id]) || 0))); if (r) ranks[id] = r; }
  const crafts = Object.fromEntries(Object.entries(state.crafts && typeof state.crafts === "object" ? state.crafts : {})
    .map(([id, c]) => [id, Object.fromEntries(Object.entries(c && typeof c === "object" ? c : {}).map(([b, r]) => [b, Math.max(0, Math.min(3, Math.floor(Number(r) || 0)))]).filter(([, r]) => r))]));
  const p = points({ level, ranks, crafts, extraPoints: extra }), broke = p.spent > p.earned;
  return { ranks: broke ? {} : ranks, crafts: broke ? {} : crafts, ...(extra ? { extraPoints: extra } : {}) };
}

// Until January 2027 each skill grew by itself from experience of its own: [for the first level, how much more for each next one].
const OLD_CURVES = { trailcraft: [80, 1.45], marksmanship: [100, 1.5], bargaining: [90, 1.4], animal_handling: [85, 1.45] };
/** What a save from then gets: a point for every skill level it had, if its player level brings fewer. */
export function fromOldSkills(skills, level) {
  let had = 0;
  for (const [id, [first, more]] of Object.entries(OLD_CURVES)) {
    let xp = Math.max(0, Number(skills?.[id]) || 0), need = first;
    for (let n = 0; n < 10 && xp >= need; n++) { xp -= need; need = Math.round(need * more); had += 1; }
  }
  return Math.max(0, had - points({ level }).earned);
}
