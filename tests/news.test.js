import assert from 'node:assert/strict';
import * as news from '../src/news.js';
import * as stateMod from '../src/state.js';
import fs from 'node:fs';

const s = { news: [] };
news.add(s, 5, 'arrival', 'Buckboard reached Denver.');
news.add(s, 9.7, 'trail', 'Rain.');
news.add(s, 1, 'x', ''); // empty text is ignored
assert.equal(s.news.length, 2);
assert.deepEqual(news.recent(s, 5).map((n) => n.t), ['Rain.', 'Buckboard reached Denver.'], 'newest first');
assert.equal(s.news[1].h, 9, 'hours are whole numbers');

for (let i = 0; i < 250; i++) news.add(s, i, 'note', `item ${i}`);
assert.equal(s.news.length, news.MAX, 'the log is capped');
assert.equal(news.recent(s, 1)[0].t, 'item 249');
assert.deepEqual(news.sanitize([{ h: 1, k: 'a', t: 'ok' }, { h: 'x', t: 'bad' }, null, { h: 2 }]), [{ h: 1, k: 'a', t: 'ok' }]);
assert.deepEqual(news.sanitize('nonsense'), []);
assert.equal(news.recent({}, 3).length, 0);

// the logbook is saved with the game
const data = {};
for (const n of ['towns', 'goods', 'economy', 'wagons', 'skills']) data[n] = JSON.parse(fs.readFileSync(new URL(`../data/${n}.json`, import.meta.url), 'utf8'));
stateMod.init(data);
const g = stateMod.newGame(1);
assert.deepEqual(g.news, []);
news.add(g, 30, 'world', 'Cheyenne has been founded.');
const back = stateMod.migrate(JSON.parse(JSON.stringify(g)));
assert.deepEqual(back.news, g.news);
console.log('news.test.js OK');
