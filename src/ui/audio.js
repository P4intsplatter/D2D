// audio.js: sound effects, an ambient loop, a wagon-rolling loop, and mute (switched under Player).
// Browsers only allow sound after a tap, so nothing loads or plays until the first pointer/key event.
// Everything fails quietly: missing files, unsupported formats or no AudioContext just mean no sound.
export const FILES = {
  ambient: 'audio/ambient.ogg',
  travel: 'audio/travel.ogg',
  gunshot: 'audio/gunshot.ogg',
  cash: 'audio/cash.ogg',
};
export const VOLUME = { ambient: 0.35, travel: 0.3, gunshot: 0.8, cash: 0.6 };
export const MUTE_KEY = 'dtd_muted';
const FADE_S = 0.4;

/** env is injectable for tests: {document, window, fetch, storage}. Defaults come from the browser. */
export function createAudio(env = {}) {
  const doc = env.document || globalThis.document;
  const win = env.window || globalThis.window || globalThis;
  const fetchFn = env.fetch || (typeof fetch === 'function' ? fetch.bind(globalThis) : null);
  const storage = env.storage !== undefined ? env.storage : safeStorage();

  let ctx = null, master = null;
  let unlocked = false;
  let muted = readMuted();
  let wantTravel = false;
  const buffers = {};
  const loops = {};

  function safeStorage() {
    try { return globalThis.localStorage || null; } catch (e) { return null; }
  }
  function readMuted() {
    try { return !!storage && storage.getItem(MUTE_KEY) === '1'; } catch (e) { return false; }
  }
  function writeMuted() {
    try { if (storage) storage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch (e) { /* storage unavailable */ }
  }

  function applyMaster() {
    if (!master || !ctx) return;
    const t = ctx.currentTime;
    master.gain.cancelScheduledValues(t);
    master.gain.setTargetAtTime(muted ? 0 : 1, t, 0.05);
  }

  async function loadOne([name, url]) {
    try {
      const res = await fetchFn(url);
      if (!res || !res.ok) return;
      buffers[name] = await ctx.decodeAudioData(await res.arrayBuffer());
    } catch (e) { /* unsupported format or missing file: stay silent */ }
  }

  function startLoop(name) {
    if (!ctx || !buffers[name] || loops[name]) return;
    const src = ctx.createBufferSource();
    const gain = ctx.createGain();
    src.buffer = buffers[name];
    src.loop = true;
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(VOLUME[name] || 0.5, ctx.currentTime + FADE_S);
    src.connect(gain);
    gain.connect(master);
    src.start(0);
    loops[name] = { src, gain };
  }

  function stopLoop(name) {
    const l = loops[name];
    if (!l) return;
    delete loops[name];
    try {
      const t = ctx.currentTime;
      l.gain.gain.cancelScheduledValues(t);
      l.gain.gain.setValueAtTime(l.gain.gain.value, t);
      l.gain.gain.linearRampToValueAtTime(0, t + FADE_S);
      l.src.stop(t + FADE_S + 0.05);
    } catch (e) { /* already stopped */ }
  }

  function syncTravel() {
    if (wantTravel && !muted) startLoop('travel');
    else stopLoop('travel');
  }

  async function unlock() {
    if (unlocked) return;
    unlocked = true;
    try {
      const AC = win.AudioContext || win.webkitAudioContext;
      if (!AC || !fetchFn) return;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 1;
      master.connect(ctx.destination);
      if (ctx.state === 'suspended') await ctx.resume();
      await Promise.all(Object.entries(FILES).map(loadOne));
      startLoop('ambient');
      syncTravel();
    } catch (e) {
      console.error('audio unavailable', e);
    }
  }

  function play(name) {
    if (!ctx || muted || !buffers[name]) return false;
    try {
      const src = ctx.createBufferSource();
      const gain = ctx.createGain();
      src.buffer = buffers[name];
      gain.gain.value = VOLUME[name] || 0.6;
      src.connect(gain);
      gain.connect(master);
      src.start(0);
      return true;
    } catch (e) {
      return false;
    }
  }

  function setMuted(v) {
    muted = !!v;
    writeMuted();
    applyMaster();
    syncTravel();
  }

  function mount() {
    for (const ev of ['pointerdown', 'keydown']) doc.addEventListener(ev, unlock, { once: true, passive: true });
    // no sound (or battery use) while the tab is in the background
    doc.addEventListener('visibilitychange', () => {
      if (!ctx) return;
      if (doc.hidden) ctx.suspend(); else ctx.resume();
    });
  }

  return {
    mount, unlock, play, setMuted,
    isMuted: () => muted,
    setTraveling(on) { wantTravel = !!on; if (ctx) syncTravel(); },
    _state: () => ({ unlocked, loops: Object.keys(loops), buffers: Object.keys(buffers) }),
  };
}
