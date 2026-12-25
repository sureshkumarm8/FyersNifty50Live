/**
 * AGENT REPORTS (SYNC_PROTOCOL.md v1.2) — what the autonomous agent tells the trader, built from the
 * engine's own facts. Pure functions (no I/O) except `wordOrFallback`, which may ask a model to reword.
 *
 *   brief   08:55  three lines: the pre-market plan, the gap, the rules of the day
 *   go      at the first GO  why it fired (engine numbers) and what kills it
 *   review  15:40  today's journal against the plan: rules kept / broken, what the paper twin did
 *   paper   15:40  per session: the system's first GO, its outcome, and what the trader chose
 *   health  weekly data hygiene, first-GO replay over every recorded day, drift alarm
 *
 * Rules that make this safe:
 *  - Every number in a model-worded text must be a number in that report's facts (`numbersAllowed`),
 *    else the deterministic text is used and `worded` says 'fallback'.
 *  - Nothing here changes a parameter. `health.suggestions` is text for the trader to read.
 *  - No order path: these are reports.
 */
import { parseOiLadder } from '../services/oiWalls.ts';

// ---------------------------------------------------------------------------------------------
// Number guard
// ---------------------------------------------------------------------------------------------

const TIME_RE = /\b\d{1,2}:\d{2}(?::\d{2})?\b/g;
const DATE_RE = /\b\d{4}-\d{2}-\d{2}\b/g;
const pad = t => t.split(':').map(x => x.padStart(2, '0')).join(':');

/** Clock times (09:29, 9:29:05) and dates (2026-12-24) in a text, as whole tokens. */
export function tokensIn(text) {
  const s = String(text ?? '');
  return { times: [...s.matchAll(TIME_RE)].map(m => pad(m[0])), dates: [...s.matchAll(DATE_RE)].map(m => m[0]) };
}

/** Numbers written in a text, times and dates excluded: 25,400 · 25400.5 · -30 · −30 · 2.4% (→ 2.4). */
export function numbersIn(text) {
  const out = [];
  const s = String(text ?? '').replace(DATE_RE, ' ').replace(TIME_RE, ' ');
  for (const m of s.matchAll(/[-+\u2212]?\d[\d,]*(?:\.\d+)?/g)) {
    const n = Number(m[0].replace(/\u2212/g, '-').replace(/,/g, ''));
    if (Number.isFinite(n)) out.push(n);
  }
  return out;
}

/** Every number, time and date in a facts object (numeric values, and inside string values). */
export function factTokens(facts) {
  const nums = [], times = [], dates = [];
  const walk = v => {
    if (v === null || v === undefined) return;
    if (typeof v === 'number') { if (Number.isFinite(v)) nums.push(v); return; }
    if (typeof v === 'string') { nums.push(...numbersIn(v)); const t = tokensIn(v); times.push(...t.times); dates.push(...t.dates); return; }
    if (Array.isArray(v)) { v.forEach(walk); return; }
    if (typeof v === 'object') Object.values(v).forEach(walk);
  };
  walk(facts);
  return { nums, times, dates };
}

/**
 * True when every number in `text` equals (or is the magnitude of) a number in `facts`, every clock time
 * is a time in the facts (09:29 matches 09:29 or 09:29:40), and every date is a date in the facts.
 * Whole-value comparison: "4" does not pass because 25400 is a fact, "45" not because 14:45 is.
 */
export function numbersAllowed(text, facts) {
  const f = factTokens(facts);
  const t = tokensIn(text);
  const numOk = n => f.nums.some(a => Math.abs(Math.abs(a) - Math.abs(n)) < 1e-9);
  const timeOk = x => f.times.some(y => y === x || y.startsWith(`${x}:`) || x.startsWith(`${y}:`));
  return numbersIn(text).every(numOk) && t.times.every(timeOk) && t.dates.every(d => f.dates.includes(d));
}

/**
 * Ask the model to reword `fallback` using only `facts`. Returns { text, worded }.
 * `word` is (instruction, facts, fallback) => Promise<string> (ops/daemonJobs.mjs wordWithModel), or null.
 */
