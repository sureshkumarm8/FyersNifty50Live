/**
 * Trade guard on the trader's 2026-12-02 trades: the stop that was argued with,
 * and the recovery trade after the loss.
 */
import { dayLock, stopGuard } from '../services/tradeGuard';
import { deriveManualDecision } from '../services/manualDecision';

let failures = 0;
const check = (name: string, cond: boolean, detail = '') => {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? ` (${detail})` : ''}`);
  if (!cond) failures++;
};
const at = (hms: string) => Date.parse(`2026-12-02T${hms}+05:30`);
const trade1 = { side: 'LONG' as const, entry: 25661, stop: 25640, target: 25700, at: at('09:33:23') };

// --- stop guard --------------------------------------------------------------------
check('09:50: bar closed 25,655, above the stop = OK', stopGuard(trade1, { t: at('09:50:00'), c: 25655 }, 25655, at('09:47:00')).state === 'OK');
const hit = stopGuard(trade1, { t: at('09:55:00'), c: 25638 }, 25636, at('09:56:05'));
check('09:55: bar closed 25,638 through 25,640 = STOP HIT', hit.state === 'STOP_HIT' && /25640/.test(hit.message) && /does not move/.test(hit.message), hit.message);
check('a wick through the stop with the close above is not a hit', stopGuard(trade1, { t: at('09:51:00'), c: 25644 }, 25639, at('09:52:00')).state !== 'STOP_HIT');
check('SHORT stop is hit by a close above it', stopGuard({ side: 'SHORT', entry: 25772, stop: 25805, target: 25742, at: at('09:38:10') }, { t: at('09:44:00'), c: 25808 }, 25808, at('09:45:00')).state === 'STOP_HIT');
check('a bar from before the trade was logged does not trigger', stopGuard(trade1, { t: at('09:31:00'), c: 25630 }, 25661, at('09:33:30')).state === 'OK');
const tc = stopGuard(trade1, { t: at('09:48:00'), c: 25652 }, 25652, at('09:49:00'));
check('15 min in at −9 pts = time check', tc.state === 'TIME_CHECK' && /hope trade/.test(tc.message), tc.message);
check('15 min in at +20 pts = no time check', stopGuard(trade1, { t: at('09:48:00'), c: 25681 }, 25681, at('09:49:00')).state === 'OK');
check('nothing logged = nothing watched', stopGuard(null, { t: at('09:55:00'), c: 25638 }, 25636, at('09:56:00')).state === 'NONE');

// --- day lock ------------------------------------------------------------------------
const morning = [{ date: '2026-12-02', net: -2300.14, gross: null }];
const lock = dayLock('2026-12-02', morning, false);
check('after the 09:33 loss the day is closed', lock.locked && lock.tradesToday === 1 && /down ₹2,300/.test(lock.reason), lock.reason);
check('a stop hit alone closes the day', dayLock('2026-12-02', [], true).locked);
check('a winning day is not locked (the 1/day rule covers it)', !dayLock('2026-12-01', [{ date: '2026-12-01', net: 2933.61, gross: null }], false).locked);
check('yesterday\'s loss does not lock today', !dayLock('2026-12-03', morning, false).locked);

// --- decision line --------------------------------------------------------------------
const base = {
  phase: 'WINDOW' as const, spot: 25636, walls: { floor: 25600, floorOIChangePct: 1, ceiling: 25700, ceilingOIChangePct: 2 },
  long: { stage: 'IDLE' as const, last: null }, short: { stage: 'IDLE' as const, last: null },
  ageMs: { long: Infinity, short: Infinity }, tradesToday: 1, maxTrades: 1, nextOpenLabel: ''
};
check('in trade + stop hit = STOP HIT (rose)', deriveManualDecision({ ...base, watched: trade1, guard: hit }).word === 'STOP HIT');
const after = deriveManualDecision({ ...base, watched: null, lock });
check('12:46 with the morning loss saved = DAY CLOSED, not a new setup', after.word === 'DAY CLOSED' && after.tone === 'rose', after.line);

if (failures) { console.error(`\n${failures} check(s) failed`); process.exit(1); }
console.log('\nall trade guard checks passed');
