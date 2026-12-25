/**
 * GOLDEN DATA FOR THE ANDROID MANUAL SCREEN (2026-12-25).
 *
 * The phone's native Manual screen re-implements, in Kotlin, the pure modules the web Manual tab
 * runs: wallDecision, entryContext, entryGate, oiChange, manualDecision, tradeTicket, tradeGuard,
 * wallHistory, manualJournal. This script runs the REAL TypeScript and writes what the Kotlin port
 * must reproduce exactly:
 *
 *   golden-manual/<day>.json.gz   the Manual pipeline on a recorded day, with the phone's inputs
 *                                 (ticks only: adv/dec/open from the ticks), snapshotted every 5th
 *                                 completed bar and on every bar with a CONFIRMED/FAILED event:
 *                                 both side panels (sideDecision + entryContext), the decision word
 *                                 (deriveManualDecision), oiChange (1m/5m/15m/day), the wall-history row
 *   golden-manual/units.json      ~1000 unit cases: checkTicket, leanWall, quickPlan, entryGate,
 *                                 stopGuard, dayLock, marketPhase, onTrack, manualJournal parse/pair/
 *                                 excursion/journalRow/scoreRules/stopProblem/missingFields/rulesText
 *
 *   npx tsx scripts/exportManualGolden.ts
 *
 * Re-run after any change to those modules, then `./gradlew :app:testDebugUnitTest` in android-app/.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { initialSetupState, stepWallSetup, toMinuteBars, toFiveMinuteBars, type Bar, type SetupEvent, type WallsAt, type Side } from '../services/wallSetup';
import { wallContext } from '../services/oiWalls';
import { sideDecision } from '../services/wallDecision';
import { entryContext } from '../services/entryContext';
import { entryGate, leanWall, quickPlan } from '../services/entryGate';
import { oiChange } from '../services/oiChange';
import { deriveManualDecision, marketPhase, onTrack, type RecordTrade } from '../services/manualDecision';
import { checkTicket, DEFAULT_CHARGES, type TicketInput } from '../services/tradeTicket';
import { stopGuard, dayLock } from '../services/tradeGuard';
import { historyRow } from '../services/wallHistory';
import { parseExecutedOrders, pairRoundTrips, measureExcursion, journalRow, scoreRules, stopProblem, missingFields, rulesText } from '../services/manualJournal';
import { resolveDayOpen } from '../services/dayOpen';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'android-app/app/src/test/resources/golden');
const OUT = path.join(ROOT, 'android-app/app/src/test/resources/golden-manual');
fs.mkdirSync(OUT, { recursive: true });

const IST = 5.5 * 3600e3;
const istMin = (t: number) => { const d = new Date(t + IST); return d.getUTCHours() * 60 + d.getUTCMinutes(); };
const istWeekday = (t: number) => new Date(t + IST).getUTCDay();
type Tick = { t: number; spot: number; oiLadder: string | null; open: number | null; adv: number | null; dec: number | null };
const loadTicks = (day: string): Tick[] => zlib.gunzipSync(fs.readFileSync(path.join(SRC, `${day}.ticks.jsonl.gz`))).toString('utf8').split('\n').filter(Boolean).map(l => JSON.parse(l));

/**
 * The Manual tab's pipeline (components/manual/ManualTrading.tsx runSetup + verdictAtConfirm + the
 * side panels), with the phone's inputs: everything from the day's ticks. `now` is the clock.
 */