export async function wordOrFallback(word, instruction, facts, fallback, accept = () => true) {
  if (typeof word !== 'function') return { text: fallback, worded: 'fallback' };
  try {
    const t = String((await word(instruction, facts, fallback)) ?? '').trim();
    if (t && t !== fallback && numbersAllowed(t, facts) && accept(t)) return { text: t, worded: 'model' };
  } catch { /* the deterministic text is always available */ }
  return { text: fallback, worded: 'fallback' };
}

// ---------------------------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------------------------

const r1 = n => Math.round(n * 10) / 10;
const ist = (t, seconds = false) => new Date(t).toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', ...(seconds ? { second: '2-digit' } : {}) });
const signed = n => `${n >= 0 ? '+' : ''}${n}`;
const ticketTime = r => r?.loggedAt ?? r?.timestamp;

/** The rules of the day, as facts (so a reworded text may mention them). */
export const PLAN_RULES = Object.freeze({ goWindowMin: 3, maxTradesPerDay: 1, signalsFrom: '09:20', signalsUntil: '14:45', chasePts: 20, timeExitMin: 60 });

// ---------------------------------------------------------------------------------------------
// brief
// ---------------------------------------------------------------------------------------------

/** Facts for the morning brief: the pre-market plan row (journal 'premarket') and yesterday's close. */
export function briefFacts({ day, plan, prevClose }) {
  const support = Number.isFinite(plan?.expectedSupport) ? plan.expectedSupport : null;
  const resistance = Number.isFinite(plan?.expectedResistance) ? plan.expectedResistance : null;
  const spot = Number.isFinite(plan?.spot) ? plan.spot : null;
  return {
    day,
    headline: typeof plan?.headline === 'string' ? plan.headline : null,
    bias: typeof plan?.primaryBias === 'string' ? plan.primaryBias : null,
    support, resistance,
    zoneWidth: support !== null && resistance !== null ? resistance - support : null,
    spot,
    prevClose: Number.isFinite(prevClose) ? prevClose : null,
    gap: spot !== null && Number.isFinite(prevClose) ? r1(spot - prevClose) : null,
    rules: PLAN_RULES
  };
}

/** Three deterministic lines. */
export function briefLines(f) {
  const l1 = f.headline ? `Pre-market plan: ${f.headline}${f.bias ? ` (bias ${f.bias})` : ''}.` : 'No pre-market plan yet. Trade only the app\'s GO.';
  const zone = f.support !== null && f.resistance !== null ? `Zone ${f.support}–${f.resistance} (${f.zoneWidth} pts)` : 'Zone not set';
  const gap = f.spot !== null && f.prevClose !== null ? `; spot ${f.spot} vs yesterday's close ${f.prevClose} (${signed(f.gap)}).` : f.spot !== null ? `; spot ${f.spot}.` : '.';
  const l3 = `First GO only, act within ${PLAN_RULES.goWindowMin} min or skip, one trade. Signals count ${PLAN_RULES.signalsFrom}–${PLAN_RULES.signalsUntil}.`;
  return [l1, zone + gap, l3];
}

/** The `brief` report body. */
export async function buildBrief({ day, at, plan, prevClose, word = null }) {
  const facts = briefFacts({ day, plan, prevClose });
  const fallback = briefLines(facts);
  const r = await wordOrFallback(word,
    'Reword these three lines for the trader in plain English. Keep exactly three lines, the same facts and numbers, no advice and no predictions.',
    facts, fallback.join('\n'), t => t.split('\n').filter(s => s.trim()).length === 3);
  const lines = r.worded === 'model' ? r.text.split('\n').map(s => s.trim()).filter(Boolean) : fallback;
  return { day, at, lines, facts, worded: r.worded };
}

// ---------------------------------------------------------------------------------------------
// go
// ---------------------------------------------------------------------------------------------

/**
 * The `go` report: deterministic and immediate (no model call on the alarm path).
 * `go` = services/dayDecision.ts FirstGo; `plan` = the confirmation's SetupPlan (room, defended…).
 */
