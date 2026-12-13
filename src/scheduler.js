// scheduler.js: pure. A time-ordered queue of game events kept inside the saved state, so pending
// events survive saving and loading. advance() runs every event due up to the target hour, in order.
//   state.clock = {hour, speed}   state.queue = [{id, at, type, data}]   state.nextEventId
// Events at the same hour run in the order they were scheduled.

const handlers = new Map();

export function register(type, fn) {
  handlers.set(type, fn);
}

function ensure(state) {
  if (!state.clock) state.clock = { hour: 0, speed: 1 };
  if (!Array.isArray(state.queue)) state.queue = [];
  if (!Number.isFinite(state.nextEventId)) state.nextEventId = 1;
}

export const nowHour = (state) => (state && state.clock && Number(state.clock.hour)) || 0;

/** Add an event. `at` is a game hour (rounded up to a whole hour, never in the past). Returns its id. */
export function schedule(state, type, at, data = {}) {
  ensure(state);
  const when = Math.max(nowHour(state), Math.ceil(Number(at) || 0));
  const ev = { id: state.nextEventId++, at: when, type, data };
  let i = state.queue.length;
  while (i > 0 && state.queue[i - 1].at > when) i--;
  state.queue.splice(i, 0, ev);
  return ev.id;
}

/** Remove every queued event for which pred(event) is true. Returns how many were removed. */
export function cancel(state, pred) {
  ensure(state);
  const before = state.queue.length;
  state.queue = state.queue.filter((e) => !pred(e));
  return before - state.queue.length;
}

export const pending = (state, type) => (ensure(state), state.queue.filter((e) => !type || e.type === type));

/**
 * Move the clock to `target`, running due events in order. A handler may schedule more events (even for
 * the same hour) and may call ctx.stop() to halt the clock at that moment (a fight, say).
 * ctx: { rngFor(...keys), notices: [], stop() }. Returns {hour, stopped, notices}.
 */
export function advance(state, target, ctx = {}) {
  ensure(state);
  const out = ctx.notices || [];
  let stopped = false;
  const c = {
    ...ctx,
    notices: out,
    notice: (n) => out.push(n),
    stop: () => { stopped = true; },
  };
  const goal = Math.floor(Number(target) || 0);
  while (!stopped && state.queue.length && state.queue[0].at <= goal) {
    const ev = state.queue.shift();
    if (ev.at > state.clock.hour) state.clock.hour = ev.at;
    const fn = handlers.get(ev.type);
    if (fn) fn(state, ev, c);
  }
  if (!stopped && goal > state.clock.hour) state.clock.hour = goal;
  return { hour: state.clock.hour, stopped, notices: out };
}
