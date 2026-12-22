// devtools.js: Dev Tools for showing Claude (or anyone) what should change. Not part of the game: main.js loads this
// file only when the address has ?dev. How to use it: docs/DEVTOOLS.md.
//   - Pause holds the game clock (main.js clockBlocked looks for the dev-paused class on <body>).
//   - Pick selects anything on screen. Changes become CSS rules in one <style>, not inline styles, because the screens
//     redraw themselves about twice a second and would lose those.
//   - The map is a drawing, so it has no sliders: picking it records the place and what is drawn there, for a note.
//   - Changes and notes stay in this browser (dtd_dev_notes) until cleared. Nothing is sent anywhere.
// The panel lives in a shadow root, so the game's styles and the changes made here cannot reach it.
import { GAME_VERSION } from '../src/config.js';

const KEY = 'dtd_dev_notes';
const PALETTE = ['paper', 'card', 'ink', 'sage', 'blue', 'oxide', 'gold', 'grey', 'leather']; // style.css :root
const FONTS = { display: 'EB Garamond', ui: 'Alegreya Sans', hand: 'Caveat' };
const TAGS = ['Too big', 'Too small', 'Color', 'Move', 'Reword', 'Remove', 'Bug', 'Idea'];
const SLIDERS = [ // [property, label, min, max]
  ['font-size', 'Text size', 8, 60], ['padding', 'Padding', 0, 40], ['border-width', 'Border', 0, 8], ['border-radius', 'Corners', 0, 30],
];
const COLORS = [['color', 'Text'], ['background-color', 'Background'], ['border-color', 'Border']];
const STATE_CLASS = new Set(['on', 'pos', 'neg', 'out']); // classes that come and go
const NAMED_DATA = new Set(['act', 'tab', 'sub', 'do', 'filter', 'panel']); // data-* whose value says what a button is

// ---------- pure helpers (tests/devtools.test.js) ----------
/** The changes as CSS. !important, so they also win over hover and phone rules. */
export function cssText(changes) {
  return changes.map((c) => `${c.sel}{${Object.entries(c.props).map(([p, v]) => `${p}:${v.to}!important`).join(';')}}`).join('\n');
}

/** Record one property change: [changes] with the first "from" kept, however often it is moved. */
export function withChange(changes, { sel, label, where }, prop, from, to) {
  const old = changes.find((c) => c.sel === sel) || { sel, label, where, props: {} };
  const next = { ...old, props: { ...old.props, [prop]: { from: old.props[prop] ? old.props[prop].from : from, to } } };
  return changes.some((c) => c.sel === sel) ? changes.map((c) => (c.sel === sel ? next : c)) : [...changes, next];
}

/** Everything as Markdown, to paste into a conversation. */
export function report({ changes, notes }, { version, screen }) {
  const out = [`# Dev notes, Dust to Dollars ${version}`, `Screen now: ${screen}`];
  if (changes.length) {
    out.push('', '## Style changes');
    for (const c of changes) out.push(`- ${c.label} (${c.where})`, `  - \`${c.sel}\``, ...Object.entries(c.props).map(([p, v]) => `  - ${p}: ${v.from} -> ${v.to}`));
  }
  if (notes.length) {
    out.push('', '## Notes');
    notes.forEach((n, i) => out.push(`${i + 1}. ${n.tag ? `**${n.tag}.** ` : ''}${n.text}`, `   - On: ${n.label} (${n.where}, ${n.screen}, ${n.date})`, ...(n.sel ? [`   - \`${n.sel}\``] : [])));
  }
  if (!changes.length && !notes.length) out.push('', 'Nothing noted yet.');
  return out.join('\n') + '\n';
}

// ---------- selectors ----------
function part(el) {
  const cls = [...el.classList].filter((c) => !STATE_CLASS.has(c)).map((c) => '.' + CSS.escape(c)).join('');
  const data = Object.keys(el.dataset).map((k) => {
    const name = 'data-' + k.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase());
    return NAMED_DATA.has(k) ? `[${name}="${CSS.escape(el.dataset[k])}"]` : `[${name}]`;
  }).join('');
  return el.tagName.toLowerCase() + cls + data;
}

/** A selector from the nearest id down to `el`: for everything of its kind, or (one) for this one alone. */
function selectorOf(el, one) {
  const steps = [];
  for (let e = el; e && e !== document.documentElement; e = e.parentElement) {
    if (e.id) { steps.unshift('#' + CSS.escape(e.id)); break; }
    if (e === document.body) { steps.unshift('body'); break; }
    steps.unshift(part(e) + (one ? `:nth-child(${[...e.parentElement.children].indexOf(e) + 1})` : ''));
  }
  return steps.join(' > ');
}

