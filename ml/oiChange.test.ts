import assert from 'node:assert/strict';
import { oiChange } from '../services/oiChange';

// 2026-12-17 09:15 IST = 03:45 UTC
const T0 = Date.UTC(2026, 11, 17, 3, 45);
const m = (n: number) => T0 + n * 60_000;
const ticks = [
  { t: m(-10), oiLadder: '25600:10.0/10.0' },          // pre-open, ignored for "day"
  { t: m(0), oiLadder: '25600:20.0/30.0' },
  { t: m(1), oiLadder: '25600:25.0/28.0' },
  { t: m(2), oiLadder: null },
  { t: m(5), oiLadder: '25600:40.0/20.0;25650:5.0/5.0' }
];

// 1 min: newest ladder at least a minute older than the current (m5) -> m1
let c = oiChange(ticks, '1m', m(5));
assert.equal(c.nowT, m(5)); assert.equal(c.thenT, m(1));
assert.deepEqual(c.rows[0], { strike: 25600, putOI: 40e5, callOI: 20e5, putThen: 25e5, callThen: 28e5 });
assert.equal(c.rows[1].putThen, null, 'new strike has no base');

// 5 min -> m0; day -> first ladder from 09:15 (m0), not the pre-open one
assert.equal(oiChange(ticks, '5m', m(5)).thenT, m(0));
assert.equal(oiChange(ticks, 'day', m(5)).thenT, m(0));

// nothing old enough -> no base, rows still drawn
c = oiChange(ticks, '30m', m(5));
assert.equal(c.thenT, null); assert.equal(c.rows[0].putThen, null);

// looking back in time uses only ladders up to then
assert.equal(oiChange(ticks, '1m', m(1)).thenT, m(0));
// day at the first ladder: base equals current -> none
assert.equal(oiChange(ticks, 'day', m(0)).thenT, null);
assert.deepEqual(oiChange([], '5m', m(5)).rows, []);
console.log('oiChange: all tests passed');
