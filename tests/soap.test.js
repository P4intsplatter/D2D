// The purse at Soapy Smith's soap stand (src/soap.js): whole dollars leave and come back, and no money is made or lost.
import assert from "node:assert/strict";
import fs from "node:fs";
import * as soap from "../src/soap.js";

const fresh = () => ({ wagons: [{ uid: "a", cash: 100 }, { uid: "b", cash: 30 }] });
const cents = (s) => s.wagons.reduce((t, w) => t + w.cash * 100, 0) + soap.purseOf(s);

// A visit: a stake, some bars, and home again with the change kept.
{
  const s = fresh();
  assert.deepEqual(soap.take(s, "a", 10), { ok: true });
  assert.equal(s.wagons[0].cash, 90); assert.equal(soap.purseOf(s), 1000);
  assert.equal(soap.change(s, -25).ok, true); assert.equal(soap.change(s, 475).ok, true); assert.equal(soap.purseOf(s), 1450);
  assert.deepEqual(soap.home(s, "b"), { ok: true, back: 14, out: 10 });
  assert.deepEqual(s.wagons.map((w) => w.cash), [104, 30], "back to the wagon it came from, not the one asked about");
  assert.equal(soap.purseOf(s), 50, "change stays in the purse");
  assert.deepEqual(soap.home(s), { ok: true, back: 0, out: 0 }, "a second time does nothing");
  soap.take(s, "b", 10); assert.equal(soap.purseOf(s), 1050, "and is there on the next visit");
}
// What is refused changes nothing.
{
  const s = fresh(), before = JSON.stringify(s);
  assert.equal(soap.take(s, "b", 50).error, "INSUFFICIENT_CASH"); assert.equal(soap.take(s, "a", 20).error, "BAD_AMOUNT"); assert.equal(soap.take(s, "x", 10).error, "WAGON_NOT_FOUND");
  assert.equal(soap.change(s, 100).ok, false, "no prizes for someone who is not at the stand"); assert.equal(JSON.stringify(s), before);
  soap.take(s, "a", 10);
  for (const c of [-101, 1001, 0.5, NaN, "100", undefined]) assert.equal(soap.change(s, c).ok, false, String(c));
  s.soap.cents = 20; assert.equal(soap.change(s, -25).ok, false, "never below nothing"); assert.equal(soap.purseOf(s), 20);
}
// The purse never carries money between wagons, and a lost wagon's money is not lost with it.
{
  const s = fresh(); soap.take(s, "a", 50); soap.take(s, "b", 10);
  assert.deepEqual(s.wagons.map((w) => w.cash), [100, 20]); assert.equal(soap.purseOf(s), 1000);
  s.wagons.pop(); soap.home(s, null); assert.equal(s.wagons[0].cash, 110);
}
// Unpaid wages are settled first out of what comes back, as with any money.
{
  const s = fresh(); soap.take(s, "a", 10); s.wagons[0].owed = 4; soap.home(s);
  assert.equal(s.wagons[0].cash, 96); assert.equal(s.wagons[0].owed, undefined);
}
// Thousands of random visits: every cent accounted for.
{
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const s = fresh(); let total = cents(s);
  for (let i = 0; i < 20000; i++) {
    const k = rnd(), uid = rnd() < 0.5 ? "a" : "b";
    if (k < 0.1) soap.take(s, uid, rnd() < 0.5 ? 10 : 50); else if (k < 0.2) soap.home(s, uid);
    else { const c = rnd() < 0.8 ? -(rnd() < 0.5 ? 25 : 100) : 100 * Math.ceil(rnd() * 10) - 25; if (soap.change(s, c).ok) total += c; }
    assert.equal(cents(s), total); assert.ok(s.wagons.every((w) => Number.isInteger(w.cash) && w.cash >= 0) && soap.purseOf(s) >= 0);
  }
}
// In a save: kept while there is something in it, and nothing odd gets through.
assert.deepEqual(soap.sanitize(undefined), {}); assert.deepEqual(soap.sanitize({ cents: 0, out: 0 }), {}); assert.deepEqual(soap.sanitize({ cents: "x", out: -3 }), {});
assert.deepEqual(soap.sanitize({ cents: 75.9, out: 10, uid: "a", junk: 1 }), { soap: { cents: 75, out: 10, uid: "a" } });

// The page's tables and this module agree, and every picture is there and kept for offline play.
{
  const page = fs.readFileSync(new URL("../minigames/soap/index.html", import.meta.url), "utf8"), sw = fs.readFileSync(new URL("../sw.js", import.meta.url), "utf8");
  const stakes = [...page.matchAll(/stake: (\d+), price: (\d+)/g)];
  assert.deepEqual(stakes.map((m) => Number(m[1]) / 100), soap.STAKES); assert.ok(stakes.every((m) => Number(m[2]) <= 100));
  for (const [, list] of page.matchAll(/prizes: \[([\d, ]+)\]/g)) { const p = list.split(",").map(Number); assert.ok(p.length <= 12 && Math.max(...p) <= 1000, list); }
  for (const [, list, can] of page.matchAll(/prizes: \[([\d, ]+)\], canPay: (\d+)/g)) assert.ok(list.split(",").length < Number(can), "more bars that can pay than prizes");
  for (const c of ["ivory", "pink", "cornflower", "brown"]) for (const w of ["plain", "paper", "ribbon"]) for (const s of ["bar", "round"]) assert.ok(fs.existsSync(new URL(`../minigames/soap/art/${s}_${c}_${w}.webp`, import.meta.url)), `${s} ${c} ${w}`);
  assert.ok(sw.includes("minigames/soap/index.html") && sw.includes("minigames/soap/lines.txt") && sw.includes("minigames/soap/art/soapy.jpg") && sw.includes("minigames/soap/art/real_soapy.webp") && sw.includes('"src/soap.js"'));
}
// lines.txt, which the owner edits: every heading known and filled, enough calls to hide the signals among, and none too long for a bubble.
{
  const page = fs.readFileSync(new URL("../minigames/soap/index.html", import.meta.url), "utf8"), text = fs.readFileSync(new URL("../minigames/soap/lines.txt", import.meta.url), "utf8");
  const parse = new Function(page.slice(page.indexOf("/* lines:start"), page.indexOf("/* lines:end */")) + "return parseLines;")(), { say, wrong } = parse(text);
  if (text.includes("\uFFFD")) wrong.push("some letters were lost: save it as UTF-8");
  if (say.spiel.length < 6) wrong.push("fewer than 6 lines for [Soapy: calling to the crowd]");
  for (const [k, list] of Object.entries(say)) if (!/^(tip|fooled|ahead|behind)/.test(k)) for (const s of list) if (s.length > 110) wrong.push(`too long for a bubble (${s.length} letters, 110 at most): ${s}`);
  assert.deepEqual(wrong, [], "minigames/soap/lines.txt");
  assert.equal(parse("[Crowd: just soap]\n'Tis \"soap\"...\n").say[0][0], "’Tis “soap”…"); assert.ok(parse("[Crowd: nobody]\nHello").wrong[0].startsWith("line 1:"));
}
console.log("soap: ok");