function labelOf(el) {
  const words = (el.getAttribute('aria-label') || el.innerText || el.getAttribute('alt') || '').replace(/\s+/g, ' ').trim();
  const kind = { BUTTON: 'Button', IMG: 'Picture', INPUT: 'Input', H1: 'Heading', H2: 'Heading', H3: 'Heading', H4: 'Heading', P: 'Text', SMALL: 'Small text', IFRAME: 'Saloon game' }[el.tagName] || 'Box';
  return `${kind}${words ? ` "${words.length > 40 ? words.slice(0, 39) + '\u2026' : words}"` : el.tagName === 'IMG' ? ` ${el.getAttribute('src')}` : ''}`;
}

const hex = (rgb) => { // "rgb(1, 2, 3)" -> "#010203"; see-through -> ''
  const n = (rgb.match(/[\d.]+/g) || []).map(Number);
  return n.length < 3 || n[3] === 0 ? '' : '#' + n.slice(0, 3).map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
};
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---------- the panel ----------
const CSS_PANEL = `
:host{all:initial}
*{box-sizing:border-box;font:14px/1.35 system-ui,sans-serif}
[hidden]{display:none!important}
.box{position:fixed;left:8px;top:72px;z-index:200;width:min(310px,calc(100vw - 16px));max-height:min(620px,calc(100dvh - 90px));display:flex;flex-direction:column;background:#1d2430;color:#e8edf4;border:1px solid #5b6b82;border-radius:8px;box-shadow:0 8px 28px rgba(0,0,0,.5)}
.head{display:flex;align-items:center;gap:6px;padding:6px 8px;cursor:move;touch-action:none;user-select:none;border-bottom:1px solid #3a4658}
.head b{flex:1;font-weight:700}
.body{overflow:auto;padding:8px;display:flex;flex-direction:column;gap:8px}
button,select,textarea{color:inherit;background:#2c3646;border:1px solid #5b6b82;border-radius:5px}
button{min-height:34px;padding:0 10px;cursor:pointer}
button:hover{background:#3a475b}
button[aria-pressed=true]{background:#5fa8ff;border-color:#5fa8ff;color:#0b1420}
button[disabled]{opacity:.4;cursor:default}
.line{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
.line>.grow{flex:1}
.sel{padding:6px 8px;background:#2c3646;border-radius:5px;overflow-wrap:anywhere}
.sel small,.hint{color:#aab6c6;font-size:12px}
.ctl{display:grid;grid-template-columns:78px 1fr 44px;gap:6px;align-items:center}
.ctl input[type=range]{width:100%;accent-color:#5fa8ff}
.ctl output{text-align:right;font-variant-numeric:tabular-nums}
.ctl select{min-height:32px;grid-column:2/4}
.sw{display:flex;gap:3px;flex-wrap:wrap;grid-column:2/4;align-items:center}
.sw button{min-height:0;width:17px;height:20px;padding:0;border-radius:3px}
input[type=color]{width:26px;height:24px;padding:0;border:1px solid #5b6b82;background:none}
.chips button{min-height:28px;padding:0 8px;border-radius:14px}
textarea{width:100%;padding:6px;resize:vertical}
details{border-top:1px solid #3a4658;padding-top:6px}
summary{cursor:pointer;font-weight:700}
ul{list-style:none;margin:6px 0;padding:0}
li{display:flex;gap:6px;align-items:flex-start;padding:4px 0;border-bottom:1px solid #3a4658}
li span{flex:1;overflow-wrap:anywhere}
li button{min-height:26px;padding:0 8px}
.veil{position:fixed;inset:0;z-index:190;cursor:crosshair;background:rgba(95,168,255,.08)}
.veil p{position:absolute;left:50%;top:4px;transform:translateX(-50%);margin:0;padding:4px 4px 4px 12px;white-space:nowrap;background:#1d2430;color:#e8edf4;border-radius:20px;pointer-events:none}
.veil button{margin-left:8px;border-radius:16px;pointer-events:auto}
.ring{position:fixed;z-index:189;pointer-events:none;border:2px solid #5fa8ff;box-shadow:0 0 0 1px #0b1420}
@media (max-width:699px){.box{max-height:46dvh}}`;