export function buildGo({ day, at, go, plan = null }) {
  const long = go.side === 'LONG';
  const noun = long ? 'floor' : 'ceiling';
  const risk = r1(Math.abs(go.entry - go.stop));
  const reward = r1(Math.abs(go.target - go.entry));
  const facts = {
    side: go.side, wall: go.wall, entry: go.entry, stop: go.stop, target: go.target, risk, reward,
    bar: ist(go.barAt), confirmedAt: ist(go.confirmedAt ?? go.barAt + 60_000), validUntil: ist(go.validUntil, true),
    chaseLimit: go.chaseLimit, timeExit: ist(go.timeExitAt),
    room: Number.isFinite(plan?.room) ? plan.room : null,
    roomOk: typeof plan?.roomOk === 'boolean' ? plan.roomOk : null,
    wallDefended: typeof plan?.wallDefended === 'boolean' ? plan.wallDefended : null,
    targetCapped: plan?.targetCapped === true,
    rules: PLAN_RULES
  };
  const extras = [
    facts.room !== null ? `${facts.room} pts of room to the next wall` : null,
    facts.wallDefended === true ? 'writers are still adding at the wall' : facts.wallDefended === false ? 'writers are leaving the wall' : null,
    facts.targetCapped ? 'target set 5 before the next wall' : null
  ].filter(Boolean);
  const why = `${go.side} off the ${go.wall} ${noun}: the ${facts.bar} bar closed back through the break level, confirmed at ${facts.confirmedAt}. ` +
    `Entry ${go.entry}, stop ${go.stop} (${risk} pts), target ${go.target} (${reward} pts)${extras.length ? `; ${extras.join(', ')}` : ''}.`;
  const killers = [
    `A 1-min close through ${go.stop} is the stop. It does not move to the next wall.`,
    `Enter only if price is ${long ? '≤' : '≥'} ${go.chaseLimit}. Past that, skip: the reward no longer fits.`,
    `The window closes at ${facts.validUntil}. After that the GO is gone; skipping is following the plan.`,
    `Time exit at ${facts.timeExit} if neither the stop nor the target is hit.`
  ];
  return { day, at, barAt: go.barAt, side: go.side, why, killers, facts, worded: 'fallback' };
}

// ---------------------------------------------------------------------------------------------
// you / review / paper
// ---------------------------------------------------------------------------------------------

/**
 * What the trader did with today's GO, from manual.jsonl rows:
 * ENTERED = a ticket (Manual tab, or the phone's Entered via TRADE_OPEN) on the GO's side after its bar;
 * SKIPPED = a SKIP row for the GO's bar (v1.2 GO_SKIP); NONE otherwise (or no GO).
 */
export function classifyYou(go, manualRows = []) {
  if (!go) return { choice: 'NONE', ticket: null, skip: null };
  const ticket = manualRows.filter(r => r.event === 'TICKET' && r.side === go.side && ticketTime(r) >= go.barAt)
    .sort((a, b) => ticketTime(a) - ticketTime(b))[0] ?? null;
  const skip = manualRows.find(r => r.event === 'SKIP' && r.barAt === go.barAt) ?? null;
  // one choice per GO: whichever came first
  if (ticket && (!skip || ticketTime(ticket) <= (skip.timestamp ?? Infinity))) return { choice: 'ENTERED', ticket, skip: null };
  if (skip) return { choice: 'SKIPPED', ticket: null, skip };
  return { choice: 'NONE', ticket: null, skip: null };
}

