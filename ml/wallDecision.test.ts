/**
 * Per-side decision read for the Manual tab. Run: npx tsx ml/wallDecision.test.ts
 */
import assert from 'node:assert';
import { dayAlignment, sideDecision, triggerPrice } from '../services/wallDecision';
import { initialSetupState, stepWallSetup, type Bar, type SetupEvent } from '../services/wallSetup';

const ok = (m: string) => console.log(`  ok  ${m}`);
const T0 = Date.UTC(2026, 11, 8, 4, 0, 0); // 09:30 IST
const walls = { floor: 25600, floorOIChangePct: 6, ceiling: 25700, ceilingOIChangePct: 3 };
const ladder = '25600:112.0/20.0;25650:30.0/40.0;25700:25.0/97.0';
/** A day that is with the LONG: price above the open, breadth up, 5-min closes rising. */
const upDay = { open: 25580, adv: 32, dec: 16, fiveMinCloses: [25590, 25598, 25605] };

function drive(closes: [number, number, number][], w = walls, t0 = T0) {
  const state = initialSetupState();
  const events: SetupEvent[] = [];
  closes.forEach(([l, h, c], i) => {
    const bar: Bar = { t: t0 + i * 60_000, o: c, h, l, c, n: 6 };
    events.push(...stepWallSetup(state, bar, w));
  });
  return { state, events, end: t0 + closes.length * 60_000 };
}
const base = (d: ReturnType<typeof drive>, now = d.end, extra: any = {}) =>
  sideDecision({ side: 'LONG', now, spot: 25612, state: d.state, events: d.events, walls, ladderNow: ladder, context: null, day: upDay, ...extra });

// 1. trigger = through the break level AND 10 off the extreme
assert.strictEqual(triggerPrice('LONG', 25598, 25605), 25608);
assert.strictEqual(triggerPrice('LONG', 25598, 25612), 25612);
assert.strictEqual(triggerPrice('SHORT', 25702, 25690), 25690);
ok('trigger price for both sides');