const HTML = `<div class="ring" hidden></div><div class="veil" hidden><p>Tap what you mean <button>Cancel</button></p></div>
<div class="box" role="region" aria-label="Dev Tools">
  <div class="head"><b>Dev Tools</b><button data-a="pause" aria-pressed="false">Pause</button><button data-a="fold" aria-label="Fold or unfold">\u2013</button></div>
  <div class="body">
    <div class="line"><button class="grow" data-a="pick" aria-pressed="false">Pick something</button><button data-a="up">Select its box</button></div>
    <div class="sel"></div>
    <div class="edit" hidden></div>
    <div class="note"><div class="line chips">${TAGS.map((t) => `<button data-tag="${t}" aria-pressed="false">${t}</button>`).join('')}</div>
      <textarea rows="2" aria-label="Comment" placeholder="Quick comment" style="margin:6px 0"></textarea>
      <div class="line"><button class="grow" data-a="note">Save note</button></div></div>
    <details class="pal"><summary>Whole-game colors</summary><div></div></details>
    <details class="saved" open><summary></summary><ul></ul>
      <div class="line"><button class="grow" data-a="copy">Copy report</button><button data-a="file">Download</button><button data-a="clear">Clear all</button></div>
      <div class="line" style="margin-top:6px"><button data-a="compare" aria-pressed="false">Show original look</button></div>
      <textarea class="out" rows="5" readonly hidden aria-label="Report"></textarea></details>
    <div class="hint" role="status"></div>
  </div></div>`;