function snapshotAt(ticksAll: Tick[], now: number) {
  const ticks = ticksAll.filter(t => t.t <= now && istMin(t.t) >= 9 * 60 && istMin(t.t) <= 15 * 60 + 30);
  const currentMinute = Math.floor(now / 60_000) * 60_000;
  const bars = toMinuteBars(ticks).filter(b => istMin(b.t) >= 9 * 60 + 15 && b.t < currentMinute);
  const laddered = ticks.filter(t => t.oiLadder);
  const wallsAt = (t: number): WallsAt | null => {
    const hist: { timestamp: number; oiLadder: string }[] = [];
    for (let i = laddered.length - 1; i >= 0 && hist.length < 20; i--) if (laddered[i].t <= t) hist.push({ timestamp: laddered[i].t, oiLadder: laddered[i].oiLadder! });
    if (!hist.length || t - hist[0].timestamp > 5 * 60_000) return null;
    const spot = ticks.filter(x => x.t <= t).pop()?.spot;
    if (!spot) return null;
    const w = wallContext(hist, spot, 5);
    return { floor: w.floor, floorOIChangePct: w.floorOIChangePct, ceiling: w.ceiling, ceilingOIChangePct: w.ceilingOIChangePct };
  };
  const dayInputs = (at: number) => {
    const dayOpen = resolveDayOpen([...ticks].reverse().find(t => t.t <= at && Number(t.open) > 0)?.open ?? null, ticks.filter(t => t.t <= at));
    const fiveMinBars = toFiveMinuteBars(bars.filter(b => b.t < at)).filter(b => b.t + 300_000 <= at);
    const tk = [...ticks].reverse().find(t => t.t <= at && Number.isFinite(t.adv as number) && Number.isFinite(t.dec as number) && (t.adv as number) + (t.dec as number) > 0);
    return { dayOpen, fiveMinBars, adv: tk ? tk.adv as number : null, dec: tk ? tk.dec as number : null };
  };
  const panel = (side: Side, at: number, spot: number, state: any, events: SetupEvent[], w: WallsAt) => {
    const { dayOpen, fiveMinBars, adv, dec } = dayInputs(at);
    const ladderTicks = ticks.filter(t => t.t <= at).map(t => ({ t: t.t, oiLadder: t.oiLadder }));
    const ladderNow = [...laddered].reverse().find(t => t.t <= at)?.oiLadder ?? null;
    const context = entryContext({ side, now: at, spot, dayOpen, fiveMinBars, ladderTicks, supportWall: side === 'LONG' ? w.floor ?? null : w.ceiling ?? null, events, adv, dec });
    const d = sideDecision({ side, now: at, spot, state, events, walls: w, ladderNow, day: { open: dayOpen, adv, dec, fiveMinCloses: fiveMinBars.slice(-3).map(b => b.c) }, context });
    return { context, decision: d };
  };
  const state = initialSetupState();
  const events: SetupEvent[] = [];
  let walls: WallsAt | null = null;
  let lastRow: any = null;
  for (const b of bars) {
    const w = wallsAt(b.t + 59_999);
    if (!w) continue;
    walls = w;
    const ev = stepWallSetup(state, b, w);
    events.push(...ev);
    const row: any = historyRow(b, w, state, ev);
    for (const e of ev) {
      if (e.stage !== 'CONFIRMED') continue;
      const { decision } = panel(e.side, b.t + 60_000, e.spot, state, events, w);
      row.verdicts = { ...row.verdicts, [e.side]: { allowed: decision.verdict === 'GO', why: decision.verdict === 'GO' ? 'panel said GO' : decision.blockers.join(' · ') || 'blocked' } };
    }
    lastRow = row;
  }
  const spot = ticks[ticks.length - 1]?.spot ?? null;
  if (!walls || spot === null) return null;
  const lastOf = (side: Side) => [...events].reverse().find(e => e.side === side) ?? null;
  const stageOf = (side: Side) => { const tr = side === 'LONG' ? state.long : state.short; return tr.stage === 'CONFIRMED' || tr.stage === 'FAILED' ? 'IDLE' : tr.stage; };
  const age = (e: SetupEvent | null) => (e ? now - (e.t + 60_000) : Infinity);
  const word = deriveManualDecision({
    phase: marketPhase(istMin(now), istWeekday(now)), spot, walls,
    long: { stage: stageOf('LONG'), last: lastOf('LONG') }, short: { stage: stageOf('SHORT'), last: lastOf('SHORT') },
    ageMs: { long: age(lastOf('LONG')), short: age(lastOf('SHORT')) },
    tradesToday: 0, maxTrades: 1, watched: null, nextOpenLabel: 'Mon 09:15', guard: null, lock: null
  });
  const ladderTicks = ticks.map(t => ({ t: t.t, oiLadder: t.oiLadder }));
  const finite = (x: number) => (Number.isFinite(x) ? x : null); // JSON has no Infinity
  return {
    now, spot, walls,
    long: panel('LONG', now, spot, state, events, walls),
    short: panel('SHORT', now, spot, state, events, walls),
    word: { ...word, plan: word.plan ?? null },
    ageMs: { long: finite(age(lastOf('LONG'))), short: finite(age(lastOf('SHORT'))) },
    oi: Object.fromEntries((['1m', '5m', '15m', 'day'] as const).map(w => [w, oiChange(ladderTicks, w, now)])),
    row: lastRow,
    events: events.length
  };
}

