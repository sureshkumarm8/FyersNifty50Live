/**
 * Wall history rows for the Manual tab chart. Run: npx tsx ml/wallHistory.test.ts
 */
import assert from 'node:assert';
import { historyRow, shownStage, windowRows, yDomain } from '../services/wallHistory';
import { initialSetupState, stepWallSetup, type Bar, type SetupEvent } from '../services/wallSetup';

const ok = (m: string) => console.log(`  ok  ${m}`);
const T0 = Date.UTC(2026, 11, 4, 3, 45, 0);
const ev = (side: 'LONG' | 'SHORT', stage: any): SetupEvent => ({ t: T0, side, stage, spot: 25600, wall: 25600, note: '' });

// 1. A bar that confirmed/failed shows that, even though the machine resets to IDLE.
assert.strictEqual(shownStage('IDLE', [ev('LONG', 'CONFIRMED')], 'LONG'), 'CONFIRMED');
assert.strictEqual(shownStage('IDLE', [ev('LONG', 'FAILED')], 'LONG'), 'FAILED');
assert.strictEqual(shownStage('TURNING', [ev('SHORT', 'FAILED')], 'LONG'), 'TURNING');
ok('terminal events win over the reset IDLE, per side');

// 2. Rows from the real machine: one per bar, walls and stages carried.
{
  const walls = { floor: 25600, floorOIChangePct: 5, ceiling: 25700, ceilingOIChangePct: 2 };
  const st = initialSetupState();
  const spots = [25640, 25620, 25604, 25602, 25603, 25615, 25630, 25645];
  const rows = spots.map((c, i) => {
    const bar: Bar = { t: T0 + i * 60_000, o: c + 2, h: c + 4, l: c - 3, c, n: 6 };
    return historyRow(bar, walls, st, stepWallSetup(st, bar, walls));
  });
  assert.strictEqual(rows.length, 8);
  assert.ok(rows.every(r => r.floor === 25600 && r.ceiling === 25700 && r.n === 6));
  assert.ok(rows.some(r => r.long !== 'IDLE'), 'price sat on the floor, LONG side should have moved off IDLE');
  ok(`rows carry walls and stages (long path: ${[...new Set(rows.map(r => r.long))].join(' → ')})`);

  // 3. Window and y-range.
  assert.strictEqual(windowRows(rows, 3).length, 3);
  assert.strictEqual(windowRows(rows, null).length, 8);
  const [lo, hi] = yDomain(rows)!;
  assert.ok(lo <= 25600 - 6 + 0.001, 'floor within reach is included');
  assert.ok(hi >= 25700, 'ceiling 51 pts above the highest high is within the 60-pt reach');
  const [, hiNear] = yDomain(rows, 20)!;
  assert.ok(hiNear < 25700, 'a wall beyond the reach does not stretch the chart');
  ok('window keeps the last N minutes; y-range includes walls only when near');
}
assert.strictEqual(yDomain([]), null);
console.log('wallHistory: all passed');