// 2. at the wall -> WATCH; turning -> READY with a trigger and a plan
{
  const atWall = drive([[25601, 25612, 25606]]);
  const d1 = base(atWall);
  assert.strictEqual(d1.verdict, 'WATCH');
  assert.strictEqual(d1.wall, 25600);
  assert.strictEqual(d1.wallOILakh, 112);

  const turning = drive([[25601, 25612, 25606], [25598, 25604, 25600], [25599, 25603, 25601], [25602, 25606, 25605]]);
  const d2 = base(turning);
  assert.strictEqual(turning.state.long.stage, 'TURNING');
  assert.strictEqual(d2.verdict, 'READY');
  assert.strictEqual(d2.trigger, 25608);
  assert.ok(d2.plan && d2.plan.stop === 25595 && d2.plan.entry === 25608, 'plan from the trigger: stop = wall - 5');
  assert.match(d2.headline, /close above 25,608 confirms/);
  ok(`WATCH at the wall, READY when turning (${d2.headline})`);

  // 3. confirmed -> GO for 3 minutes, then it stops being fresh
  const conf = drive([[25601, 25612, 25606], [25598, 25604, 25600], [25599, 25603, 25601], [25602, 25606, 25605], [25606, 25616, 25614]]);
  assert.ok(conf.events.some(e => e.stage === 'CONFIRMED'));
  const d3 = base(conf);
  assert.strictEqual(d3.verdict, 'GO');
  assert.ok(d3.plan && d3.plan.target > d3.plan.entry);
  assert.strictEqual(d3.timeExitAt, d3.confirmedAt! + 60 * 60_000, 'time exit 60 min after the confirming bar');
  assert.notStrictEqual(base(conf, conf.end + 4 * 60_000).verdict, 'GO');
  ok('GO on a fresh confirmation, not 4 minutes later');

  // 4. blockers turn READY/GO into AVOID
  const pulling = { ...walls, floorOIChangePct: -4 };
  const d4 = sideDecision({ side: 'LONG', now: conf.end, spot: 25614, state: conf.state, events: conf.events, walls: pulling, ladderNow: ladder, context: null, day: upDay });
  assert.strictEqual(d4.verdict, 'AVOID');
  assert.ok(d4.blockers.includes('writers pulling out'));
  const tight = { ...walls, ceiling: 25630 };
  const d5 = sideDecision({ side: 'LONG', now: turning.end, spot: 25605, state: turning.state, events: turning.events, walls: tight, ladderNow: ladder, context: null, day: upDay });
  assert.strictEqual(d5.verdict, 'READY', 'room under 30 is a warning, not a blocker');
  assert.ok(!d5.blockers.some(b => b.startsWith('room')));
  assert.ok(d5.warnings.some(w => w.startsWith('room under 30')));
  const ctx = { checks: [], against: 3, forCount: 0, summary: '' };
  assert.strictEqual(base(turning, turning.end, { context: ctx }).verdict, 'AVOID');
  ok('writers pulling out or 3+ market checks against -> AVOID; room < 30 only warns');

  // 4b. day alignment: the same confirmation against the day is not confirmed
  const belowOpen = base(conf, conf.end, { day: { ...upDay, open: 25650 } });
  assert.strictEqual(belowOpen.verdict, 'AVOID');
  assert.ok(belowOpen.blockers.some(b => b.startsWith('not with the day (with the open')));
  const breadthDown = base(conf, conf.end, { day: { ...upDay, adv: 12, dec: 36 } });
  assert.strictEqual(breadthDown.verdict, 'AVOID');
  const trendDown = base(conf, conf.end, { day: { ...upDay, fiveMinCloses: [25640, 25630, 25620] } });
  assert.strictEqual(trendDown.verdict, 'AVOID');
  const t1135 = Date.UTC(2026, 11, 8, 6, 5, 0); // 11:35 IST
  assert.ok(base(conf, conf.end, { now: t1135 }).dayAligned, 'no 11:30 cutoff: rising 5-min closes still count after 11:30');
  const flatPm = base(conf, conf.end, { now: t1135, day: { ...upDay, fiveMinCloses: [25600, 25605, 25602] } });
  assert.ok(!flatPm.dayAligned, 'after 11:30 a flat 5-min trend is not enough');
  assert.ok(base(conf, conf.end, { day: { ...upDay, fiveMinCloses: [25600, 25605, 25602] } }).dayAligned, 'before 11:30 a flat trend is fine');
  assert.ok(!base(conf, conf.end, { now: t1135, day: { ...upDay, fiveMinCloses: [] } }).dayAligned, 'after 11:30 the trend must be known');
  const noDay = base(conf, conf.end, { day: null });
  assert.strictEqual(noDay.verdict, 'AVOID', 'without an open price nothing counts as confirmed');
  assert.strictEqual(base(conf).dayAligned, true);
  ok('against the open, breadth, 5-min trend (with you after 11:30), or no open -> not confirmed');
}

// 5. a failed floor blocks LONG for 15 minutes
{
  const failed = drive([[25601, 25612, 25606], [25585, 25600, 25588]]);
  assert.ok(failed.events.some(e => e.stage === 'FAILED'));
  const d = base(failed, failed.end, { spot: 25588 });
  assert.notStrictEqual(d.verdict, 'AVOID', 'a failed wall no longer blocks on its own');
  assert.match(d.headline, /Floor 25600 failed/);
  assert.ok(d.warnings.some(w => w.includes('failed at')));
  assert.ok(!base(failed, failed.end + 16 * 60_000, { spot: 25588 }).warnings.some(w => w.includes('failed at')));
  // fail, then a fresh confirmation off the same floor within 15 min -> still GO, with the warning
  const back = drive([[25601, 25612, 25606], [25585, 25600, 25588], [25596, 25604, 25601], [25598, 25603, 25600], [25599, 25604, 25602], [25601, 25606, 25605], [25606, 25616, 25614]]);
  const conf = back.events.filter(e => e.stage === 'CONFIRMED');
  if (conf.length) {
    const g = base(back, back.end, { spot: 25614 });
    assert.strictEqual(g.verdict, 'GO');
    assert.ok(g.warnings.some(w => w.includes('failed at')));
  }
  ok(`failed floor -> headline + warning for 15 min, does not block${conf.length ? ' (re-confirm stays GO)' : ''}`);
}

