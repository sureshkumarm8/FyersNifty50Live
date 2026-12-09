/**
 * Entry context ("is the market with you?") on the trader's real 2026-12-02 entry:
 * LONG off 25650 at 09:33:23, a valid trigger that lost (4 of 5 against).
 */
import { entryContext, ContextInput } from '../services/entryContext';

let failures = 0;
const check = (name: string, cond: boolean, detail = '') => {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? ` (${detail})` : ''}`);
  if (!cond) failures++;
};
const at = (hms: string) => Date.parse(`2026-12-02T${hms}+05:30`);
const bar = (hms: string, c: number) => ({ t: at(hms), o: c, h: c, l: c, c });

// ladders recorded 09:28:22 and 09:33:21 (lakh, puts/calls)
const ladder0928 = '25550:20.6/1.8;25600:39.2/11.7;25650:24.7/9.0;25700:62.0/48.5;25750:15.1/23.2';
const ladder0933 = '25550:20.0/2.5;25600:41.2/16.4;25650:29.8/16.6;25700:62.5/64.0;25750:14.2/27.4';
const base: ContextInput = {
  side: 'LONG', now: at('09:33:23'), spot: 25660.95, dayOpen: 25800.7,
  fiveMinBars: [bar('09:15:00', 25697.8), bar('09:20:00', 25686.2), bar('09:25:00', 25661.0)],
  ladderTicks: [{ t: at('09:28:22'), oiLadder: ladder0928 }, { t: at('09:33:21'), oiLadder: ladder0933 }],
  supportWall: 25650,
  events: [
    { t: at('09:16:07'), side: 'LONG', stage: 'FAILED', wall: 25800 },
    { t: at('09:21:11'), side: 'LONG', stage: 'FAILED', wall: 25700 },
    { t: at('09:33:21'), side: 'LONG', stage: 'CONFIRMED', wall: 25650 }
  ],
  adv: 23, dec: 25
};

const r = entryContext(base);
const lean = (id: string) => r.checks.find(c => c.id === id)!.lean;
check('12-02: falling 5-min closes, 140 below the open = against', lean('trend') === 'AGAINST');
check('12-02: call writing above beat put writing below = against', lean('flow') === 'AGAINST', r.checks.find(c => c.id === 'flow')!.detail);
check('12-02: 25650 (29.8 L) weaker than 25600 (41.2 L) = against', lean('wall') === 'AGAINST', r.checks.find(c => c.id === 'wall')!.detail);
check('12-02: two floors failed in 30 min = against', lean('fresh') === 'AGAINST');
check('12-02: breadth 23/25 = neutral', lean('breadth') === 'NEUTRAL');
check('12-02: 4 of 5 against, summary says wait or skip', r.against === 4 && /second test/.test(r.summary), r.summary);

const short = entryContext({ ...base, side: 'SHORT', supportWall: 25700 });
check('the same moment read as a SHORT: trend and fresh side are with you', short.checks.find(c => c.id === 'trend')!.lean === 'FOR' && short.checks.find(c => c.id === 'fresh')!.lean === 'FOR');

const early = entryContext({ ...base, fiveMinBars: [], spot: 25780 });
check('before 09:30 the trend falls back to price vs the open', early.checks.find(c => c.id === 'trend')!.lean === 'NEUTRAL' && /Early/.test(early.checks.find(c => c.id === 'trend')!.detail));
const none = entryContext({ ...base, ladderTicks: [], adv: null, dec: null });
check('no ladder / no breadth = no data, never a guess', ['flow', 'wall', 'breadth'].every(id => none.checks.find(c => c.id === id)!.lean === 'UNKNOWN'));

if (failures) { console.error(`\n${failures} check(s) failed`); process.exit(1); }
console.log('\nall entry context checks passed');