export function mount({ api, mapAt }) {
  const host = document.createElement('div');
  host.id = 'devtools';
  document.body.appendChild(host);
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `<style>${CSS_PANEL}</style>${HTML}`;
  const sheet = document.head.appendChild(document.createElement('style'));
  const $ = (q) => root.querySelector(q);
  const box = $('.box'), veil = $('.veil'), ring = $('.ring'), edit = $('.edit'), comment = $('.note textarea'), out = $('.out');

  let db = { changes: [], notes: [] };
  try { const j = JSON.parse(localStorage.getItem(KEY)); if (j && Array.isArray(j.changes) && Array.isArray(j.notes)) db = j; } catch (e) { /* none yet, or no storage */ }
  let el = null, one = false, mapPick = null, tag = '', original = false, sureClear = false;

  const where = () => {
    const app = document.getElementById('app'), sub = app.querySelector('#subnav:not([hidden]) [aria-current] span');
    const over = document.querySelector('.splash:not([hidden])') ? 'title screen' : document.querySelector('.modal.settings') ? 'Settings' : document.querySelector('.mg') ? 'Saloon game' : '';
    return over || `${app.dataset.tab} tab${sub ? `, ${sub.textContent}` : ''}`;
  };
  const screen = () => `${innerWidth} x ${innerHeight}`;
  const target = () => (el ? { sel: selectorOf(el, one), label: labelOf(el), where: where() } : null);
  const say = (t) => { $('.hint').textContent = t; };

  function store() {
    try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { say('This browser will not store notes: copy the report before you leave.'); }
    sheet.textContent = original ? '' : cssText(db.changes);
    paintSaved();
  }

  function set(t, prop, from, to) { db = { ...db, changes: withChange(db.changes, t, prop, from, to) }; store(); }

  function paintSelection() {
    const t = target();
    $('.sel').innerHTML = mapPick ? `${esc(mapPick.label)}<br><small>The map is a drawing: leave a note, no sliders here.</small>`
      : t ? `${esc(t.label)}<br><small>${document.querySelectorAll(t.sel).length} selected on this screen</small>` : '<small>Nothing picked. Open the screen you mean, then pick.</small>';
    $('[data-a=up]').disabled = !el || !el.parentElement || el.parentElement === document.body;
    edit.hidden = !el;
    if (!el) return;
    const cs = getComputedStyle(el), px = (p) => Math.round(parseFloat(cs.getPropertyValue({ padding: 'padding-top', 'border-width': 'border-top-width', 'border-radius': 'border-top-left-radius' }[p] || p)) || 0);
    const pic = el.tagName === 'IMG';
    const sliders = pic ? [['width', 'Size', 8, 240]] : SLIDERS;
    const font = Object.keys(FONTS).find((k) => cs.fontFamily.replace(/["']/g, '').startsWith(FONTS[k])) || '';
    edit.innerHTML = `<div class="line" role="group" aria-label="What to change"><button data-one="" aria-pressed="${!one}">All like this</button><button data-one="1" aria-pressed="${one}">Only this one</button></div>
      ${sliders.map(([p, l, a, b]) => `<label class="ctl"><span>${l}</span><input type="range" data-p="${p}" min="${a}" max="${b}" value="${px(p)}"><output>${px(p)}</output></label>`).join('')}
      ${pic ? '' : `<label class="ctl"><span>Font</span><select data-font><option value="">${font ? 'Pick a font' : 'Other'}</option>${Object.entries(FONTS).map(([k, n]) => `<option value="${k}" ${k === font ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      ${COLORS.map(([p, l]) => { const c = hex(cs.getPropertyValue(p === 'border-color' ? 'border-top-color' : p)); return `<div class="ctl"><span>${l}${c ? '' : ' (none)'}</span><span class="sw"><input type="color" data-c="${p}" value="${c || '#e7ddc7'}" aria-label="${l} color">${PALETTE.map((n) => `<button data-c="${p}" data-v="${n}" title="${n}" aria-label="${l}: ${n}" style="background:${getComputedStyle(document.documentElement).getPropertyValue('--' + n)}"></button>`).join('')}</span></div>`; }).join('')}`}
      <div class="line"><button data-a="reset">Undo changes to this</button></div>`;
  }

  function paintPalette() {
    const cs = getComputedStyle(document.documentElement);
    $('.pal div').innerHTML = PALETTE.map((n) => `<label class="ctl"><span>${n}</span><span class="sw"><input type="color" data-root="${n}" value="${cs.getPropertyValue('--' + n).trim().toLowerCase()}"></span></label>`).join('')
      + '<p class="hint">These recolor every screen. The names and marks on the map keep their own colors.</p>';
  }

  function paintSaved() {
    $('.saved summary').textContent = `Saved: ${db.changes.length} change${db.changes.length === 1 ? '' : 's'}, ${db.notes.length} note${db.notes.length === 1 ? '' : 's'}`;
    $('.saved ul').innerHTML = db.changes.map((c, i) => `<li><span>${esc(c.label)}: ${esc(Object.entries(c.props).map(([p, v]) => `${p} ${v.to}`).join(', '))}</span><button data-del="changes,${i}" aria-label="Delete">\u00d7</button></li>`).join('')
      + db.notes.map((n, i) => `<li><span>${n.tag ? `<b>${esc(n.tag)}.</b> ` : ''}${esc(n.text)} <small class="hint">${esc(n.label)}</small></span><button data-del="notes,${i}" aria-label="Delete">\u00d7</button></li>`).join('');
  }

  // The screens redraw themselves, so the picked element is found again by its place, and the ring follows it.
  let place = '';
  function choose(e) { el = e; mapPick = null; place = e ? selectorOf(e, true) : ''; paintSelection(); follow(); }
  function follow() {
    if (el && !el.isConnected) el = document.querySelector(place) || el;
    const r = el && el.isConnected ? el.getBoundingClientRect() : null;
    ring.hidden = !r || !r.width || !veil.hidden;
    if (r) Object.assign(ring.style, { left: `${r.left - 2}px`, top: `${r.top - 2}px`, width: `${r.width + 4}px`, height: `${r.height + 4}px` });
  }
  setInterval(follow, 200);

  function picking(on) { veil.hidden = !on; box.hidden = on; say(''); } // the panel steps aside: on a phone it covers half the screen
  // A clear sheet over the game takes the tap, so nothing underneath reacts and switched-off buttons can be picked too.
  veil.addEventListener('click', (e) => {
    picking(false);
    if (e.target.closest('button')) return; // Cancel
    host.style.display = 'none';
    const hit = document.elementFromPoint(e.clientX, e.clientY);
    host.style.display = '';
    if (!hit) return;
    if (hit.closest('#map-area') && !hit.closest('button, .install, p')) {
      const m = mapAt(e.clientX, e.clientY);
      const what = m.wagon || m.town || m.layers[0] || 'Terrain';
      choose(null);
      mapPick = { label: `Map: ${what}${m.lon === null ? '' : ` at ${m.lat.toFixed(3)}, ${m.lon.toFixed(3)}, zoom ${m.zoom.toFixed(1)}`}${m.layers.length ? ` [${m.layers.join('; ')}]` : ''}` };
      paintSelection();
    } else choose(hit);
  });

  const reportText = () => report(db, { version: GAME_VERSION, screen: screen() });
  const acts = {
    pause(b) { const on = document.body.classList.toggle('dev-paused'); b.setAttribute('aria-pressed', on); b.textContent = on ? 'Paused' : 'Pause'; },
    fold(b) { const body = $('.body'); body.hidden = !body.hidden; b.textContent = body.hidden ? '+' : '\u2013'; },
    pick() { picking(veil.hidden); },
    up() { if (el && el.parentElement) choose(el.parentElement); },
    reset() { const s = target().sel; db = { ...db, changes: db.changes.filter((c) => c.sel !== s) }; store(); paintSelection(); },
    note() {
      const text = comment.value.trim();
      if (!text && !tag) { say('Choose a tag or write a comment first.'); return; }
      const t = mapPick ? { sel: '', label: mapPick.label, where: where() } : target() || { sel: '', label: 'The whole screen', where: where() };
      db = { ...db, notes: [...db.notes, { ...t, tag, text, screen: screen(), date: api.dateOf(gameHour()) }] };
      comment.value = ''; tag = ''; paintTags(); store(); say('Note saved.');
    },
    async copy() {
      const text = reportText();
      try { await navigator.clipboard.writeText(text); out.hidden = true; say('Report copied. Paste it to Claude.'); }
      catch (e) { out.value = text; out.hidden = false; out.focus(); out.select(); say('Copy the text above.'); }
    },
    file() {
      const url = URL.createObjectURL(new Blob([reportText()], { type: 'text/markdown' }));
      const a = Object.assign(document.createElement('a'), { href: url, download: 'dev-notes.md' });
      a.click(); setTimeout(() => URL.revokeObjectURL(url), 5000);
    },
    clear(b) {
      if (!sureClear) { sureClear = true; b.textContent = 'Tap to confirm'; return; }
      db = { changes: [], notes: [] }; store(); paintSelection(); paintPalette(); say('Cleared.');
    },
    compare(b) { original = !original; b.setAttribute('aria-pressed', original); store(); },
  };
  const gameHour = () => { const d = api.mapDate(); return (Date.UTC(d.year, d.month - 1, d.day) - Date.UTC(1860, 0, 1)) / 3600000; };
  const paintTags = () => root.querySelectorAll('[data-tag]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.tag === tag));

  root.addEventListener('click', (e) => {
    const b = e.target.closest('.box button'); if (!b) return;
    if (b.dataset.a !== 'clear' && sureClear) { sureClear = false; $('[data-a=clear]').textContent = 'Clear all'; }
    if (b.dataset.a) { acts[b.dataset.a](b); if (b.dataset.a === 'clear' && !db.changes.length && !db.notes.length) { sureClear = false; b.textContent = 'Clear all'; } }
    else if (b.dataset.tag) { tag = tag === b.dataset.tag ? '' : b.dataset.tag; paintTags(); }
    else if (b.dataset.one !== undefined) { one = Boolean(b.dataset.one); paintSelection(); }
    else if (b.dataset.v) { setProp(b.dataset.c, `var(--${b.dataset.v})`); paintSelection(); }
    else if (b.dataset.del) { const [k, i] = b.dataset.del.split(','); db = { ...db, [k]: db[k].filter((_, n) => n !== +i) }; store(); if (el) paintSelection(); }
  });

  function setProp(p, to) {
    const cs = getComputedStyle(el);
    const from = p === 'border-color' ? hex(cs.borderTopColor) : /color$/.test(p) ? hex(cs.getPropertyValue(p)) || 'none' : p === 'font-family' ? cs.fontFamily.split(',')[0] : cs.getPropertyValue(p);
    set(target(), p, from, to);
    if (p === 'border-width' && cs.borderTopStyle === 'none') set(target(), 'border-style', 'none', 'solid');
  }
  root.addEventListener('input', (e) => {
    const i = e.target;
    if (i.dataset.p) {
      i.nextElementSibling.textContent = i.value;
      setProp(i.dataset.p, `${i.value}px`);
      if (i.dataset.p === 'width') setProp('height', `${i.value}px`);
    } else if (i.dataset.c) setProp(i.dataset.c, i.value);
    else if (i.dataset.font !== undefined && i.value) setProp('font-family', `var(--${i.value})`);
    else if (i.dataset.root) set({ sel: ':root', label: 'Whole-game colors', where: 'every screen' }, `--${i.dataset.root}`, getComputedStyle(document.documentElement).getPropertyValue(`--${i.dataset.root}`).trim(), i.value);
  });

  // Typing here must not reach the game (space is the clock button).
  host.addEventListener('keydown', (e) => e.stopPropagation());
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !veil.hidden) picking(false); }, true);

  // Drag the panel out of the way by its title.
  $('.head').addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    const r = box.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top, head = e.currentTarget;
    head.setPointerCapture(e.pointerId);
    const move = (m) => { box.style.left = `${Math.max(0, Math.min(innerWidth - r.width, m.clientX - dx))}px`; box.style.top = `${Math.max(0, Math.min(innerHeight - 48, m.clientY - dy))}px`; };
    head.addEventListener('pointermove', move);
    head.addEventListener('pointerup', () => head.removeEventListener('pointermove', move), { once: true });
  });

  store(); paintSelection(); paintPalette();
}