// ---------- 1. recorded days
const DAYS = ['2026-12-11', '2026-12-15', '2026-12-18', '2026-12-22', '2026-12-23', '2026-12-24'];
for (const day of DAYS) {
  const ticks = loadTicks(day);
  const bars = toMinuteBars(ticks).filter(b => istMin(b.t) >= 9 * 60 + 15);
  // full-run events tell us which bars confirmed/failed (always snapshotted)
  const keyBars = new Set<number>();
  { const st = initialSetupState(); /* events marker via snapshot pass below */ void st; }
  const snaps: any[] = [];
  bars.forEach((b, i) => {
    const now = b.t + 60_000 + 2_000;
    const s = snapshotAt(ticks, now);
    if (!s) return;
    const hasKey = (s.row?.events ?? []).some((e: SetupEvent) => e.stage === 'CONFIRMED' || e.stage === 'FAILED');
    if (i % 5 === 0 || hasKey) snaps.push(s);
  });
  fs.writeFileSync(path.join(OUT, `${day}.json.gz`), zlib.gzipSync(JSON.stringify({ day, ticks: ticks.length, snaps }), { level: 9 }));
  console.log(`${day}: ${snaps.length} snapshots`);
  void keyBars;
}

// ---------- 2. unit cases (deterministic)
let seed = 20261225;
const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const pick = <T,>(a: readonly T[]) => a[Math.floor(rnd() * a.length)];
const maybe = <T,>(v: T, p = 0.8) => (rnd() < p ? v : null);
const units: any = { checkTicket: [], leanWall: [], quickPlan: [], entryGate: [], stopGuard: [], dayLock: [], marketPhase: [], onTrack: [], journal: [] };

