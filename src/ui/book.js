// An open book, for the Journal (news_ui.js; drawn in look.css, .jb). It is one wide picture, two pages with the binding between
// them, and the screen is a window on it:
//   Phone held upright  the ribbons at the book's edge ('marks'); a tap on one slides the window to the left page, then to the right
//   Wide screen         the whole book over the map, as wide as fits, under one row of tabs, with short ribbons at its right edge
//   In between          one page at a time, ribbons beside it
// Sliding moves the picture (a transform, which costs a phone next to nothing). Going on to the next two pages swings one sheet over
// on the binding. The text is cut into pages by the browser: each section is a row of columns (CSS multi-column), a page to each.
// A section always starts on a left page where two pages are shown; the empty right page this can leave is skipped on a phone.
// Turned by a tap on the right or left half, a swipe, or the arrow keys.
import { upright } from './fmt.js';

const PEEK = 18;            // how much of the facing page shows past the binding on a phone
const RIM = 7, LEAVES = 18; // the leather round the pages, and the edges of the pages under them (look.css has the same)
const REACH = 172;          // how far the ribbons stand out beside the book on a wide screen
const SLIDE = 380, TURN = 620; // ms
const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** One ribbon, drawn as an engraving: w by h pixels, its forked tail at the left (at the right if `flip`), the name along its wave. */
function ribbon(label, w, h, flip) {
  const H = 74, W = w * H / h, half = 24, X = (x) => (flip ? W - x : x).toFixed(1);
  const mid = (x) => 37 + 8 * Math.cos(x / 54), run = (a, b, off) => { let d = ''; const n = Math.max(2, Math.ceil(Math.abs(b - a) / 9)); for (let i = 0; i <= n; i++) { const x = a + (b - a) * i / n; d += `${i ? 'L' : 'M'}${X(x)} ${(mid(x) + off).toFixed(1)}`; } return d; };
  let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const end = W - 3; let fray = '';
  for (let i = 1; i < 8; i++) fray += `L${X(end - (i % 2 ? 3 : 0) - rnd())} ${(mid(end) - half + half * 2 * i / 8).toFixed(1)}`;
  const shape = `${run(4, end, -half)}${fray}${run(end, 4, half).replace('M', 'L')}L${X(23)} ${mid(23).toFixed(1)}Z`;
  // the shading: lines along the cloth, longest where it turns from the light
  let hatch = '';
  for (let off = -half + 2.4; off < half - 1; off += 2.7) {
    const t = -.15 + rnd() * .75; let from = null;
    for (let x = 8 + rnd() * 4; x < end; x += 4) {
      const dark = Math.cos((x - 200) / 38) > t && x > 8 + 13 * (1 - Math.abs(off) / half);
      if (dark && from === null) from = x;
      if ((!dark || x + 4 >= end) && from !== null) { if (x - from > 6) hatch += run(from, x, off); from = null; }
    }
  }
  const name = flip ? run(end, 30, 7.5) : run(32, end, 7.5), id = `rb-${label.toLowerCase()}`;
  return `<svg viewBox="0 0 ${W.toFixed(1)} ${H}" width="${w}" height="${h}" aria-hidden="true"><path class="cloth" d="${shape}"/><path class="hatch" d="${hatch}"/><path class="hem" d="${run(12, end - 3, -half + 2.6)}${run(12, end - 3, half - 2.6)}"/><path class="line" d="${shape}"/>
    <path id="${id}" d="${name}" fill="none"/><text${flip ? ' text-anchor="end"' : ''}><textPath href="#${id}"${flip ? ' startOffset="100%"' : ''}>${label}</textPath></text></svg>`;
}