/** Rules of the plan scored on today's rows. Each: { rule, ok: true | false | null, note }. */
export function scorePlan(go, manualRows = []) {
  const tickets = manualRows.filter(r => r.event === 'TICKET').sort((a, b) => ticketTime(a) - ticketTime(b));
  const trades = manualRows.filter(r => r.event === 'TRADE');
  const you = classifyYou(go, manualRows);
  const rules = [];
  // 1 · first GO only: every ticket is the GO's own trade
  const offPlan = tickets.filter(t => !go || t.side !== go.side || ticketTime(t) < go.barAt);
  rules.push({ rule: 'First GO only', ok: tickets.length === 0 ? (go ? null : true) : offPlan.length === 0,
    note: offPlan.length ? `${offPlan.length} ticket(s) not on today's GO` : tickets.length ? 'the ticket was today\'s GO' : go ? 'no ticket' : 'no GO, no ticket' });
  // 2 · act within 3 min or skip
  if (go) {
    if (you.choice === 'ENTERED') {
      const late = ticketTime(you.ticket) > go.validUntil;
      rules.push({ rule: 'Act within 3 min or skip', ok: !late, note: late ? `entered at ${ist(ticketTime(you.ticket))}, after the window (${ist(go.validUntil)})` : `entered at ${ist(ticketTime(you.ticket))}` });
    } else if (you.choice === 'SKIPPED') {
      rules.push({ rule: 'Act within 3 min or skip', ok: true, note: 'skipped: discipline kept' });
    } else {
      rules.push({ rule: 'Act within 3 min or skip', ok: null, note: 'no choice recorded' });
    }
  }
  // 3 · one trade a day
  const n = Math.max(tickets.length, trades.length);
  rules.push({ rule: 'One trade a day', ok: n <= PLAN_RULES.maxTradesPerDay, note: `${n} trade(s)` });
  // 4 · stop kept: a journaled trade that exited more than 8 pts (spot) beyond its stop broke it
  const withStop = trades.filter(t => Number.isFinite(t.stop) && Number.isFinite(t.excursion?.spotOut) && (t.view === 'LONG' || t.view === 'SHORT'));
  if (withStop.length) {
    const broken = withStop.filter(t => (t.view === 'LONG' ? t.stop - t.excursion.spotOut : t.excursion.spotOut - t.stop) > 8);
    rules.push({ rule: 'Stop kept', ok: broken.length === 0, note: broken.length ? `exit beyond the stop on ${broken.length} trade(s)` : 'exits inside the stop' });
  }
  return { rules, you };
}

/** The shadow (PAPER twin) of today's GO from copilot.jsonl rows: { go, result, pts }. */
export function paperOfDay(copilotRows = []) {
  const entry = [...copilotRows].reverse().find(r => r.event === 'SHADOW_ENTRY' && r.shadow);
  if (!entry) return { go: null, result: null, pts: null };
  const s = entry.shadow;
  const exit = [...copilotRows].reverse().find(r => r.event === 'SHADOW_EXIT' && r.shadow?.entryT === s.entryT);
  const result = exit?.shadow?.result ?? 'OPEN';
  return {
    go: { side: s.side, barAt: s.entryT, entry: s.entry, stop: s.stop, target: s.target },
    result: ['TARGET', 'STOP', 'TIME', 'OPEN'].includes(result) ? result : 'OPEN',
    pts: Number.isFinite(exit?.shadow?.points) ? exit.shadow.points : null
  };
}

/** The `review` report body. `go` = today's FirstGo (or null); rows from manual.jsonl / copilot.jsonl. */
export async function buildReview({ day, at, go, manualRows = [], copilotRows = [], word = null }) {
  const { rules, you } = scorePlan(go, manualRows);
  const paper = paperOfDay(copilotRows);
  const rulesKept = rules.filter(r => r.ok === true).map(r => r.rule);
  const rulesBroken = rules.filter(r => r.ok === false).map(r => r.rule);
  const youFacts = { choice: you.choice, ticketAt: you.ticket ? ist(ticketTime(you.ticket)) : null, entry: you.ticket?.entry ?? null, stop: you.ticket?.stop ?? null, target: you.ticket?.target ?? null };
  const facts = {
    day, go: go ? { side: go.side, wall: go.wall, entry: go.entry, stop: go.stop, target: go.target, bar: ist(go.barAt), validUntil: ist(go.validUntil) } : null,
    paper: paper.go ? { result: paper.result, pts: paper.pts } : null, you: youFacts,
    rules: rules.map(r => ({ rule: r.rule, ok: r.ok, note: r.note })), planRules: PLAN_RULES
  };
  const parts = [];
  parts.push(go ? `Today's GO: ${go.side} off ${go.wall} at ${ist(go.barAt)}.` : 'No GO today: no trade was the plan.');
  if (paper.go) parts.push(`The paper twin: ${paper.result}${paper.pts !== null ? ` ${signed(paper.pts)} pts` : ''}.`);
  parts.push(you.choice === 'ENTERED' ? `You entered at ${youFacts.ticketAt}.` : you.choice === 'SKIPPED' ? 'You skipped it.' : go ? 'No choice was recorded.' : '');
  if (rulesKept.length) parts.push(`Kept: ${rulesKept.join(', ')}.`);
  if (rulesBroken.length) parts.push(`Broken: ${rulesBroken.join(', ')} (${rules.filter(r => r.ok === false).map(r => r.note).join('; ')}).`);
  const fallback = parts.filter(Boolean).join(' ');
  const r = await wordOrFallback(word,
    'Reword this end-of-day review for the trader in 2–4 plain sentences. Same facts and numbers only. No advice to change any rule or parameter, no predictions.',
    facts, fallback);
  return { day, at, text: r.text, rulesKept, rulesBroken, paper: facts.paper, you: youFacts, facts, worded: r.worded };
}

