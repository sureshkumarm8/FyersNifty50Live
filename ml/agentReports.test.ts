/**
 * v1.2 agent reports (ops/agentReports.mjs) and the co-pilot that posts them (ops/copilot.mjs).
 * Fixture day: the real 2026-11-27 open (ml/fixtures/ticks-2026-11-27-open.jsonl), whose first GO is
 * 09:21 LONG off 25850 (stopped -30). The replay check uses ~/TradingJournal when present.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  numbersIn, numbersAllowed, wordOrFallback, buildBrief, briefLines, briefFacts, buildGo, classifyYou, scorePlan,
  paperOfDay, buildPaper, buildReview, missingDays, feedGaps, ladderAnomalies, buildHealth, lastTradingDayOfWeek
} from '../ops/agentReports.mjs';
import { createCopilot, loadReplayForHealth } from '../ops/copilot.mjs';
import { isTradingDay } from '../ops/time.mjs';

let failures = 0;
const check = (name: string, cond: boolean, detail = '') => {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? ` (${detail})` : ''}`);
  if (!cond) failures++;
};
const at = (day: string, hms: string) => Date.parse(`${day}T${hms}+05:30`);

// ---- number guard -------------------------------------------------------------------------------
check('numbersIn reads 25,400 / -30 / −12.5 and leaves times/dates out', JSON.stringify(numbersIn('25,400 then -30 and −12.5 at 09:29 on 2026-12-24')) === JSON.stringify([25400, -30, -12.5]));
check('numbersAllowed: a time must be a fact time', numbersAllowed('GO at 09:56', { bar: '09:56' }) && numbersAllowed('window to 10:00', { validUntil: '10:00:00' }) && !numbersAllowed('GO at 09:58', { bar: '09:56' }));
check('numbersAllowed: "45" is not allowed because 14:45 is a fact time', !numbersAllowed('made 45 pts', { until: '14:45' }));
check('numbersAllowed: facts-only text passes', numbersAllowed('SHORT off 25,400, stop 25,430 at 09:56', { wall: 25400, stop: 25430, bar: '09:56' }));
check('numbersAllowed: "4" is not allowed because 25400 is a fact', !numbersAllowed('4 reasons to enter at 25400', { wall: 25400 }));
check('numbersAllowed: an invented price fails', !numbersAllowed('target 25480', { target: 25460 }));
check('numbersAllowed: a loss may be written without its sign', numbersAllowed('the twin lost 30 pts', { pts: -30 }));
check('numbersAllowed: text with no numbers passes', numbersAllowed('Skipped. Discipline kept.', { pts: 12 }));

// ---- wording ------------------------------------------------------------------------------------
const facts = { entry: 25390.6, stop: 25420 };
check('word: no model → fallback', (await wordOrFallback(null, 'x', facts, 'fb')).worded === 'fallback');
check('word: model text with only fact numbers → model', (await wordOrFallback(async () => 'Enter near 25390.6, stop 25420.', 'x', facts, 'fb')).worded === 'model');
const invented = await wordOrFallback(async () => 'Enter near 25390.6, stop 25450.', 'x', facts, 'fb');
check('word: an invented number → fallback text', invented.worded === 'fallback' && invented.text === 'fb');
check('word: a model error → fallback', (await wordOrFallback(async () => { throw new Error('quota'); }, 'x', facts, 'fb')).worded === 'fallback');
check('word: the model echoing the fallback counts as fallback', (await wordOrFallback(async (_i: string, _f: any, fb: string) => fb, 'x', facts, 'fb')).worded === 'fallback');

// ---- brief --------------------------------------------------------------------------------------
const plan = { expectedSupport: 25300, expectedResistance: 25500, headline: 'GO — setup is clean', primaryBias: 'NEUTRAL', spot: 25490.45 };
const b = await buildBrief({ day: '2026-12-24', at: 1, plan, prevClose: 25459.6 });
check('brief: 3 lines, fallback, v1.2 shape', b.lines.length === 3 && b.worded === 'fallback' && b.day === '2026-12-24' && typeof b.facts === 'object', JSON.stringify(b.lines));
check('brief: zone, gap vs yesterday\'s close', b.lines[1] === "Zone 25300–25500 (200 pts); spot 25490.45 vs yesterday's close 25459.6 (+30.9).", b.lines[1]);
check('brief: every number in the lines is a fact', b.lines.every((l: string) => numbersAllowed(l, b.facts)));
const b2 = await buildBrief({ day: '2026-12-24', at: 1, plan, prevClose: 25459.6, word: async () => 'one line only with 25300' });
check('brief: a model reply that is not 3 lines → fallback', b2.worded === 'fallback');
check('brief: no plan yet still briefs', briefLines(briefFacts({ day: 'd', plan: null, prevClose: null }))[0].startsWith('No pre-market plan'));

// ---- go -----------------------------------------------------------------------------------------
const go = { side: 'SHORT', wall: 25400, entry: 25390.6, stop: 25420, target: 25360.6, barAt: at('2026-12-24', '09:56:00'), confirmedAt: at('2026-12-24', '09:57:00'), validUntil: at('2026-12-24', '10:00:00'), chaseLimit: 25370.6, timeExitAt: at('2026-12-24', '10:57:00') };
const g = buildGo({ day: '2026-12-24', at: 2, go, plan: { room: 90, roomOk: true, wallDefended: true, targetCapped: false } });
check('go: v1.2 shape', g.barAt === go.barAt && g.side === 'SHORT' && g.killers.length === 4 && g.worded === 'fallback');
check('go: why names the wall, bar, levels and room', /25400 ceiling: the 09:56 bar/.test(g.why) && /stop 25420 \(29\.4 pts\)/.test(g.why) && /90 pts of room/.test(g.why), g.why);
check('go: killers = stop, chase limit, window end, time exit', /25420/.test(g.killers[0]) && /≥ 25370\.6/.test(g.killers[1]) && /10:00:00/.test(g.killers[2]) && /10:57/.test(g.killers[3]), JSON.stringify(g.killers));
check('go: every number in why/killers is a fact', numbersAllowed(g.why + ' ' + g.killers.join(' '), g.facts));

// ---- you / review / paper ------------------------------------------------------------------------
const ticket = (hms: string, side = 'SHORT') => ({ event: 'TICKET', side, entry: 25390, stop: 25420, target: 25360, loggedAt: at('2026-12-24', hms), timestamp: at('2026-12-24', hms) });
const skip = (hms: string) => ({ event: 'SKIP', side: 'SHORT', barAt: go.barAt, reason: null, timestamp: at('2026-12-24', hms) });
check('you: ENTERED by a ticket after the bar', classifyYou(go, [ticket('09:58:10')]).choice === 'ENTERED');
check('you: SKIPPED by a SKIP row for the bar', classifyYou(go, [skip('09:58:00')]).choice === 'SKIPPED');
check('you: a ticket before the GO is not the GO', classifyYou(go, [ticket('09:40:00')]).choice === 'NONE');
check('you: skip first, then a ticket → SKIPPED (one choice per GO)', classifyYou(go, [skip('09:58:00'), ticket('09:59:00')]).choice === 'SKIPPED');
check('you: no GO → NONE', classifyYou(null, [ticket('09:58:00')]).choice === 'NONE');
const late = scorePlan(go, [ticket('10:04:00')]);
check('rules: entering after the window breaks "act within 3 min"', late.rules.find((r: any) => r.rule === 'Act within 3 min or skip')?.ok === false);
const two = scorePlan(go, [ticket('09:58:00'), ticket('11:10:00', 'LONG')]);
check('rules: a second ticket breaks "one trade" and "first GO only"', two.rules.find((r: any) => r.rule === 'One trade a day')?.ok === false && two.rules.find((r: any) => r.rule === 'First GO only')?.ok === false);
const stopRun = scorePlan(go, [ticket('09:58:00'), { event: 'TRADE', view: 'SHORT', stop: 25420, excursion: { spotOut: 25441 } }]);
check('rules: an exit 21 pts beyond the stop breaks "stop kept"', stopRun.rules.find((r: any) => r.rule === 'Stop kept')?.ok === false);
const skipRules = scorePlan(go, [skip('09:58:00')]);
check('rules: a skip keeps "act within 3 min or skip"', skipRules.rules.find((r: any) => r.rule === 'Act within 3 min or skip')?.ok === true);
const copilotRows = [
  { event: 'SHADOW_ENTRY', shadow: { side: 'SHORT', entry: 25390.6, stop: 25420, target: 25360.6, entryT: go.barAt } },
  { event: 'SHADOW_EXIT', shadow: { side: 'SHORT', entryT: go.barAt, result: 'TARGET', points: 30 } }
];
check('paper of a day: GO from SHADOW_ENTRY, result from SHADOW_EXIT', JSON.stringify(paperOfDay(copilotRows)) === JSON.stringify({ go: { side: 'SHORT', barAt: go.barAt, entry: 25390.6, stop: 25420, target: 25360.6 }, result: 'TARGET', pts: 30 }));
const paper = buildPaper({ day: '2026-12-24', at: 3, sessions: [
  { day: '2026-12-23', copilotRows: [], manualRows: [] },
  { day: '2026-12-24', copilotRows, manualRows: [skip('09:58:00')] }
] });
check('paper: newest first, v1.2 rows', paper.sessions[0].day === '2026-12-24' && paper.sessions[0].you === 'SKIPPED' && paper.sessions[0].pts === 30 && paper.sessions[1].go === null && paper.sessions[1].result === null);
const rv = await buildReview({ day: '2026-12-24', at: 4, go, manualRows: [skip('09:58:00')], copilotRows });
check('review: skip kept, twin +30, shape', rv.rulesKept.includes('Act within 3 min or skip') && rv.paper?.pts === 30 && rv.you.choice === 'SKIPPED' && /You skipped it\./.test(rv.text), rv.text);
check('review: every number in the text is a fact', numbersAllowed(rv.text, rv.facts));
const rvModel = await buildReview({ day: '2026-12-24', at: 4, go, manualRows: [skip('09:58:00')], copilotRows, word: async () => 'You skipped; the twin made 45 pts.' });
check('review: a model text with an invented 45 → fallback', rvModel.worded === 'fallback');

// ---- health -------------------------------------------------------------------------------------
const hol = new Set(['2026-12-25']);
const md = missingDays(['2026-12-21', '2026-12-24', '2026-12-28'], hol);
check('health: missing weekdays found, holiday and weekend skipped', JSON.stringify(md.map((x: any) => x.day)) === JSON.stringify(['2026-12-22', '2026-12-23']), JSON.stringify(md));
const ladder = (lo: number, hi: number) => Array.from({ length: (hi - lo) / 50 + 1 }, (_, i) => `${lo + i * 50}:10.0/12.0`).join(';');
const dayT = (hms: string, spot: number, l: string | null) => ({ t: at('2026-12-21', hms), spot, oiLadder: l });
const gapTicks = [dayT('09:15:30', 25600, ladder(25300, 25900)), dayT('09:21:00', 25590, ladder(25300, 25900)), dayT('09:38:00', 25580, ladder(25300, 25900)), dayT('15:29:40', 25555, ladder(25300, 25900))];
const gaps = feedGaps('2026-12-21', gapTicks);
check('health: feed gap 09:21–09:38 found', gaps.some((x: any) => /09:21–09:38/.test(x.issue)), JSON.stringify(gaps));
const capped = [dayT('09:30:00', 25900, ladder(24500, 25000)), dayT('09:30:30', 25900, ladder(24500, 25000))];
check('health: a ladder capped at 25000 with spot 25900 is flagged', ladderAnomalies('2026-12-21', capped).some((x: any) => /does not cover spot 25900/.test(x.issue)));
const frozenL = ladder(25300, 25900);
const frozen = [0, 5, 10, 16].map(min => ({ t: at('2026-12-21', '10:00:00') + min * 60_000, spot: 25600, oiLadder: frozenL }));
check('health: a ladder unchanged > 15 min is flagged', ladderAnomalies('2026-12-21', frozen).some((x: any) => /unchanged 10:00–10:16/.test(x.issue)));
const fresh = [0, 5, 10, 16].map(min => ({ t: at('2026-12-21', '10:00:00') + min * 60_000, spot: 25600, oiLadder: ladder(25300, 25900).replace('10.0', `${10 + min}.0`) }));
check('health: a moving ladder is not flagged', ladderAnomalies('2026-12-21', fresh).length === 0, JSON.stringify(ladderAnomalies('2026-12-21', fresh)));
const fg = (wins: number, n = 10) => Array.from({ length: n }, (_, i) => ({ day: `d${i}`, result: i < wins ? 'TARGET' : 'STOP', pts: i < wins ? 30 : -30 }));
check('health: drift alarm on 4/10', buildHealth({ day: 'd', at: 1, dayTicks: {}, firstGos: fg(4) }).drift.alarm === true);
check('health: no alarm on 7/10', buildHealth({ day: 'd', at: 1, dayTicks: {}, firstGos: fg(7) }).drift.alarm === false);
check('health: no alarm with fewer than 10 sessions', buildHealth({ day: 'd', at: 1, dayTicks: {}, firstGos: fg(1, 6) }).drift.alarm === false);
const h = buildHealth({ day: 'd', at: 1, dayTicks: { '2026-12-21': gapTicks }, firstGos: fg(4) });
check('health: v1.2 shape with suggestions', Array.isArray(h.hygiene) && h.replay.firstGo.n === 10 && h.drift.last10.wins === 4 && h.suggestions.length >= 2, JSON.stringify(h.suggestions));
check('week: Thu 2026-12-24 is the last trading day (Fri is a holiday)', lastTradingDayOfWeek('2026-12-24', isTradingDay) === true);
check('week: Wed 2026-12-23 is not', lastTradingDayOfWeek('2026-12-23', isTradingDay) === false);
check('week: a normal Friday is', lastTradingDayOfWeek('2026-12-18', isTradingDay) === true);

// ---- real data: the replay's first-GO numbers (same as the CLI) -------------------------------
if (fs.existsSync(path.join(os.homedir(), 'TradingJournal'))) {
  const r = await loadReplayForHealth();
  const span = r.firstGos.filter((x: any) => x.day >= '2026-11-18' && x.day <= '2026-12-24');
  const wins = span.filter((x: any) => x.result === 'TARGET').length;
  const pts = Math.round(span.reduce((s: number, x: any) => s + x.pts, 0));
  check('replay: first GO of the day 2026-11-18..12-24 = 15/20, +261 (the known result)', span.length === 20 && wins === 15 && pts === 261, `${wins}/${span.length}, ${pts}`);
} else {
  console.log('SKIP  replay on real days (no ~/TradingJournal)');
}

// ---- the co-pilot posts the reports ---------------------------------------------------------------
const ticks = fs.readFileSync(new URL('./fixtures/ticks-2026-11-27-open.jsonl', import.meta.url), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l));
const rows: Record<string, any[]> = { manual: [], copilot: [], ticks: [], premarket: [] };
let clock = ticks[0].t;
const reports: { name: string; contentType: string; body: any }[] = [];
let incoming: any[] = [];
const fakeSync = {
  postEvent: async () => 1, postPresence: async () => true, getPresence: async () => null, getTicks: async () => null,
  pollEvents: async () => { const x = incoming; incoming = []; return x; },
  postReport: async (name: string, contentType: string, body: string) => { reports.push({ name, contentType, body: JSON.parse(body) }); return true; },
  status: () => ({ configured: true })
};
const cp = createCopilot({
  now: () => clock,
  journal: ((stream: string, payload: any) => { (rows[stream] ||= []).push({ timestamp: clock, ...payload }); return {}; }) as any,
  read: ((stream: string) => rows[stream] ?? []) as any,
  writeFile: (() => '/journal/x') as any,
  sync: fakeSync as any,
  readDay: (stream: string, date: string) => (date === '2026-11-27' ? rows[stream] ?? [] : []),
  replay: async () => null,
  prevClose: () => 25800
});
for (const t of ticks) { clock = t.t + 3_000; cp.onState({ market: { spot: t.spot, quoteAt: t.t, oiLadder: t.oiLadder, quoteAgeSec: 5 } }); }
await new Promise(r => setTimeout(r, 20));
const goReports = reports.filter(r => r.name === 'go');
check('co-pilot: one go report, application/json, v1.2 body for the 09:21 LONG', goReports.length === 1 && goReports[0].contentType === 'application/json' && goReports[0].body.side === 'LONG' && goReports[0].body.facts.bar === '09:21' && goReports[0].body.killers.length === 4, JSON.stringify(goReports[0]?.body?.why));
const goBar = cp.status().decision?.go?.barAt;
incoming = [{ id: 'skip-1', type: 'GO_SKIP', day: '2026-11-27', device: 'iphone', data: { side: 'LONG', barAt: goBar, reason: 'meeting' } }];
clock = at('2026-11-27', '10:30:00');
await cp.tickClock({ state: null, premarketRows: [] });
incoming = [{ id: 'skip-1', type: 'GO_SKIP', day: '2026-11-27', device: 'iphone', data: { side: 'LONG', barAt: goBar, reason: 'meeting' } }];
await cp.tickClock({ state: null, premarketRows: [] });
const skips = rows.manual.filter(r => r.event === 'SKIP');
check('co-pilot: GO_SKIP written to manual.jsonl once, source iphone', skips.length === 1 && skips[0].source === 'iphone' && skips[0].barAt === goBar, JSON.stringify(skips));
clock = at('2026-11-27', '15:41:00');
await cp.tickClock({ state: null, premarketRows: [] });
await cp.tickClock({ state: null, premarketRows: [] });
const review = reports.filter(r => r.name === 'review'), paperR = reports.filter(r => r.name === 'paper');
check('co-pilot: review + paper posted once at 15:40', review.length === 1 && paperR.length === 1, `${review.length}/${paperR.length}`);
check('co-pilot: review counts the skip as discipline kept', review[0]?.body.you.choice === 'SKIPPED' && review[0]?.body.rulesKept.includes('Act within 3 min or skip'), JSON.stringify(review[0]?.body.rulesKept));
check('co-pilot: paper shows the twin stopped -30 and you skipped', paperR[0]?.body.sessions[0]?.result === 'STOP' && paperR[0]?.body.sessions[0]?.pts === -30 && paperR[0]?.body.sessions[0]?.you === 'SKIPPED', JSON.stringify(paperR[0]?.body.sessions[0]));

if (failures) { console.log(`\n${failures} agent-report check(s) FAILED`); process.exit(1); }
console.log('\nall agent-report checks passed');
