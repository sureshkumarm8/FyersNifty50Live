/**
 * Opening read features (services/openingRead.ts). Run: npx tsx ml/openingRead.test.ts
 */
import assert from 'node:assert';
import { openingFeatures, openingOutcome, rowFromSnapshot, type OpenRow } from '../services/openingRead';

const ok = (m: string) => console.log(`  ok  ${m}`);
const at = (h: number, m: number) => Date.UTC(2026, 11, 22, h - 5, m - 30); // IST h:m
const row = (h: number, m: number, price: number, q = 1, extra: Partial<OpenRow> = {}): OpenRow => ({
  t: at(h, m), price, adv: 20, dec: 28, stockSent: 0, callsBuy: 100 * q, callsSell: 100 * q, putsBuy: 100 * q, putsSell: 100 * q, callsOI: 1000, putsOI: 600, ...extra,
});

// pre-open 09:15 row has a ~100x smaller book: strength is measured from 09:16, not from it
const day = [row(9, 15, 25600, 0.01), row(9, 16, 25590), row(9, 18, 25550), row(9, 20, 25520), row(9, 22, 25500),
  row(9, 25, 25475, 1, { callsBuy: 130, putsSell: 190, adv: 10, dec: 38 })];
const r = openingFeatures(day, 25554);
assert.ok(r.ok);
if (r.ok) {
  assert.strictEqual(r.f.gap, 46);
  assert.strictEqual(r.f.ret10, -125);
  assert.strictEqual(r.f.range10, 125);
  assert.strictEqual(r.f.breadth25, -28);
  assert.strictEqual(r.f.callSent10, 30); // calls bid +30%, offers flat
  assert.strictEqual(r.f.putSent10, -90); // puts offered +90%
  assert.strictEqual(r.f.optSent10, 120);
}
ok('features run 09:15→09:25, quantities measured from 09:16');

assert.deepStrictEqual(openingFeatures([row(9, 29, 25600), row(9, 35, 25610)], null), { ok: false, reason: 'feed started 09:29' });
assert.strictEqual(openingFeatures([row(9, 15, 1), row(9, 16, 1), row(9, 17, 1), row(9, 18, 1), row(9, 19, 1), row(9, 20, 1)], null).ok, false);
ok('late feed or no row near 09:25 is refused, not guessed');

const big = row(9, 25, 25475, 1, { callsBuy: 100000 });
const capped = openingFeatures([...day.slice(0, 5), big], null);
assert.ok(capped.ok && capped.f.callSent10 === 100);
ok('one odd quantity is capped at ±100');

assert.strictEqual(openingOutcome([...day, row(14, 0, 25300)], 25475), null);
const o = openingOutcome([...day, row(11, 0, 25250), row(13, 0, 25500), row(15, 29, 25300)], 25475)!;
assert.deepStrictEqual([o.rest, o.up, o.restRange], [-175, false, 250]);
ok('outcome only after 15:15; rest and range measured from 09:25');

const snap = (chp: number[], buy: number) => ({ timestamp: at(9, 25), niftyLTP: 25475, stocks: chp.map(c => ({ chp: c, total_buy_qty: buy, total_sell_qty: 100 })), options: [{ symbol: 'NIFTY25500CE', total_buy_qty: 5, total_sell_qty: 6, oi: 10 }, { symbol: 'NIFTY25500PE', total_buy_qty: 7, total_sell_qty: 8, oi: 4 }] });
const live = rowFromSnapshot(snap([1, -2, -0.5, 0], 150), snap([0, 0, 0, 0], 100));
assert.deepStrictEqual([live.adv, live.dec, live.stockSent, live.callsBuy, live.putsSell, live.putsOI], [1, 2, 50, 5, 8, 4]);
ok('live snapshots: breadth from chp, stock strength vs the first snapshot');
