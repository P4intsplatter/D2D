import assert from 'node:assert/strict';
import * as sched from '../src/scheduler.js';

const log = [];
sched.register('t', (state, ev, ctx) => { log.push([ev.at, ev.data.n, state.clock.hour]); });
sched.register('chain', (state, ev, ctx) => { log.push(['chain', ev.at]); if (ev.data.left > 0) sched.schedule(state, 'chain', ev.at, { left: ev.data.left - 1 }); });
sched.register('halt', (state, ev, ctx) => { log.push(['halt', ev.at]); ctx.stop(); });
const mk = () => ({ clock: { hour: 0, speed: 1 }, queue: [], nextEventId: 1 });

// events run in time order, ties in the order they were scheduled, and the clock reads the event's own hour
{
  const s = mk();
  sched.schedule(s, 't', 10, { n: 'b' });
  sched.schedule(s, 't', 5, { n: 'a' });
  sched.schedule(s, 't', 10, { n: 'c' });
  sched.schedule(s, 't', 30, { n: 'late' });
  const r = sched.advance(s, 20);
  assert.deepEqual(log.splice(0), [[5, 'a', 5], [10, 'b', 10], [10, 'c', 10]]);
  assert.equal(s.clock.hour, 20);
  assert.equal(r.stopped, false);
  assert.equal(s.queue.length, 1, 'the hour-30 event is still waiting');
  sched.advance(s, 30);
  assert.deepEqual(log.splice(0), [[30, 'late', 30]]);
}

// advancing by zero or backwards changes nothing (this is what "paused" means to the engine)
{
  const s = mk();
  sched.schedule(s, 't', 3, { n: 'x' });
  sched.advance(s, 2);
  const before = JSON.stringify(s);
  sched.advance(s, 2); sched.advance(s, 1);
  assert.equal(JSON.stringify(s), before);
}

// a handler can schedule more events for the same hour and they still run in this call
{
  const s = mk();
  sched.schedule(s, 'chain', 4, { left: 3 });
  sched.advance(s, 4);
  assert.equal(log.splice(0).length, 4);
}

// a handler can stop the clock: time halts at that event and later events wait
{
  const s = mk();
  sched.schedule(s, 'halt', 6);
  sched.schedule(s, 't', 8, { n: 'after' });
  const r = sched.advance(s, 50);
  assert.equal(r.stopped, true);
  assert.equal(s.clock.hour, 6);
  assert.equal(s.queue.length, 1);
  const r2 = sched.advance(s, 50);
  assert.equal(r2.stopped, false);
  assert.equal(s.clock.hour, 50);
  assert.equal(log.splice(0).length, 2);
}

// events cannot be scheduled in the past, and cancel removes them
{
  const s = mk(); s.clock.hour = 100;
  sched.schedule(s, 't', 5, { n: 'now' });
  assert.equal(s.queue[0].at, 100);
  assert.equal(sched.cancel(s, (e) => e.type === 't'), 1);
  assert.equal(s.queue.length, 0);
}
console.log('scheduler ok');
