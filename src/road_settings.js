// road_settings.js: pure. The two settings the owner gives each road on the drawing page (tools/route_editor.html), danger
// and weather, and what they do to a trip. The game (travel.js) and the page's Try a trip (tools/road_plan.js) both use it.
//
// A road's settings travel in its class label, "class|danger|weather|hard" (data/road_attrs.json), and so in the keys of a
// road's mix ("terrain|class|danger|weather|hard") and zones ("areaId|class|danger|..."). A key without them (a trip saved
// before 29 Dec 2026, a town's access link) means usual danger and the weather of the land.

/** Danger: outlaws and unrest. A road keeps `share` of what the country has there (its war and outlaw years too), plus `more` per km. */
export const DANGER = { patrolled: { label: 'Patrolled', share: 0.25, more: 0 }, usual: { label: 'Usual', share: 1, more: 0 }, risky: { label: 'Risky', share: 1, more: 0.8 }, notorious: { label: 'Notorious', share: 1, more: 2 } };
/** Weather: trouble per km from January to December, about 1 over the year. */
export const WEATHER = {
  hot: { label: 'Hot and dry', months: [0.3, 0.3, 0.6, 0.9, 1.3, 1.9, 2.1, 2, 1.4, 0.6, 0.3, 0.3] },
  cold: { label: 'Cold and snowy', months: [2.6, 2.6, 2, 1.4, 0.7, 0.4, 0.3, 0.3, 0.5, 0.9, 1.6, 2.3] },
  wet: { label: 'Wet and muddy', months: [1.7, 1.7, 1.5, 1.3, 0.9, 0.5, 0.3, 0.3, 0.5, 1.1, 1.7, 1.7] },
  open: { label: 'Open plains', months: [1.2, 1.1, 1, 1.2, 1.3, 1.2, 1, 0.9, 0.7, 0.6, 0.8, 1] },
};
export const HARD = { mild: { label: 'Mild', times: 0.5 }, usual: { label: 'Usual', times: 1 }, severe: { label: 'Severe', times: 2 } };
/** The weather of a road set to "land": it follows the ground, mile by mile. */
export const LAND = { desert: 'hot', mountain: 'cold', forest: 'wet', plains: 'open' };
/** The ground whose weather each kind is, for picking what happens (data/events.json goes by terrain). */
export const GROUND = Object.fromEntries(Object.entries(LAND).map(([terrain, sky]) => [sky, terrain]));
export const SAFE_SKY = 0.15; // how much weather counts, against danger, when the safest route is looked for
export const DRAG = 0.12; // weather above 1 per km slows and wears a wagon by this much for each 1 more

const known = new Map();
/** A mix key taken apart: { terrain, cls, danger, sky, hard }, sky being a key of WEATHER. */
export function settingsOf(key) {
  if (!known.has(key)) {
    const [terrain, cls, danger, weather, hard] = key.split('|');
    known.set(key, { terrain, cls, danger: DANGER[danger] || DANGER.usual, sky: WEATHER[weather] ? weather : LAND[terrain] || 'open', hard: HARD[hard] || HARD.usual });
  }
  return known.get(key);
}
/** Weather trouble per km of a mix key in a month (1-12). */
export const weatherPerKm = (key, month) => { const s = settingsOf(key); return WEATHER[s.sky].months[month - 1] * s.hard.times; };
/** What the weather multiplies hours and wear by. */
export const dragOf = (key, month) => 1 + DRAG * Math.max(0, weatherPerKm(key, month) - 1);