/** Put a book in `root`. Returns { fill(sections), go(id, read), marks(), layout(), busy() }; a section is { id, label, html }. */
export function makeBook(root, title) {
  root.innerHTML = `<div class="jb" tabindex="0" role="group" aria-label="${title}. The arrow keys turn the pages"><h2 class="sr">${title}</h2><div class="jb-cam">
    <div class="jb-cover"></div><div class="jb-ribbons" role="group" aria-label="Sections"></div><div class="jb-paper l"></div><div class="jb-paper r"></div>
    <div class="jb-text"><div class="jb-strip"></div></div><button class="jb-back" aria-label="Back to the ribbons"><i><b>B</b><b>A</b><b>C</b><b>K</b></i></button><div class="jb-turn"></div></div></div>`;
  const box = root.firstChild, $ = (c) => box.querySelector(c), cam = $('.jb-cam'), strip = $('.jb-strip'), ribbons = $('.jb-ribbons'), turnBox = $('.jb-turn');
  let secs = [], at = { id: '', off: 0 }, reading = false; // the page you are on: a section, and how far into it
  let P = 0, per = 2, phone = false, beside = false, camX = 0, size = '', picked = '', drawn = '', anims = [];

  const sec = (id) => secs.find((s) => s.id === id) || secs[0];
  const page = () => { const s = sec(at.id); return s.start + Math.min(at.off, s.n - 1); };
  const holder = (p) => [...secs].reverse().find((s) => s.start <= p);
  const first = (p) => (per === 2 ? p - p % 2 : p); // the lowest page on show with p
  const shift = (p) => (per === 2 ? -first(p) * P : (1 - p) * P);
  const camFor = (p) => (!phone ? camX : reading ? (p % 2 ? 2 * PEEK - box.clientWidth : 0) : Math.round(box.clientWidth * .54));

  function finish() { const a = anims; anims = []; a.forEach((x) => x.finish()); turnBox.innerHTML = ''; }
  function slide(el, from, to, ms, frames) {
    if (still() || from === to) return null;
    const a = el.animate(frames || [{ transform: `translateX(${from}px)` }, { transform: `translateX(${to}px)` }], { duration: ms, easing: 'cubic-bezier(.35,.05,.25,1)', fill: 'backwards' });
    anims.push(a); return a;
  }
  let camNow = 0;
  function moveCam(ms) { const to = camFor(page()), from = camNow; camNow = to; cam.style.transform = `translateX(${to}px)`; if (ms) slide(cam, from, to, ms); }

  /** The ribbons: on a phone out of the left side of the book, elsewhere out of the right side, under the tabs. */
  function drawRibbons() {
    const w = box.clientWidth, h = box.clientHeight, tabs = document.querySelector('#tabs').getBoundingClientRect(), me = box.getBoundingClientRect();
    const top = beside ? tabs.bottom - me.top + 8 : 16, pitch = Math.min(94, (h - top - 10) / secs.length), rh = Math.min(84, pitch + 14), out = Math.round(w * .54);
    const html = secs.map((s, i) => {
      const on = s.id === sec(at.id).id, over = RIM + LEAVES + 14, long = phone ? out + over : (beside ? w - camX - 2 * P : REACH) + over - 12;
      // all go under the pages; the one you are in lies on the edges of the leaves, and is cut where the top page begins
      const cut = !on ? '' : `;clip-path:inset(-20px ${phone ? `${over + 4 - RIM - LEAVES}px -20px -20px` : `-20px -20px ${over - RIM - LEAVES}px`})`;
      return `<button data-sec="${s.id}" aria-label="${s.label}" aria-pressed="${on}" style="--cloth:var(--rb-${s.id});top:${Math.round(top + i * pitch)}px;height:${Math.round(Math.max(pitch, 30))}px;width:${Math.round(long)}px;left:${Math.round(phone ? 4 - out : 2 * P - over)}px${cut}">${ribbon(s.label, Math.round(long), Math.round(rh), !phone)}</button>`;
    }).join('');
    if (html !== drawn) ribbons.innerHTML = drawn = html;
  }

  /** Show the page you are on: what is on the open pages, and which ribbon is picked. */
  function show() {
    const p = page(), a = first(p), s = sec(at.id);
    strip.style.transform = `translateX(${shift(p)}px)`;
    secs.forEach((x) => { x.el.style.visibility = x.start < a + per && x.start + x.n > a ? '' : 'hidden'; });
    box.classList.toggle('reading', reading || !phone); box.classList.toggle('phone', phone);
    box.style.setProperty('--now', `var(--rb-${s.id})`);
    if (picked !== s.id) { picked = s.id; drawRibbons(); }
  }

  /** One page of the text on its own paper, for the sheet that swings over. */
  function copy(p, cls) {
    const d = document.createElement('div'), s = p < 0 ? null : holder(p); d.className = `jb-face ${cls}`;
    d.innerHTML = `<div class="jb-paper ${cls}"></div><div class="jb-clip"></div>`;
    if (s) { const t = document.createElement('div'); t.className = 'jb-strip'; t.style.transform = `translateX(${-p * P}px)`; const c = s.el.cloneNode(true); c.style.visibility = ''; t.append(c); const no = strip.querySelector(`[data-no="${p}"]`); if (no) t.append(no.cloneNode(true)); d.lastChild.append(t); }
    return d;
  }

  function goTo(p) {
    finish();
    const from = page(), s = holder(p); at = { id: s.id, off: Math.min(p - s.start, s.n - 1) };
    const to = page(), a = first(from), b = first(to), fwd = b > a;
    if (a === b || still() || (phone && !reading)) { show(); return moveCam(SLIDE); }
    // the sheet: the last page of the lower pair on its front, the first page of the higher pair on its back, hinged on the binding
    const lo = Math.min(a, b), hi = Math.max(a, b), sheet = document.createElement('div'); sheet.className = 'jb-sheet';
    sheet.append(copy(per === 2 ? lo + 1 : lo, 'r'), copy(per === 2 ? hi : -1, 'l'));
    const rest = copy(per === 2 ? (fwd ? lo : hi + 1) : (fwd ? -1 : hi), fwd ? 'l' : 'r'); rest.classList.add('rest'); // the old page it has not reached yet
    turnBox.append(rest, sheet); show(); moveCam(TURN);
    const angles = [{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(-180deg)' }];
    const turn = slide(sheet, 0, 1, TURN, fwd ? angles : angles.reverse());
    turn.onfinish = () => { if (anims.includes(turn)) { anims = []; turnBox.innerHTML = ''; } };
  }

  function step(d) {
    if (phone && !reading) { if (d > 0) { reading = true; show(); moveCam(SLIDE); } return; }
    const p = page(), s = sec(at.id), i = secs.indexOf(s);
    let to = per === 2 && !phone ? first(p) + 2 * d : p + d;
    if (d > 0 && to >= s.start + s.n) { if (!secs[i + 1]) return; to = secs[i + 1].start; } // past an empty page
    if (d < 0 && to < s.start) { if (!i) { if (phone) marks(); return; } to = secs[i - 1].start + secs[i - 1].n - 1; }
    goTo(to);
  }

  function marks() { finish(); reading = false; show(); moveCam(SLIDE); }

  function layout(force) {
    const w = box.clientWidth, h = box.clientHeight; if (!w || !h || !secs.length) return;
    const now = `${w}x${h}`; if (!force && now === size) return;
    finish(); size = now; phone = upright();
    const tabs = document.querySelector('#tabs').getBoundingClientRect(), me = box.getBoundingClientRect();
    beside = !phone && tabs.bottom > me.top + 4; // the tabs are in the way: a phone on its side
    const room = phone ? w : beside ? Math.round(tabs.left - me.left) : w - REACH; // the space for the book
    per = phone || room >= 640 ? 2 : 1;
    P = phone ? w - PEEK : per === 2 ? Math.min(820, Math.floor((room - 16) / 2)) : room - PEEK - 6;
    camX = per === 2 ? Math.round((room - 2 * P) / 2) : PEEK - P;
    const m = phone ? 31 : 46, th = h - 82, text = P - 2 * m;
    for (const [k, v] of Object.entries({ '--p': P, '--m': m, '--w': text, '--h': th, '--fs': P > 560 ? 20 : 18 })) box.style.setProperty(k, `${v}px`);
    // cut the text into pages, and number them
    let p = 0; strip.querySelectorAll('.jb-no').forEach((x) => x.remove());
    for (const s of secs) {
      s.el.style.left = '0'; s.n = Math.max(1, Math.round((s.el.scrollWidth + 2 * m) / P)); s.start = p; s.el.style.left = `${p * P + m}px`;
      for (let i = 0; i < s.n; i++) strip.insertAdjacentHTML('beforeend', `<span class="jb-no" data-no="${p + i}" style="left:${(p + i) * P}px">${p + i + 1}</span>`);
      p += s.n; if (per === 2) p += p % 2;
    }
    picked = ''; show(); moveCam(0);
  }

  // turning: a tap, a swipe, a key
  let down = null, swiped = false;
  box.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; swiped = false; });
  box.addEventListener('pointerup', (e) => {
    if (!down) return; const dx = e.clientX - down.x, dy = e.clientY - down.y; down = null;
    if (Math.abs(dx) > 40 && Math.abs(dx) > 1.5 * Math.abs(dy)) { swiped = true; step(dx < 0 ? 1 : -1); }
  });
  box.addEventListener('pointercancel', () => { down = null; });
  box.addEventListener('click', (e) => {
    if (swiped) { swiped = false; e.stopPropagation(); return; }
    const b = e.target.closest('button');
    if (b && b.classList.contains('jb-back')) { marks(); return; }
    if (b && b.dataset.sec) { api.go(b.dataset.sec, true); box.focus({ preventScroll: true }); return; }
    if (b || e.target.closest('a')) return;
    const r = box.getBoundingClientRect(), mid = phone ? r.width / 2 : per === 2 ? camX + P : (P + PEEK) / 2;
    if (!phone && e.clientX - r.left > camX + 2 * P) return; // beside the book
    step(phone && !reading ? 1 : e.clientX - r.left < mid ? -1 : 1);
  }, true);
  box.addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); step(d); } });
  box.addEventListener('focusin', (e) => { // a button on another page of the section was reached with the Tab key
    const s = secs.find((x) => x.el.contains(e.target)); if (!s || anims.length) return;
    const p = s.start + Math.floor((e.target.getBoundingClientRect().left - s.el.getBoundingClientRect().left) / P);
    if (p !== page() && (first(p) !== first(page()) || phone)) { reading = true; goTo(p); }
  });
  new ResizeObserver(() => layout(false)).observe(box);
  document.fonts.ready.then(() => layout(true));

  const api = {
    fill(list) {
      finish();
      strip.innerHTML = list.map((s) => `<section class="jb-sec ${s.id}" aria-label="${s.label}">${s.html}</section>`).join('');
      secs = list.map((s, i) => ({ ...s, el: strip.children[i], start: 0, n: 1 }));
      if (!secs.some((s) => s.id === at.id)) { at = { id: secs[0].id, off: 0 }; reading = false; } // its last page is gone
      layout(true);
    },
    go(id, read) {
      if (!secs.length || !P) { at = { id, off: 0 }; reading = !!read; return; }
      if (phone && read && !reading) { finish(); at = { id: sec(id).id, off: 0 }; reading = true; show(); moveCam(SLIDE + 80); } // open there, then slide
      else goTo(sec(id).start);
    },
    marks() { finish(); reading = false; if (P && box.clientWidth) { layout(true); } },
    layout,
    busy: () => anims.some((a) => a.playState === 'running'), // a page is turning; a slide that is over stays in the list until the next one
  };
  return api;
}