// 6. nothing nearby -> NONE with the distance
{
  const far = drive([[25660, 25670, 25665]]);
  const d = base(far, far.end, { spot: 25665 });
  assert.strictEqual(d.verdict, 'NONE');
  assert.strictEqual(d.distToWall, 65);
  ok('NONE shows the distance to the wall');
}
// 7. alignment for SHORT mirrors LONG; unknown breadth/trend do not block
{
  const t1030 = Date.UTC(2026, 11, 8, 5, 0, 0);
  const a = dayAlignment('SHORT', t1030, 25600, { open: 25650, adv: null, dec: null, fiveMinCloses: [] });
  assert.deepStrictEqual(a.map(c => c.ok), [true, null, null]);
  const b = dayAlignment('SHORT', t1030, 25600, { open: 25650, adv: 40, dec: 8, fiveMinCloses: [25590, 25595, 25600] });
  assert.deepStrictEqual(b.map(c => c.ok), [true, false, false]);
  const t1200 = Date.UTC(2026, 11, 8, 6, 30, 0);
  assert.deepStrictEqual(dayAlignment('SHORT', t1200, 25600, { open: 25650, adv: 8, dec: 40, fiveMinCloses: [25620, 25610, 25600] }).map(c => c.ok), [true, true, true]);
  assert.deepStrictEqual(dayAlignment('SHORT', t1200, 25600, { open: 25650, adv: 8, dec: 40, fiveMinCloses: [25600, 25610, 25600] }).map(c => c.ok), [true, true, false]);
  ok('SHORT alignment mirrors LONG; unknowns are not counted against');
}
// 8. tested window 09:20-14:45: a confirmation outside it is AVOID, inside it GO
{
  const seq: [number, number, number][] = [[25601, 25612, 25606], [25598, 25604, 25600], [25599, 25603, 25601], [25602, 25606, 25605], [25606, 25616, 25614]];
  const at = (h: number, m: number) => Date.UTC(2026, 11, 8, h - 5, m - 30, 0); // IST h:m
  const early = drive(seq, walls, at(9, 12)); // confirms on the 09:16 bar
  const de = base(early);
  assert.strictEqual(de.verdict, 'AVOID');
  assert.ok(de.blockers.some(b => b.startsWith('outside 09:20')));
  const edge = drive(seq, walls, at(9, 16)); // confirms on the 09:20 bar
  assert.strictEqual(base(edge).verdict, 'GO', '09:20 bar is inside');
  const late = drive(seq, walls, at(14, 42)); // confirms on the 14:46 bar
  assert.ok(base(late, late.end, { day: { ...upDay, fiveMinCloses: [25590, 25598, 25605] } }).blockers.some(b => b.startsWith('outside 09:20')));
  const lastIn = drive(seq, walls, at(14, 41)); // confirms on the 14:45 bar
  assert.ok(!base(lastIn).blockers.some(b => b.startsWith('outside')), '14:45 bar is inside');
  const turnEarly = drive(seq.slice(0, 4), walls, at(9, 12));
  assert.strictEqual(base(turnEarly).verdict, 'AVOID', 'turning before 09:20 is not READY');
  ok('confirmations outside 09:20-14:45 are blocked; the edges are inside');
}
console.log('wallDecision: all passed');