/** The `paper` report body from per-day rows (any order); newest first, ≤ 60 sessions. */
export function buildPaper({ day, at, sessions }) {
  const out = sessions.map(s => {
    const p = paperOfDay(s.copilotRows || []);
    const you = p.go ? classifyYou({ side: p.go.side, barAt: p.go.barAt }, s.manualRows || []).choice : 'NONE';
    return { day: s.day, go: p.go, result: p.go ? p.result : null, pts: p.go ? p.pts : null, you };
  }).sort((a, b) => (a.day < b.day ? 1 : -1)).slice(0, 60);
  return { day, at, sessions: out };
}

// ---------------------------------------------------------------------------------------------
// health
// ---------------------------------------------------------------------------------------------

const istDay = t => new Date(t).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const weekdayOf = day => new Date(`${day}T12:00:00Z`).getUTCDay(); // 0 Sun … 6 Sat

/** Weekdays between the first and last recorded day that are not NSE holidays and have no data. */
export function missingDays(recordedDays, holidays = new Set()) {
  const days = [...recordedDays].sort();
  if (days.length < 2) return [];
  const have = new Set(days);
  const out = [];
  for (let t = Date.parse(`${days[0]}T12:00:00Z`); t <= Date.parse(`${days[days.length - 1]}T12:00:00Z`); t += 86_400_000) {
    const d = new Date(t).toISOString().slice(0, 10);
    const wd = weekdayOf(d);
    if (wd === 0 || wd === 6 || holidays.has(d) || have.has(d)) continue;
    out.push({ day: d, issue: 'no recorded data on a trading day' });
  }
  return out;
}

/** Feed gaps > 5 min inside 09:15–15:30 (a late first reading counts from 09:15; an early stop up to 15:30). */
export function feedGaps(day, ticks) {
  const out = [];
  const open = Date.parse(`${day}T09:15:00+05:30`), close = Date.parse(`${day}T15:30:00+05:30`);
  const inside = ticks.filter(t => t.t >= open && t.t <= close).sort((a, b) => a.t - b.t);
  if (!inside.length) return [{ day, issue: 'no readings inside 09:15–15:30' }];
  let prev = open;
  for (const t of inside) {
    if (t.t - prev > 5 * 60_000) out.push({ day, issue: `feed gap ${ist(prev)}–${ist(t.t)} (${Math.round((t.t - prev) / 60_000)} min)` });
    prev = t.t;
  }
  if (close - prev > 5 * 60_000) out.push({ day, issue: `feed gap ${ist(prev)}–15:30 (${Math.round((close - prev) / 60_000)} min)` });
  return out;
}

/**
 * OI-ladder anomalies: a ladder that does not cover spot ± 200 (the strike list capped, as 11-12..11-17),
 * far fewer strikes than the day's median, or an unchanged ladder for > 15 min while the market is open.
 * At most one issue of each kind per day.
 */
