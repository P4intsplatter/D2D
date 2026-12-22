// Dev Tools: the CSS and the report they produce, and that players never get them.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cssText, withChange, report } from '../tools/devtools.js';

const buy = { sel: '#p-town > button.px[data-act="buy"]', label: 'Button "Buy 1"', where: 'town tab' };

{ // moving a slider many times keeps the first value as "from" and one entry per selector
  let c = withChange([], buy, 'font-size', '17px', '18px');
  c = withChange(c, buy, 'font-size', '18px', '24px');
  c = withChange(c, buy, 'color', '#e7ddc7', 'var(--gold)');
  assert.equal(c.length, 1);
  assert.deepEqual(c[0].props['font-size'], { from: '17px', to: '24px' });
  assert.equal(cssText(c), '#p-town > button.px[data-act="buy"]{font-size:24px!important;color:var(--gold)!important}');
  assert.equal(withChange(c, { ...buy, sel: ':root' }, '--paper', '#E7DDC7', '#ffffff').length, 2);
}

{ // the report carries what is needed to find and make each change
  const changes = withChange([], buy, 'font-size', '17px', '24px');
  const notes = [{ sel: '', label: 'Map: Denver', where: 'map tab', tag: 'Bug', text: 'Name overlaps', screen: '390 x 844', date: 'January 1, 1860' }];
  const md = report({ changes, notes }, { version: 'x', screen: '390 x 844' });
  for (const s of ['font-size: 17px -> 24px', buy.sel, '**Bug.** Name overlaps', 'Map: Denver', '390 x 844', 'January 1, 1860']) assert.ok(md.includes(s), s);
  assert.ok(report({ changes: [], notes: [] }, { version: 'x', screen: '' }).includes('Nothing noted yet'));
}

{ // not part of the game: loaded only behind ?dev, and never put in players' offline cache
  const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  const lines = read('src/main.js').split('\n').filter((l) => l.includes('tools/devtools.js'));
  assert.equal(lines.length, 1);
  assert.match(lines[0], /has\('dev'\)\) import\(/);
  assert.ok(!read('sw.js').includes('devtools'));
}
console.log('devtools.test.js OK');