for (let k = 0; k < 300; k++) {
  const side = pick(['LONG', 'SHORT'] as const), sign = side === 'LONG' ? 1 : -1;
  const entry = Math.round((25000 + rnd() * 1500) * 10) / 10;
  const inp: TicketInput = {
    side, product: pick(['MIS', 'NRML'] as const), entry,
    stop: maybe(Math.round((entry - sign * (5 + rnd() * 60)) * 10) / 10),
    target: maybe(Math.round((entry + sign * (rnd() < 0.15 ? -10 : 5 + rnd() * 60)) * 10) / 10),
    nextWall: maybe(Math.round((entry + sign * (rnd() * 120 - 10)) / 50) * 50),
    supportWall: maybe(Math.round((entry - sign * rnd() * 60) / 50) * 50),
    supportWallOIChangePct: maybe(Math.round((rnd() * 40 - 15) * 10) / 10, 0.7),
    qty: pick([65, 75, 130]), premiumPerPoint: maybe(Math.round((0.3 + rnd() * 0.5) * 100) / 100, 0.7),
    premium: maybe(Math.round((80 + rnd() * 250) * 100) / 100, 0.7), charges: DEFAULT_CHARGES,
    tradesToday: pick([0, 0, 1, 2]), maxTradesPerDay: 1, plannedPts: pick([20, 25, 30])
  };
  units.checkTicket.push({ in: inp, out: checkTicket(inp) });
}
for (let k = 0; k < 120; k++) {
  const side = pick(['LONG', 'SHORT'] as const);
  const entry = maybe(Math.round((25000 + rnd() * 1500) * 10) / 10, 0.9);
  const stop = maybe(entry === null ? 25000 : Math.round((entry + (rnd() * 120 - 60)) * 10) / 10, 0.9);
  units.leanWall.push({ in: { side, entry, stop }, out: leanWall(side, entry, stop) });
}
for (let k = 0; k < 100; k++) {
  const side = pick(['LONG', 'SHORT'] as const);
  const spot = maybe(Math.round((25000 + rnd() * 1500) * 100) / 100, 0.9);
  const base = spot ?? 25500;
  const bars = Array.from({ length: Math.floor(rnd() * 6) }, () => { const h = base + rnd() * 40 - 10; return { h: Math.round(h * 100) / 100, l: Math.round((h - rnd() * 25) * 100) / 100 }; });
  const nextWall = maybe(Math.round((base + (side === 'LONG' ? 1 : -1) * rnd() * 100) / 50) * 50, 0.7);
  units.quickPlan.push({ in: { side, spot, bars, nextWall }, out: quickPlan(side, spot, bars, nextWall) });
}
// entryGate on real day contexts
for (const day of ['2026-12-23', '2026-12-24']) {
  const ticks = loadTicks(day);
  for (const hm of ['09:40', '10:05', '11:20', '13:10']) {
    const [h, m] = hm.split(':').map(Number);
    const now = Date.parse(`${day}T${hm}:02+05:30`);
    const s = snapshotAt(ticks, now);
    if (!s) continue;
    const laddered = ticks.filter(t => t.oiLadder && t.t <= now);
    const ladderNow = laddered[laddered.length - 1]?.oiLadder ?? null;
    const ladderAgo = [...laddered].reverse().find(t => t.t <= now - 5 * 60_000)?.oiLadder ?? null;
    for (const side of ['LONG', 'SHORT'] as const) {
      const sign = side === 'LONG' ? 1 : -1;
      for (const off of [0, 12, 27]) {
        const entry = Math.round((s.spot + sign * (off - 10)) * 10) / 10;
        const inp = { side, now, entry, stop: Math.round((entry - sign * 22) * 10) / 10, target: Math.round((entry + sign * 30) * 10) / 10, context: s[side === 'LONG' ? 'long' : 'short'].context, ladderNow, ladderAgo, events: [] as any[] };
        units.entryGate.push({ in: inp, out: entryGate(inp) });
      }
    }
    void h; void m;
  }
}
for (let k = 0; k < 150; k++) {
  const side = pick(['LONG', 'SHORT'] as const), sign = side === 'LONG' ? 1 : -1;
  const entry = Math.round((25000 + rnd() * 1500) * 10) / 10;
  const at = Date.parse('2026-12-24T09:40:00+05:30') + Math.floor(rnd() * 40) * 60_000;
  const w = rnd() < 0.1 ? null : { side, entry: maybe(entry, 0.95), stop: maybe(Math.round((entry - sign * (10 + rnd() * 30)) * 10) / 10, 0.9), target: maybe(Math.round((entry + sign * 30) * 10) / 10, 0.9), at: maybe(at, 0.85) };
  const now = at + Math.floor(rnd() * 45) * 60_000;
  const bar = rnd() < 0.15 ? null : { t: Math.floor((now - 60_000) / 60_000) * 60_000, c: Math.round((entry + (rnd() * 80 - 40)) * 100) / 100 };
  const spot = maybe(Math.round((entry + (rnd() * 80 - 40)) * 100) / 100, 0.9);
  units.stopGuard.push({ in: { w, bar, spot, now }, out: stopGuard(w as any, bar, spot, now) });
}
for (let k = 0; k < 60; k++) {
  const today = '2026-12-24';
  const record = rnd() < 0.15 ? null : Array.from({ length: Math.floor(rnd() * 4) }, () => ({ date: pick([today, '2026-12-23']), net: maybe(Math.round((rnd() * 6000 - 3000) * 100) / 100, 0.8), gross: maybe(Math.round((rnd() * 6000 - 3000) * 100) / 100, 0.8) }));
  const stopHit = rnd() < 0.2;
  units.dayLock.push({ in: { today, record, stopHit }, out: dayLock(today, record, stopHit) });
}
for (let mm = 8 * 60; mm <= 16 * 60; mm += 7) for (const wd of [0, 1, 3, 6]) units.marketPhase.push({ in: { m: mm, wd }, out: marketPhase(mm, wd) });
for (let k = 0; k < 40; k++) {
  const trades: RecordTrade[] = Array.from({ length: Math.floor(rnd() * 20) }, (_, i) => ({
    date: `2026-12-${String(1 + (i % 24)).padStart(2, '0')}`, side: pick(['LONG', 'SHORT', null] as const),
    net: maybe(Math.round((rnd() * 6000 - 2500) * 100) / 100, 0.85), gross: maybe(Math.round((rnd() * 6000 - 2500) * 100) / 100, 0.85),
    spotPts: maybe(Math.round((rnd() * 80 - 30) * 10) / 10, 0.7), rulesKept: Math.floor(rnd() * 4), rulesBroken: Math.floor(rnd() * 3),
    brokenRules: rnd() < 0.5 ? [pick(['stop honoured', '1/day', 'with trend', 'confirmation'])] : undefined
  }) as any);
  units.onTrack.push({ in: { trades }, out: onTrack(trades) });
}
// journal: real Kite pastes from the trader's own trades (TradingJournal), plus edge cases
const pastes = [
  `09:42:07    SELL    NIFTY 1st w DEC 25750 CE NFO    NRML    65 / 65    236.15    COMPLETE\n09:31:55    BUY    NIFTY 1st w DEC 25750 CE NFO    NRML    65 / 65    216.65     COMPLETE`,
  `09:46:58    SELL    NIFTY 1st w DEC 25750 PE NFO    MIS    65 / 65    226.90    COMPLETE\n09:38:10    BUY    NIFTY 1st w DEC 25750 PE NFO    MIS    65 / 65    213.30     COMPLETE`,
  `09:30:18    SELL    NIFTY 1st w DEC 25750 CE NFO    NRML    65 / 65    318.50    COMPLETE\n09:27:20    BUY    NIFTY 1st w DEC 25750 CE NFO    NRML    65 / 65    271.90     COMPLETE`,
  `10:11:28    SELL    NIFTY 8th w DEC 25600 CE NFO    NRML    65 / 65    226.80    COMPLETE\n09:33:23    BUY    NIFTY 8th w DEC 25600 CE NFO    NRML    65 / 65    260.90    COMPLETE\n15:07:36 SELL NIFTY 8th w DEC 25600 CE NFO NRML 65 / 65 215.85 COMPLETE\n12:46:18 BUY NIFTY 8th w DEC 25600 CE NFO NRML 65 / 65 245.65 COMPLETE`,
  `09:52:45 SELL NIFTY 8th w DEC 25600 CE NFO MIS 65 / 65 1,205.20 COMPLETE\n09:40:30 BUY NIFTY 8th w DEC 25600 CE NFO MIS 65 / 65 1,197.75 COMPLETE\nrandom text line\n09:41:00 BUY NIFTY 8th w DEC 25600 CE NFO MIS 65 / 65 200.00 CANCELLED`,
  ``, `garbage`
];
const ticks24 = loadTicks('2026-12-24');
for (const text of pastes) {
  const fills = parseExecutedOrders(text);
  const trips = pairRoundTrips(fills);
  const per = trips.map((trip, i) => {
    const exc = measureExcursion(trip, '2026-12-24', ticks24);
    const stop = trip.view === 'LONG' ? (exc.spotIn ?? 25400) - 25 : trip.view === 'SHORT' ? (exc.spotIn ?? 25400) + 25 : null;
    const rules = scoreRules(trip, i + 1, stop, exc.spotIn, i % 2 === 0 ? true : null);
    return {
      exc, stop, rules, rulesText: rulesText(rules),
      stopProblem: [stopProblem(trip.view, exc.spotIn, stop), stopProblem(trip.view, exc.spotIn, null), stopProblem(trip.view, exc.spotIn, trip.view === 'LONG' ? (exc.spotIn ?? 0) + 5 : (exc.spotIn ?? 0) - 5)],
      rows: [
        journalRow('2026-12-24', i + 1, trip, exc, { charges: 81.23, setup: 'FADE', stop, exitDriver: 'PLAN', rulesKept: rulesText(rules), lesson: 'lesson ' + i, feelings: { before: 2, worst: i % 2 ? null : 4, after: 2, words: 'calm' } }),
        journalRow('2026-12-24', i + 1, trip, exc, { charges: null, setup: '', stop: null, exitDriver: '', rulesKept: '', lesson: '', feelings: { before: null, worst: null, after: null, words: '' } })
      ],
      missing: [
        missingFields({ stop, setupType: 'FADE', exitDriver: 'PLAN', before: 2, worst: 3, after: 2, lesson: 'x', charges: 81.23 }),
        missingFields({ stop: null, setupType: '', exitDriver: '', before: null, worst: null, after: null, lesson: '', charges: null })
      ]
    };
  });
  units.journal.push({ in: { text }, fills, trips, per });
}
fs.writeFileSync(path.join(OUT, 'units.json'), JSON.stringify(units));
console.log('units:', Object.entries(units).map(([k, v]: any) => `${k} ${v.length}`).join(', '));