export function ladderAnomalies(day, ticks) {
  const out = [];
  const withLadder = ticks.filter(t => t.oiLadder).sort((a, b) => a.t - b.t);
  if (!withLadder.length) return [{ day, issue: 'no OI ladder all day' }];
  const parsed = withLadder.map(t => parseOiLadder(t.oiLadder));
  const counts = parsed.map(rows => rows.length);
  const median = [...counts].sort((a, b) => a - b)[Math.floor(counts.length / 2)];
  const narrow = counts.findIndex(c => c < median * 0.6);
  if (narrow >= 0) out.push({ day, issue: `OI ladder narrowed to ${counts[narrow]} strikes (day median ${median}) at ${ist(withLadder[narrow].t)}` });
  const uncovered = withLadder.findIndex((t, i) => {
    const strikes = parsed[i].map(r => r.strike);
    return !strikes.length || Math.max(...strikes) < t.spot + 200 || Math.min(...strikes) > t.spot - 200;
  });
  if (uncovered >= 0) out.push({ day, issue: `OI ladder does not cover spot ${Math.round(withLadder[uncovered].spot)} ± 200 at ${ist(withLadder[uncovered].t)} (strike list capped?)` });
  let runStart = withLadder[0];
  for (let i = 1; i < withLadder.length; i++) {
    if (withLadder[i].oiLadder !== runStart.oiLadder) { runStart = withLadder[i]; continue; }
    if (withLadder[i].t - runStart.t > 15 * 60_000) {
      out.push({ day, issue: `OI ladder unchanged ${ist(runStart.t)}–${ist(withLadder[i].t)} (stale option data)` });
      break;
    }
  }
  return out;
}

/**
 * The `health` report body.
 *  dayTicks:  { [day]: ticks[] } every recorded day ({t, spot, oiLadder})
 *  firstGos:  the replay's first GO of each day, oldest first ({ day, result, pts, ... }) —
 *             scripts/lib/wallReplay.ts firstGoPerDay, the same numbers as the CLI
 */
export function buildHealth({ day, at, dayTicks, holidays = new Set(), firstGos, replayDays }) {
  const days = Object.keys(dayTicks).sort();
  const hygiene = [
    ...missingDays(days, holidays),
    ...days.flatMap(d => [...feedGaps(d, dayTicks[d]), ...ladderAnomalies(d, dayTicks[d])])
  ].sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : 0));
  const sum = rs => ({ n: rs.length, wins: rs.filter(r => r.result === 'TARGET').length, pts: Math.round(rs.reduce((s, r) => s + r.pts, 0)) });
  const all = sum(firstGos);
  const last10 = sum(firstGos.slice(-10));
  const alarm = last10.n >= 10 && (last10.wins < 5 || last10.pts < 0);
  const text = last10.n < 10
    ? `Only ${last10.n} first GOs recorded so far; the drift check needs 10.`
    : alarm
      ? `Last 10 first GOs: ${last10.wins} wins, ${signed(last10.pts)} pts. System off until reviewed: no real trades on its GO.`
      : `Last 10 first GOs: ${last10.wins} wins, ${signed(last10.pts)} pts. No drift.`;
  const suggestions = [];
  if (alarm) suggestions.push('Keep trading paper only and review the last 10 sessions before any real trade.');
  const missing = hygiene.filter(h => h.issue.startsWith('no recorded data'));
  if (missing.length) suggestions.push(`Record the ${missing.length} missing trading day(s) or leave them out of conclusions.`);
  if (hygiene.some(h => /ladder/.test(h.issue))) suggestions.push('Check the option-chain strike list on the flagged days before trusting their walls.');
  if (hygiene.some(h => /feed gap|no readings/.test(h.issue))) suggestions.push('Feed gaps hide GOs: check the Mac stayed awake (pmset -g log) on the flagged days.');
  return {
    day, at,
    hygiene: hygiene.slice(0, 200),
    replay: { days: replayDays ?? days.length, firstGo: all },
    drift: { last10, alarm, text },
    suggestions
  };
}

/** True when `day` (IST date) is the last NSE trading day of its week (the next trading day starts a new week). */
export function lastTradingDayOfWeek(day, isTradingDay) {
  const t = Date.parse(`${day}T12:00:00+05:30`);
  const monFirst = d => (weekdayOf(d) + 6) % 7; // Mon 0 … Sun 6
  for (let k = 1; k <= 10; k++) {
    const next = t + k * 86_400_000;
    if (isTradingDay(next)) return k >= 7 || monFirst(istDay(next)) <= monFirst(day);
  }
  return true;
}
