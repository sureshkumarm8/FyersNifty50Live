/**
 * Today's Decision (services/dayDecision.ts): every state the banner and the phone can show.
 *   npx tsx ml/dayDecision.test.ts
 */
import { decide, goBlockers, makeFirstGo, CHASE_PTS, GO_VALID_MS } from '../services/dayDecision.ts';

let failures = 0;
const check = (name: string, cond: boolean, detail = '') => {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? ` (${detail})` : ''}`);
  if (!cond) failures++;
};
const at = (hms: string) => Date.parse(`2026-12-24T${hms}+05:30`);
const base = { tradingDay: true, ticket: null, firstGo: null } as const;
const live = (now: number, spot = 25400) => ({ ...base, now, lastTickAt: now - 5_000, spot });

// GO: SHORT off 25400, bar 09:56 (signal from 09:57:00, valid to 09:60:00 = 10:00:00)
const go = makeFirstGo({ side: 'SHORT', wall: 25400, entry: 25380, stop: 25405, target: 25350 }, at('09:56:00'));
check('GO valid 3 min after the bar closes', go.confirmedAt === at('09:57:00') && go.validUntil === at('09:57:00') + GO_VALID_MS);
check('SHORT chase limit = entry - CHASE_PTS', go.chaseLimit === 25380 - CHASE_PTS, String(go.chaseLimit));

check('holiday -> CLOSED', decide({ ...live(at('10:00:00')), tradingDay: false }).state === 'CLOSED');
check('08:40 -> PRE', decide(live(at('08:40:00'))).state === 'PRE');
check('09:30 no data -> NO_DATA', decide({ ...base, now: at('09:30:00'), lastTickAt: null, spot: null }).state === 'NO_DATA');
check('09:30 data 2 min old -> NO_DATA', decide({ ...base, now: at('09:30:00'), lastTickAt: at('09:28:00'), spot: 25400 }).state === 'NO_DATA');
check('09:17 live -> WAITING (window opens 09:20)', /09:20/.test(decide(live(at('09:17:00'))).title));
check('11:00 live, no GO -> WAITING', decide(live(at('11:00:00'))).state === 'WAITING');
check('14:55 no GO -> NO_TRADE', decide(live(at('14:55:00'))).state === 'NO_TRADE');

const d1 = decide({ ...live(at('09:58:00'), 25385), firstGo: go });
check('inside window, price near entry -> GO', d1.state === 'GO' && d1.msLeft === at('10:00:00') - at('09:58:00'), `${d1.state} ${d1.msLeft}`);
check('GO lines carry levels and the deadline', /entry 25,380/.test(d1.lines[0]) && /10:00:00/.test(d1.lines[1]), d1.lines.join(' | '));
check('GO with stale data warns to check Paytm', /check the price on Paytm/.test(decide({ ...base, now: at('09:58:00'), lastTickAt: at('09:56:00'), spot: 25380, firstGo: go }).lines[0]));
check('price ran past the chase limit -> MISSED (void)', decide({ ...live(at('09:58:00'), 25355), firstGo: go }).state === 'MISSED');
check('price through the stop -> MISSED (void)', decide({ ...live(at('09:58:00'), 25406), firstGo: go }).state === 'MISSED');
check('after the window -> MISSED', decide({ ...live(at('10:00:01'), 25380), firstGo: go }).state === 'MISSED');
check('MISSED stays the answer all day (no second GO)', decide({ ...live(at('13:00:00'), 25380), firstGo: go }).state === 'MISSED');
const withOutcome = { ...go, outcome: { result: 'TARGET' as const, points: 30, at: at('10:20:00') } };
check('MISSED shows the system result for the record', /TARGET \+30/.test(decide({ ...live(at('11:00:00')), firstGo: withOutcome }).lines.join(' ')));

const onTicket = { loggedAt: at('09:58:30'), side: 'SHORT', entry: 25382, stop: 25405, target: 25350, closed: false };
const t1 = decide({ ...live(at('10:10:00')), firstGo: go, ticket: onTicket });
check('ticket inside the window -> IN_TRADE, on plan', t1.state === 'IN_TRADE' && t1.onPlan === true, `${t1.state} ${t1.onPlan}`);
check('IN_TRADE time exit = GO + 60 min', /10:57/.test(t1.lines[1]), t1.lines[1]);
check('after the time exit -> warn to exit now', /exit now/.test(decide({ ...live(at('11:00:00')), firstGo: go, ticket: onTicket }).lines[1]));
check('closed ticket -> DONE', decide({ ...live(at('10:30:00')), firstGo: go, ticket: { ...onTicket, closed: true } }).state === 'DONE');
const off = decide({ ...live(at('09:40:00')), ticket: { ...onTicket, loggedAt: at('09:40:00') } });
check('ticket with no GO -> IN_TRADE, off plan', off.state === 'IN_TRADE' && off.onPlan === false && /no GO/.test(off.lines.join(' ')));
check('ticket on the wrong side of the GO -> off plan', decide({ ...live(at('09:59:00')), firstGo: go, ticket: { ...onTicket, side: 'LONG' } }).onPlan === false);

// day rule
const rule = { side: 'SHORT' as const, barAt: at('09:56:00'), close: 25380, open: 25490, adv: 12, dec: 36, fiveMinCloses: [25420, 25400, 25390], defendedPct: 3 };
check('day rule: with the day -> no blockers', goBlockers(rule).length === 0, goBlockers(rule).join());
check('day rule: against the open', goBlockers({ ...rule, open: 25300 }).includes('against the open'));
check('day rule: breadth against by more than 5', goBlockers({ ...rule, adv: 30, dec: 18 }).includes('breadth against'));
check('day rule: 5-min trend against', goBlockers({ ...rule, fiveMinCloses: [25370, 25380, 25390] }).includes('5-min trend not with it'));
check('day rule: after 11:30 a flat trend blocks', goBlockers({ ...rule, barAt: at('11:40:00'), fiveMinCloses: [25390, 25380, 25385] }).includes('5-min trend not with it'));
check('day rule: writers pulling out', goBlockers({ ...rule, defendedPct: -2 }).includes('writers pulling out'));
check('day rule: 09:17 is outside the window', goBlockers({ ...rule, barAt: at('09:17:00') }).includes('outside 09:20–14:45'));
check('day rule: unknown breadth and defence do not block', goBlockers({ ...rule, adv: null, dec: null, defendedPct: null }).length === 0);

if (failures) { console.log(`\n${failures} check(s) failed`); process.exit(1); }
console.log('\nall day-decision checks passed');
