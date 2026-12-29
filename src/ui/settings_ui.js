// Player tab (`settings` in the code), a screen over the game, laid out to fit a phone without scrolling (the owner's sketch,
// 27 Dec 2026): main menu, sound, male or female, back up and move a game between devices, protect the saves, Load Game, Reset Game, credits, undo.
// The game saves itself, so there is no Save button.
// api needs: exportCode() -> Promise<string>, exportFile() -> {filename, text},
//   previewImport(text) -> Promise<{ok:false,error} | {ok:true, compact, relation, current, incoming}>,
//   applyImport() -> {ok, error?}, hasBackup() -> bool, undoImport() -> {ok, error?}, newGame() -> {ok},
//   showSplash(), hideSplash(),
//   soundOn() -> bool, setSound(bool), gender() -> 'male' | 'female', setGender(gender), storagePersisted() -> Promise<boolean|null>, requestPersist() -> Promise<boolean>
import { money } from './fmt.js';

let root, api, box = null;
let view = null;

export function mount(rootEl, state, a) { root = rootEl; api = a; }
export function update() { /* static screen: re-rendered by its own actions */ }

// step: 'main' (default) or 'load' (opens straight on the load screen, e.g. from the title screen)
export function open(step = 'main') {
  close();
  box = document.createElement('div');
  box.className = 'modal settings';
  box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Player');
  box.addEventListener('click', onClick);
  box.addEventListener('change', onChange);
  box.addEventListener('input', (e) => { if (view && e.target.matches('[data-paste]')) view.paste = e.target.value; });
  root.appendChild(box);
  view = { step, from: step, code: '', paste: '', note: null, pending: null, persisted: undefined }; // persisted: undefined until the browser has said, null if it cannot
  render();
  Promise.resolve(api.storagePersisted()).then((p) => { if (box && view) { view.persisted = p; render(); } });
}

