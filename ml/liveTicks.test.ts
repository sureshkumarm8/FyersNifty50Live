/**
 * Live ticks for the Manual tab's wall machine. Run: npx tsx ml/liveTicks.test.ts
 */
import assert from 'node:assert';
import { mergeTicks, ticksForSetup, tickCadenceSec } from '../services/liveTicks';
import { toMinuteBars } from '../services/wallSetup';

const ok = (m: string) => console.log(`  ok  ${m}`);
const T0 = Date.UTC(2026, 11, 4, 3, 46, 0); // 09:16:00 IST

// 1. Every tick in a minute shapes the bar; one reading per minute cannot.
{
  const live = [
    { t: T0 + 5_000, spot: 25605, oiLadder: null },
    { t: T0 + 25_000, spot: 25589, oiLadder: null },   // dip through the 25600 wall
    { t: T0 + 45_000, spot: 25602, oiLadder: null }
  ];
  const history = [{ timestamp: T0 + 45_000, niftyLtp: 25602, oiLadder: 'L' }]; // the one row mergeSnapshots keeps
  const onlyHistory = toMinuteBars(ticksForSetup(history, []));
  const withLive = toMinuteBars(ticksForSetup(history, live));
  assert.strictEqual(onlyHistory[0].l, 25602);
  assert.strictEqual(withLive[0].l, 25589);
  assert.strictEqual(withLive[0].n, 3);
  ok('the dip to 25,589 inside the minute shows up only with live ticks');
}

// 2. Merge: dedupe by t, oldest first, preferred wins, a missing ladder never erases one.
{
  const a = [{ t: 2, spot: 2, oiLadder: null }, { t: 1, spot: 1.5, oiLadder: null }];
  const b = [{ t: 1, spot: 1, oiLadder: 'X' }, { t: 3, spot: 3, oiLadder: null }, { t: 0, spot: 0, oiLadder: null }];
  const m = mergeTicks(a, b);
  assert.deepStrictEqual(m.map(x => x.t), [1, 2, 3]);
  assert.strictEqual(m[0].spot, 1.5);
  assert.strictEqual(m[0].oiLadder, 'X');
  assert.strictEqual(mergeTicks([], Array.from({ length: 10 }, (_, i) => ({ t: i + 1, spot: 1, oiLadder: null })), 4).length, 4);
  ok('mergeTicks dedupes, sorts, keeps ladders, drops bad rows, caps length');
}

// 3. Filter and cadence.
{
  const ticks = [0, 10, 20, 31, 40].map(s => ({ t: T0 + s * 1000, spot: 25600, oiLadder: null }));
  assert.strictEqual(tickCadenceSec(ticks), 10);
  assert.strictEqual(ticksForSetup([], ticks, t => t >= T0 + 20_000).length, 3);
  ok('cadence is the median gap; keep() filters both sources');
}

console.log('liveTicks: all passed');