function close() {
  if (box) { box.remove(); box = null; }
  view = null;
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const when = (ms) => (ms ? new Date(ms).toLocaleString() : 'never saved');

function describe(s) {
  return `Level ${s.level}, ${money(s.cash)}, ${s.wagons} wagon${s.wagons === 1 ? '' : 's'}<br><small>Saved: ${esc(when(s.savedAt_ms))}</small>`;
}

const WARN = {
  older: 'This save is older than the game on this device.',
  different_game: 'This is a different game from the one on this device.',
  newer: 'This save is newer than the game on this device.',
  same: 'This looks like the same save you already have.',
};

// The sources named in the map style (map/styles/west-1860.json; the full list is map/attribution.json).
const link = (url, text) => `<a href="${url}" target="_blank" rel="noopener" style="color:inherit">${text}</a>`;
const MAP_CREDITS = `Elevation: AWS Terrain Tiles / Tilezen. Rainfall: PRISM Group, Oregon State University, ${link('https://prism.oregonstate.edu', 'prism.oregonstate.edu')}, accessed 20 Dec 2026.
  Land and water: Natural Earth; USGS National Atlas; USGS Watershed Boundary Dataset. Borders: Newberry Library, Atlas of Historical County Boundaries.
  Railroads and rivers: ${link('https://my.vanderbilt.edu/jeremyatack/data-downloads/', 'Jeremy Atack')}, Vanderbilt University. Trails: ${link('https://www.nps.gov/orgs/1453/gis-data.htm', 'National Park Service')}. Map drawn with MapLibre.`;

function render() {
  if (!box || !view) return;
  const note = view.note ? `<p class="note ${view.note.good ? 'pos' : 'neg'}">${esc(view.note.text)}</p>` : '<p class="note"></p>';

  if (view.step === 'confirm_import') {
    const p = view.pending;
    box.innerHTML = `<h3>Import this game?</h3>
      <div class="card"><b>This device now</b><span>${describe(p.current)}</span></div>
      <div class="card"><b>Imported</b><span>${describe(p.incoming)}</span></div>
      <p class="${p.relation === 'newer' || p.relation === 'same' ? '' : 'neg'}">${WARN[p.relation]}</p>
      ${p.compact ? '<small>Market prices reset to normal and recover by themselves.</small>' : ''}
      <small>Your current game is backed up first, so you can undo this under Player.</small>
      ${note}
      <div class="acts"><button class="btn alt" data-do="cancel_import">Cancel</button>
        <button class="btn" data-do="apply_import">Replace my game</button></div>`;
    return;
  }

  if (view.step === 'confirm_new') {
    box.innerHTML = `<h3>Reset the game?</h3>
      <p>This starts over from level 1. Your current game is backed up first, so you can undo this under Player.</p>${note}
      <div class="acts"><button class="btn alt" data-do="cancel_new">Keep playing</button>
        <button class="btn" data-do="apply_new">Reset game</button></div>`;
    return;
  }

  if (view.step === 'credits') {
    box.innerHTML = `<div class="acts"><button class="btn alt" data-do="back">Back</button></div><h3>Credits</h3><h4>Map</h4><small>${MAP_CREDITS}</small>`;
    return;
  }

  if (view.step === 'load') {
    box.innerHTML = `<h3>Load a game</h3>${note}
      <small>Paste a save code, or choose a save file. Your current game is backed up first, so you can undo this.</small>
      <textarea rows="4" placeholder="Paste a save code here" aria-label="Paste a save code" data-paste>${esc(view.paste)}</textarea>
      <div class="row-btns"><button class="btn" data-do="import_code">Load code</button>
        <label class="btn alt" style="display:inline-flex;align-items:center">Load file
          <input type="file" accept=".json,application/json,text/plain" data-file hidden></label></div>
      <div class="acts"><button class="btn alt" data-do="back">Back</button></div>`;
    return;
  }

  box.innerHTML = `<div class="acts st-top"><button class="btn alt" data-do="main_menu">Main menu</button><button class="btn" data-do="close">Close</button></div>
    <label class="pref st-sound"><span>Sound on</span><input type="checkbox" data-pref="sound" ${api.soundOn() ? 'checked' : ''}></label>
    <div class="st-gender" role="group" aria-label="Your character"><span>Your character</span>${['male', 'female'].map((g) => `<button class="btn alt" data-do="gender" data-gender="${g}" aria-pressed="${api.gender() === g}">${g === 'male' ? 'Male' : 'Female'}</button>`).join('')}</div>
    <h4>Back up or move your game</h4>
    <div class="acts"><button class="btn alt" data-do="copy">Copy Code</button><button class="btn alt" data-do="download">Download Save File</button></div>
    ${view.persisted === null ? '' : `<label class="pref"><span>Your browser may clear this game\u2019s data if the phone runs low on space. Protect?</span><input type="checkbox" data-pref="persist" ${view.persisted ? 'checked' : ''} ${view.persisted === false ? '' : 'disabled'}></label>`}
    <div class="acts st-three"><button class="btn alt" data-do="load_menu">Load Game</button><button class="btn alt" data-do="new_game">Reset Game</button><button class="btn alt" data-do="credits">Credits</button></div>
    ${api.hasBackup() ? '<button class="btn alt" data-do="undo">Undo last load or reset</button>' : ''}
    ${view.note ? note : ''}
    ${view.code ? `<textarea readonly rows="4" aria-label="Save code" data-code>${esc(view.code)}</textarea>` : ''}`;
}

async function readPaste() {
  const ta = box.querySelector('[data-paste]');
  view.paste = ta ? ta.value : view.paste;
  return view.paste;
}

async function previewFrom(text) {
  const r = await api.previewImport(text);
  if (!box || !view) return;
  if (!r.ok) { view.note = { text: r.error, good: false }; render(); return; }
  view.pending = r;
  view.note = null;
  view.step = 'confirm_import';
  render();
}

async function onClick(e) {
  const b = e.target.closest('[data-do]');
  if (!b || !view) return;
  const act = b.dataset.do;
  view.note = null;

  if (act === 'close') return close();

  if (act === 'gender') {
    api.setGender(b.dataset.gender); render();
    box.querySelector(`[data-gender="${b.dataset.gender}"]`).focus();
    return;
  }
  if (act === 'credits') { view.step = 'credits'; return render(); }
  if (act === 'load_menu') { view.step = 'load'; view.from = 'main'; return render(); }
  if (act === 'back') { if (view.from === 'load') return close(); view.step = 'main'; return render(); }
  if (act === 'main_menu') { close(); api.showSplash(); return; }

  if (act === 'copy') {
    const code = await api.exportCode();
    let copied = false;
    try { await navigator.clipboard.writeText(code); copied = true; } catch (err) { /* clipboard blocked */ }
    if (!box || !view) return; // closed meanwhile
    view.code = copied ? '' : code; // shown only to be copied by hand
    view.note = copied
      ? { text: 'Code copied. Paste it on your other device under Player, Load Game. It leaves out market prices, which recover on their own.', good: true }
      : { text: 'Select the code below and copy it.', good: true };
    render();
    const ta = box && box.querySelector('[data-code]');
    if (ta && !copied) { ta.focus(); ta.select(); }
    return;
  }

  if (act === 'download') {
    const { filename, text } = api.exportFile();
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    view.note = { text: 'Save file downloaded.', good: true };
    return render();
  }

  if (act === 'import_code') return previewFrom(await readPaste());
  if (act === 'cancel_import') { view.step = 'load'; view.pending = null; return render(); }

  if (act === 'apply_import') {
    const r = api.applyImport();
    if (!r.ok) { view.step = 'load'; view.note = { text: r.error, good: false }; return render(); }
    api.hideSplash();
    return close();
  }

  if (act === 'undo') {
    const r = api.undoImport();
    if (!r.ok) { view.note = { text: r.error, good: false }; return render(); }
    api.hideSplash();
    return close();
  }

  if (act === 'new_game') { view.step = 'confirm_new'; return render(); }
  if (act === 'cancel_new') { view.step = 'main'; return render(); }
  if (act === 'apply_new') { api.newGame(); api.hideSplash(); return close(); }
}

async function onChange(e) {
  const pref = e.target.closest('[data-pref]');
  if (pref && pref.dataset.pref === 'sound') { api.setSound(pref.checked); return; }
  if (pref) { // protect the saves: once the browser has promised, it cannot be taken back, so the box stays checked
    const ok = await api.requestPersist();
    if (!box || !view) return;
    view.persisted = ok;
    view.note = ok ? { text: 'Saves protected.', good: true } : { text: 'Your browser said no. Back up with a save file now and then.', good: false };
    return render();
  }
  const input = e.target.closest('[data-file]');
  if (!input || !input.files || !input.files[0] || !view) return;
  const file = input.files[0];
  if (file.size > 2_000_000) { view.note = { text: 'That file is too large to be a save.', good: false }; return render(); }
  let text = '';
  try { text = await file.text(); } catch (err) { view.note = { text: 'Could not read that file.', good: false }; return render(); }
  input.value = '';
  return previewFrom(text);
}
