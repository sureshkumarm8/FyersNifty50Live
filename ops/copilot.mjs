/**
 * NIFTY50OPS CO-PILOT — the server-side live watcher for the trader's manual
 * wall system. Fed by the snapshot the app tab posts every 5 s
 * (services/opsState.ts → POST /api/ops/state), it:
 *
 *   1. records every new market tick (spot + OI ladder) to ticks.jsonl, so
 *      every day has 30-second data for replays without a browser export;
 *   2. runs the same wall-setup machine as the Manual tab
 *      (services/wallSetup.ts) on completed 1-minute bars;
 *   3. raises IN-APP alerts only (the user's choice): setup stages, a wall
 *      failing, stale/slow/missing data, and the levels of the trade the user
 *      logged on the Manual tab (stop, target, trail);
 *   4. finds TODAY'S GO (services/dayDecision.ts: the first confirmation that passes
 *      the day rule, the replayed plan) and keeps Today's Decision - the one answer
 *      the app banner and the phone show - and runs it as a PAPER shadow;
 *   4b. hands phone-worthy moments (system live, GO, window closed, feed stopped,
 *      your stop/target/time exit) to `push` (ops/remote.mjs: Web Push to the PWA);
 *   5. runs the morning checks (08:45–09:20) and writes the end-of-day report
 *      (15:40).
 *
 * It never places, modifies or closes an order, never touches an engine, and
 * never changes a parameter. It reads the app's snapshot and the journal, and
 * writes only its own journal streams (ticks, copilot) and copilot-eod.md.
 */

import { gunzipSync } from 'node:zlib';
import { appendJournal, readJournal, writeJournalFile } from './journal.mjs';
import { istDateStr, istMinutes, istTimeStr, hhmm, isTradingDay, nseHolidays, journalRoots } from './time.mjs';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { wallContext } from '../services/oiWalls.ts';
import { buildPulse } from '../services/marketPulse.ts';
import {
  DEFAULT_SETUP_PARAMS, fiveMinuteTrend, initialSetupState, scorePlan, stepWallSetup, toFiveMinuteBars,
  toMinuteBars, trailLevel
} from '../services/wallSetup.ts';
import { decide, decisionText, goBlockers, makeFirstGo, TIME_EXIT_MS, GO_UNTIL_MIN, GO_VALID_MS } from '../services/dayDecision.ts';
import { buildBrief, buildGo, buildHealth, buildPaper, buildReview, lastTradingDayOfWeek } from './agentReports.mjs';

export const COPILOT_TIMES = Object.freeze({
  morningFrom: hhmm(8, 45),
  feedCheck: hhmm(9, 5),
  zoneCheck: hhmm(9, 20),
  open: hhmm(9, 15),
  signalFrom: hhmm(9, 30),
  signalUntil: hhmm(14, 45),
  shadowExit: hhmm(15, 0),
  close: hhmm(15, 30),
  eod: hhmm(15, 40),
  brief: hhmm(8, 55)
});

const MAX_ALERTS = 200;

const NOOP_SYNC = Object.freeze({
  postEvent: async () => null,
  pollEvents: async () => [],
  postPresence: async () => false,
  getPresence: async () => null,
  postReport: async () => false,
  getTicks: async () => null,
  status: () => ({ configured: false, lastPollAt: null, lastError: null, phone: null, serverNow: null })
});
const ticketTime = r => r?.loggedAt ?? r?.timestamp;

/**
 * A tick is market data only inside the session and only if it is believable.
 * On 2026-11-27 at 17:11 a 16-Oct cache price (23,136) reached the co-pilot after
 * hours and was reported as "closed 2,464 pts below 25600: wall failed".
 */
export const SESSION_FROM = hhmm(9, 0);
export const SESSION_TO = hhmm(15, 35);
export const MAX_TICK_JUMP = 0.03;
export function acceptTick(tick, prev) {
  if (!tick || !(tick.spot > 0) || !Number.isFinite(tick.t)) return false;
  const m = istMinutes(tick.t);
  if (m < SESSION_FROM || m > SESSION_TO) return false;
  if (prev && Math.abs(tick.spot - prev.spot) / prev.spot > MAX_TICK_JUMP) return false;
  return true;
}
const minuteOf = t => Math.floor(t / 60_000) * 60_000;

/** Median gap (s) between the last n ticks. */
export function cadenceSec(ticks, n = 7) {
  const recent = ticks.slice(-n);
  const gaps = recent.slice(1).map((t, i) => (t.t - recent[i].t) / 1000).sort((a, b) => a - b);
  return gaps.length ? Math.round(gaps[Math.floor(gaps.length / 2)]) : null;
}

/** Walls in force at time t from the ladder history (ticks oldest-first). */
export function wallsAt(ticks, t, spot) {
  const hist = [];
  for (let i = ticks.length - 1; i >= 0 && hist.length < 20; i--) {
    if (ticks[i].t <= t && ticks[i].oiLadder) hist.push({ timestamp: ticks[i].t, oiLadder: ticks[i].oiLadder });
  }
  if (!hist.length || t - hist[0].timestamp > 5 * 60_000) return null;
  const w = wallContext(hist, spot, 5);
  return { floor: w.floor, floorOIChangePct: w.floorOIChangePct, ceiling: w.ceiling, ceilingOIChangePct: w.ceilingOIChangePct };
}

/** Journal days (YYYY-MM-DD folders in every journal root) up to and including `upTo`, oldest first. */
export function recordedDays(upTo) {
  const days = new Set();
  for (const root of journalRoots()) {
    if (!existsSync(root)) continue;
    for (const f of readdirSync(root)) if (/^\d{4}-\d{2}-\d{2}$/.test(f) && f <= upTo) days.add(f);
  }
  return [...days].sort();
}

/** Yesterday's close: the last tick of the most recent recorded day before `day`. */
export function previousClose(day) {
  for (const d of recordedDays(day).filter(x => x < day).reverse().slice(0, 7)) {
    try {
      const ticks = readJournal('ticks', { date: d, limit: 0 });
      const last = [...ticks].reverse().find(r => Number.isFinite(r?.spot));
      if (last) return last.spot;
    } catch { /* try the day before */ }
  }
  return null;
}

/** Every recorded day + the first GO of each (scripts/lib/wallReplay.ts, the CLI's own numbers). */
export async function loadReplayForHealth() {
  const lib = await import('../scripts/lib/wallReplay.ts');
  const dayTicks = lib.loadReplayDays();
  const rows = lib.analyzeReplay(dayTicks);
  return { dayTicks, firstGos: lib.firstGoPerDay(rows), replayDays: Object.keys(dayTicks).length };
}

export function createCopilot({
  journal = appendJournal,
  read = readJournal,
  writeFile = writeJournalFile,
  now = () => Date.now(),
  params = DEFAULT_SETUP_PARAMS,
  push = () => {},
  sync = NOOP_SYNC,
  // v1.2 agent reports. `word` rewords a deterministic text with the model (null = deterministic only);
  // `readDay` reads a journal stream of another day; `replay` loads every recorded day for the weekly
  // health report; `prevClose` is yesterday's last price.
  word = null,
  readDay = (stream, date) => read(stream, { date, limit: 0 }),
  replay = loadReplayForHealth,
  prevClose = previousClose
} = {}) {
  let day = null;
  let ticks = [];
  let bars = [];
  let setup = initialSetupState();
  let events = [];
  let alerts = [];
  let walls = null;
  let shadow = null;          // { status: 'OPEN'|'CLOSED', side, entry, stop, target, entryT, exitT?, exit?, points?, result? }
  let watched = null;         // the trade the user logged on the Manual tab
  let firstGo = null;         // today's GO (services/dayDecision.ts FirstGo)
  let lastQuoteAt = 0;
  let missingLadderRun = 0;
  let pulses = [];
  let lastPremarketBody = null;
  let lastEodMd = null;
  let lastPresenceGetAt = -Infinity;
  const raised = new Map();   // alert key -> last raised ms (dedupe)
  const done = new Set();     // daily one-shot checks
  const postedOpens = new Set();
  const postedCloses = new Set();

  const alert = (kind, severity, title, message, key = `${kind}:${title}`, everyMs = 10 * 60_000) => {
    const at = now();
    if (raised.has(key) && at - raised.get(key) < everyMs) return null;
    raised.set(key, at);
    // Alerts belong to market hours (user, 2026-11-27). Outside 09:15-15:30 on a trading day
    // the event is still recorded (journal, agent chat) but marked quiet: no toast, not in the feed.
    const mm = istMinutes(at);
    const quiet = !isTradingDay(at) || mm < COPILOT_TIMES.open || mm > COPILOT_TIMES.close;
    const a = { id: `${at}-${alerts.length}`, at, time: istTimeStr(at), kind, severity, title, message, quiet };
    alerts.push(a);
    if (alerts.length > MAX_ALERTS) alerts = alerts.slice(-MAX_ALERTS);
    try { journal('copilot', { event: 'ALERT', ...a }); } catch { /* journal failure must not stop the watcher */ }
    return a;
  };

  function resetDay(d) {
    day = d;
    ticks = [];
    bars = [];
    setup = initialSetupState();
    events = [];
    alerts = [];
    walls = null;
    shadow = null;
    watched = null;
    firstGo = null;
    lastQuoteAt = 0;
    missingLadderRun = 0;
    pulses = [];
    lastPremarketBody = null;
    lastEodMd = null;
    lastPresenceGetAt = -Infinity;
    raised.clear();
    done.clear();
    postedOpens.clear();
    postedCloses.clear();
    // A restarted server rebuilds the day from its own tick record.
    try {
      const rows = read('ticks', { date: d, limit: 0 })
        .filter(r => Number.isFinite(r.t) && r.spot > 0)
        .sort((a, b) => a.t - b.t);
      for (const r of rows) {
        const tick = { t: r.t, spot: r.spot, oiLadder: r.oiLadder ?? null, ...(Number(r.open) > 0 ? { open: Number(r.open) } : {}), adv: r.adv ?? null, dec: r.dec ?? null, pcr: r.pcr ?? null, sent: r.sent ?? null, callsOI: r.callsOI ?? null, putsOI: r.putsOI ?? null, movers: r.movers ?? null };
        if (acceptTick(tick, ticks[ticks.length - 1])) ticks.push(tick);
      }
      lastQuoteAt = ticks.length ? ticks[ticks.length - 1].t : 0;
      for (const b of toMinuteBars(ticks).slice(0, -1)) completeBar(b, true);
      const copilotRows = read('copilot', { date: d, limit: 0 });
      // A GO adopted from the phone is not in our own ticks: restore it from the journal when it is
      // earlier than (or instead of) the one the replay found (SYNC_PROTOCOL.md rule 1).
      const remoteGo = copilotRows.filter(r => r.event === 'FIRST_GO' && r.source === 'remote' && Number.isFinite(r.go?.barAt))
        .reduce((best, r) => (!best || r.go.barAt < best.barAt ? r.go : best), null);
      if (remoteGo && (!firstGo || remoteGo.barAt < firstGo.barAt)) firstGo = { ...remoteGo, outcome: null };
      // The shadow belongs to today's GO: take the entry/exit for that GO's bar (an adopted GO
      // replaces the local shadow, and both entries are in the journal).
      const shadowRows = copilotRows.filter(r => r.event === 'SHADOW_ENTRY' || r.event === 'SHADOW_EXIT');
      const forGo = r => !firstGo || r.shadow?.entryT === firstGo.barAt;
      const entry = [...shadowRows].reverse().find(r => r.event === 'SHADOW_ENTRY' && forGo(r));
      const exit = [...shadowRows].reverse().find(r => r.event === 'SHADOW_EXIT' && forGo(r));
      if (entry) shadow = { ...entry.shadow, ...(exit ? exit.shadow : {}) };
      syncOutcome();
      for (const r of copilotRows) if (r.event === 'CHECK_DONE') done.add(r.check);
    } catch { /* no journal yet */ }
  }

  function completeBar(bar, replaying = false) {
    bars.push(bar);
    const w = wallsAt(ticks, bar.t + 59_999, bar.c);
    if (w) walls = w;
    if (!w) {
      const p = buildPulse(ticks, bar.t + 59_999);
      if (p) { pulses.push(p); if (pulses.length > 400) pulses = pulses.slice(-400); if (!replaying) { try { journal('copilot', { event: 'PULSE', pulse: p }); } catch { /* ignore */ } } }
      return;
    }
    const m = istMinutes(bar.t);
    for (const ev of stepWallSetup(setup, bar, w, params)) {
      events.push(ev);
      if (events.length > 500) events = events.slice(-500);
      if (replaying) {
        // a restarted server finds the same GO from its tick record (no alerts, no push)
        if (ev.stage === 'CONFIRMED' && ev.plan && !firstGo && goBlockers(goInput(ev, bar, w)).length === 0) firstGo = makeFirstGo(ev.plan, ev.t);
        continue;
      }
      try { journal('copilot', { event: 'SETUP', side: ev.side, stage: ev.stage, wall: ev.wall, spot: ev.spot, note: ev.note, plan: ev.plan ?? null, barAt: ev.t }); } catch { /* ignore */ }
      const label = `${ev.side === 'LONG' ? 'LONG off floor' : 'SHORT off ceiling'} ${ev.wall}`;
      if (ev.stage === 'AT_WALL') alert('setup', 'info', `At wall · ${label}`, ev.note, `at:${ev.side}:${ev.wall}`, 15 * 60_000);
      if (ev.stage === 'TURNING') alert('setup', 'info', `Turning · ${label}`, ev.note, `turn:${ev.side}:${ev.wall}:${ev.t}`);
      if (ev.stage === 'FAILED') alert('setup', 'warn', `Wall failed · ${ev.wall}`, ev.note, `fail:${ev.side}:${ev.wall}`, 15 * 60_000);
      if (ev.stage === 'CONFIRMED' && ev.plan) {
        const p = ev.plan;
        const blockers = firstGo ? null : goBlockers(goInput(ev, bar, w));
        const isGo = blockers !== null && blockers.length === 0;
        alert('setup', isGo ? 'action' : 'info', `${isGo ? 'GO' : 'Setup confirmed'} · ${label}`,
          `entry ~${p.entry} · stop ${p.stop}${p.stopCapped ? ' (30-pt cap)' : ''} · target ${p.target}${p.targetCapped ? ' (wall)' : ''} · room ${p.room ?? '?'}` +
          (firstGo ? ' · not counted: today\'s GO already came' : isGo ? ' · TODAY\'S GO' : ` · not a GO: ${blockers.join(', ')}`),
          `conf:${ev.side}:${ev.t}`, 0);
        if (isGo) {
          firstGo = makeFirstGo(p, ev.t);
          try { journal('copilot', { event: 'FIRST_GO', go: firstGo }); } catch { /* ignore */ }
          if (!shadow) {
            // PAPER shadow = today's GO, mechanically (nothing sent to any broker).
            shadow = { status: 'OPEN', side: p.side, wall: p.wall, entry: p.entry, stop: p.stop, target: p.target, entryT: ev.t, entryTime: istTimeStr(ev.t), timeExitAt: firstGo.timeExitAt };
            try { journal('copilot', { event: 'SHADOW_ENTRY', shadow }); } catch { /* ignore */ }
          }
          postGoEvent(firstGo);
          raiseGoPush(firstGo);
          postGoReport(firstGo, p);
        }
      }
    }
    // bars after the entry bar only (as scorePlan): the confirming bar's own wick is not the trade
    if (shadow?.status === 'OPEN' && !replaying && bar.t > shadow.entryT) stepShadow(bar);
    // One Market Pulse per completed minute (also rebuilt on reload, not journalled twice).
    const p = buildPulse(ticks, bar.t + 59_999);
    if (p) {
      pulses.push(p);
      if (pulses.length > 400) pulses = pulses.slice(-400);
      if (!replaying) { try { journal('copilot', { event: 'PULSE', pulse: p }); } catch { /* ignore */ } }
    }
  }

  /** The day-rule evidence for a confirmation on `bar` (same inputs as scripts/wallEvidenceReplay.ts). */
  function goInput(ev, bar, w) {
    const end = bar.t + 59_999;
    let tk = null;
    for (let i = ticks.length - 1; i >= 0; i--) if (ticks[i].t <= end) { tk = ticks[i]; break; }
    const openTick = [...ticks].reverse().find(x => x.t <= end && Number.isFinite(x.open));
    const open = openTick ? openTick.open : ticks[0]?.spot ?? null;
    const fiveMinCloses = toFiveMinuteBars(bars).filter(f => f.t + 300_000 <= bar.t + 60_000).map(f => f.c);
    return {
      side: ev.side, barAt: ev.t, close: bar.c, open,
      adv: Number.isFinite(tk?.adv) ? tk.adv : null, dec: Number.isFinite(tk?.dec) ? tk.dec : null,
      fiveMinCloses,
      defendedPct: (ev.side === 'LONG' ? w.floorOIChangePct : w.ceilingOIChangePct) ?? null
    };
  }

  function syncOutcome() {
    if (firstGo && shadow?.status === 'CLOSED' && shadow.entryT === firstGo.barAt) {
      firstGo.outcome = { result: shadow.result, points: shadow.points, at: shadow.exitT };
    }
  }

  /** Today's Decision (services/dayDecision.ts). */
  function decision() {
    const t = now();
    const last = ticks[ticks.length - 1];
    syncOutcome();
    return decide({
      now: t,
      tradingDay: isTradingDay(t),
      lastTickAt: last?.t ?? null,
      spot: last?.spot ?? null,
      firstGo,
      ticket: watched ? { loggedAt: watched.loggedAt, side: watched.side, entry: watched.entry ?? null, stop: watched.stop ?? null, target: watched.target ?? null, closed: watched.status === 'CLOSED' } : null
    });
  }

  function stepShadow(bar) {
    const s = shadow;
    const sign = s.side === 'LONG' ? 1 : -1;
    const hitStop = sign > 0 ? bar.l <= s.stop : bar.h >= s.stop;
    const hitTarget = sign > 0 ? bar.h >= s.target : bar.l <= s.target;
    const timeUp = istMinutes(bar.t) >= COPILOT_TIMES.shadowExit || (Number.isFinite(s.timeExitAt) && bar.t + 60_000 >= s.timeExitAt);
    if (!hitStop && !hitTarget && !timeUp) return;
    const exit = hitStop ? s.stop : hitTarget ? s.target : bar.c;
    const result = hitStop ? 'STOP' : hitTarget ? 'TARGET' : 'TIME';
    Object.assign(s, { status: 'CLOSED', exit, exitT: bar.t, exitTime: istTimeStr(bar.t), result, points: Math.round(sign * (exit - s.entry) * 10) / 10 });
    try { journal('copilot', { event: 'SHADOW_EXIT', shadow: s }); } catch { /* ignore */ }
    alert('shadow', 'info', `PAPER shadow closed · ${result}`, `${s.points >= 0 ? '+' : ''}${s.points} pts (${s.entry} → ${exit})`, 'shadow:exit', 0);
    syncOutcome();
  }

  /** One GO push per day across both local detection and remote adoption. */
  function raiseGoPush(go) {
    if (!go || now() > go.validUntil || done.has('push-go')) return;
    done.add('push-go');
    try { journal('copilot', { event: 'CHECK_DONE', check: 'push-go' }); } catch { /* ignore */ }
    const d = decision();
    push('go', d.title, d.lines.slice(0, 3).join('\n'), { urgent: true, ttlSec: Math.max(30, Math.round((go.validUntil - now()) / 1000)) });
  }

  /** Publish locally detected GO once per day (never during tick replay). */
  function postGoEvent(go) {
    if (!go || done.has('sync-go')) return;
    done.add('sync-go');
    try { journal('copilot', { event: 'CHECK_DONE', check: 'sync-go' }); } catch { /* ignore */ }
    Promise.resolve(sync.postEvent('GO', {
      side: go.side, wall: go.wall, entry: go.entry, stop: go.stop, target: go.target, barAt: go.barAt
    })).catch(() => {});
  }

  /**
   * v1.2 `go` report: why today's GO fired and what kills it, posted once a day right after the GO
   * (local or adopted). Deterministic (no model on the alarm path) and never awaited by the GO path.
   */
  function postGoReport(go, plan = null) {
    if (!go || done.has('report-go')) return;
    done.add('report-go');
    try { journal('copilot', { event: 'CHECK_DONE', check: 'report-go' }); } catch { /* ignore */ }
    Promise.resolve().then(() => {
      const body = buildGo({ day, at: now(), go, plan });
      return sync.postReport('go', 'application/json', JSON.stringify(body), day);
    }).catch(() => {});
  }

  /** Apply remote sync events in seq order (SYNC_PROTOCOL.md merge rules). */
  function applyRemote(incoming) {
    if (!Array.isArray(incoming) || !incoming.length) return;
    const d = istDateStr(now());
    if (d !== day) resetDay(d);
    for (const ev of incoming) {
      if (!ev || (ev.day && ev.day !== day)) continue;
      if (ev.type === 'GO') {
        const g = ev.data;
        if (!g || (g.side !== 'LONG' && g.side !== 'SHORT') || !Number.isFinite(g.wall) || !Number.isFinite(g.entry) || !Number.isFinite(g.stop) || !Number.isFinite(g.target) || !Number.isFinite(g.barAt)) continue;
        if (firstGo && g.barAt >= firstGo.barAt) continue;
        firstGo = makeFirstGo({ side: g.side, wall: g.wall, entry: g.entry, stop: g.stop, target: g.target }, g.barAt);
        try { journal('copilot', { event: 'FIRST_GO', go: firstGo, source: 'remote' }); } catch { /* ignore */ }
        // Re-derive the PAPER shadow from the adopted GO over completed bars after barAt.
        shadow = {
          status: 'OPEN',
          side: firstGo.side,
          wall: firstGo.wall,
          entry: firstGo.entry,
          stop: firstGo.stop,
          target: firstGo.target,
          entryT: firstGo.barAt,
          entryTime: istTimeStr(firstGo.barAt),
          timeExitAt: firstGo.timeExitAt
        };
        try { journal('copilot', { event: 'SHADOW_ENTRY', shadow, source: 'remote' }); } catch { /* ignore */ }
        for (const b of bars) {
          if (shadow.status !== 'OPEN') break;
          if (b.t > shadow.entryT) stepShadow(b);
        }
        syncOutcome();
        raiseGoPush(firstGo);
        postGoReport(firstGo);
      } else if (ev.type === 'TRADE_OPEN') {
        const td = ev.data;
        if (!td || (td.side !== 'LONG' && td.side !== 'SHORT') || !Number.isFinite(td.loggedAt)) continue;
        let rows = [];
        try { rows = read('manual', { date: day, limit: 0 }); } catch { /* ignore */ }
        if (!rows.some(r => r.event === 'TICKET' && ticketTime(r) === td.loggedAt)) {
          try {
            journal('manual', {
              event: 'TICKET',
              side: td.side,
              entry: td.entry ?? null,
              stop: td.stop ?? null,
              target: td.target ?? null,
              loggedAt: td.loggedAt,
              source: 'phone'
            });
          } catch { /* ignore */ }
        }
        refreshWatched();
      } else if (ev.type === 'JOURNAL_TRADE') {
        // v1.1: a journal trade saved on the phone becomes a TRADE row in the journal of record
        // (the same fields the Mac's Manual tab writes), once per entry time
        const td = ev.data;
        if (!td || typeof td.entryTime !== 'string') continue;
        let rows = [];
        try { rows = read('manual', { date: day, limit: 0 }); } catch { /* ignore */ }
        if (!rows.some(r => r.event === 'TRADE' && r.entryTime === td.entryTime && r.source === 'phone')) {
          try { journal('manual', { event: 'TRADE', ...td, source: 'phone' }); } catch { /* ignore */ }
        }
      } else if (ev.type === 'TRADE_CLOSE') {
        const td = ev.data;
        if (!td || !Number.isFinite(td.loggedAt) || !Number.isFinite(td.closedAt)) continue;
        let rows = [];
        try { rows = read('manual', { date: day, limit: 0 }); } catch { /* ignore */ }
        if (!rows.some(r => r.event === 'TICKET_CLOSED' && r.ticketAt === td.loggedAt)) {
          try {
            journal('manual', {
              event: 'TICKET_CLOSED',
              ticketAt: td.loggedAt,
              closedAt: td.closedAt,
              source: 'phone'
            });
          } catch { /* ignore */ }
        }
        refreshWatched();
      } else if (ev.type === 'GO_SKIP') {
        // v1.2: the trader tapped Skip on today's GO (phone or iPhone)
        const sk = ev.data;
        if (!sk || (sk.side !== 'LONG' && sk.side !== 'SHORT') || !Number.isFinite(sk.barAt)) continue;
        let rows = [];
        try { rows = read('manual', { date: day, limit: 0 }); } catch { /* ignore */ }
        // Write once per barAt (idempotent, same style as JOURNAL_TRADE)
        if (!rows.some(r => r.event === 'SKIP' && r.barAt === sk.barAt && r.side === sk.side)) {
          try {
            journal('manual', {
              event: 'SKIP',
              side: sk.side,
              barAt: sk.barAt,
              reason: sk.reason ?? null,
              source: ev.device === 'iphone' ? 'iphone' : 'phone'
            });
          } catch { /* ignore */ }
        }
      }
    }
  }

  /** The latest trade plan the user logged on the Manual tab today, if still open. */
  function refreshWatched() {
    let rows = [];
    try { rows = read('manual', { date: day, limit: 0 }); } catch { return; }
    const ticket = [...rows].reverse().find(r => r.event === 'TICKET');
    if (!ticket) { watched = null; return; }
    const tAt = ticketTime(ticket);
    const tradeClose = rows.find(r => r.event === 'TRADE' && r.timestamp > tAt);
    const phoneClose = rows.find(r => r.event === 'TICKET_CLOSED' && r.ticketAt === tAt);
    const closed = Boolean(tradeClose || phoneClose);
    const isPhoneOpen = ticket.source === 'phone';
    const isPhoneClose = !tradeClose && phoneClose?.source === 'phone';

    if (!watched || watched.loggedAt !== tAt) {
      watched = { loggedAt: tAt, side: ticket.side, entry: ticket.entry, stop: ticket.stop, target: ticket.target, status: closed ? 'CLOSED' : 'OPEN', trail: null, targetHit: false };
    } else if (closed) {
      watched.status = 'CLOSED';
    }

    if (!isPhoneOpen && Number.isFinite(tAt) && !postedOpens.has(tAt)) {
      postedOpens.add(tAt);
      Promise.resolve(sync.postEvent('TRADE_OPEN', {
        side: ticket.side,
        entry: Number.isFinite(ticket.entry) ? ticket.entry : null,
        stop: Number.isFinite(ticket.stop) ? ticket.stop : null,
        target: Number.isFinite(ticket.target) ? ticket.target : null,
        loggedAt: tAt
      })).catch(() => {});
    }
    if (closed && !isPhoneClose && Number.isFinite(tAt) && !postedCloses.has(tAt)) {
      postedCloses.add(tAt);
      const closedAt = tradeClose?.timestamp ?? phoneClose?.closedAt ?? now();
      Promise.resolve(sync.postEvent('TRADE_CLOSE', { loggedAt: tAt, closedAt })).catch(() => {});
    }
  }

  function watchTrade(spot) {
    if (!watched || watched.status !== 'OPEN' || !Number.isFinite(spot)) return;
    const w = watched;
    const sign = w.side === 'LONG' ? 1 : -1;
    if (Number.isFinite(w.stop) && sign * (spot - w.stop) <= 0) {
      if (alert('trade', 'action', 'Your stop level is hit', `Nifty ${spot} through your stop ${w.stop}. Your rule: exit without arguing.`, `stop:${w.loggedAt}`, 3 * 60_000)) {
        push('trade', 'STOP HIT · exit now', `Nifty ${spot} through your stop ${w.stop}. Exit without arguing.`, { urgent: true });
      }
    }
    if (Number.isFinite(w.target) && sign * (spot - w.target) >= 0 && !w.targetHit) {
      w.targetHit = true;
      alert('trade', 'action', 'Target reached', `Nifty ${spot} at your target ${w.target}. Exit, or trail from here.`, `target:${w.loggedAt}`, 0);
      push('trade', 'TARGET reached', `Nifty ${spot} at your target ${w.target}. Exit, or trail from here.`, { urgent: true });
    }
    if (w.targetHit) {
      w.trail = trailLevel(w.side, bars, w.trail);
      if (w.trail !== null && sign * (spot - w.trail) <= 0) {
        if (alert('trade', 'action', 'Trail hit', `Nifty ${spot} through the trail ${w.trail} (last 1-min ${w.side === 'LONG' ? 'low − 5' : 'high + 5'}).`, `trail:${w.loggedAt}`, 3 * 60_000)) {
          push('trade', 'TRAIL hit · exit now', `Nifty ${spot} through the trail ${w.trail}.`, { urgent: true });
        }
      }
    }
    const exitAt = (firstGo && w.side === firstGo.side && w.loggedAt >= firstGo.barAt ? firstGo.timeExitAt : w.loggedAt + TIME_EXIT_MS);
    if (now() >= exitAt && !w.timeExitSent) {
      w.timeExitSent = true;
      alert('trade', 'action', 'Time exit', `60 minutes are up and neither stop nor target was hit. Exit at market.`, `timeexit:${w.loggedAt}`, 0);
      push('trade', 'TIME EXIT · exit now', '60 minutes are up. Exit at market, then save the trade.', { urgent: true });
    }
  }

  function dataChecks(snapshot, t) {
    const m = istMinutes(t);
    if (m < hhmm(9, 0) || m > COPILOT_TIMES.close) return;
    const age = snapshot?.market?.quoteAgeSec;
    if (Number.isFinite(age) && age > 60) alert('data', 'warn', 'Price is stale', `Last quote ${age}s old. Check the app tab and the Paytm token.`, 'stale', 5 * 60_000);
    const cad = cadenceSec(ticks);
    // Compare against the tab's own refresh setting (10/20/30 s); older tabs do not send it.
    const settingSec = Number.isFinite(snapshot?.market?.refreshMs) && snapshot.market.refreshMs > 0 ? Math.round(snapshot.market.refreshMs / 1000) : 30;
    const cycleSec = Number.isFinite(snapshot?.health?.cycleMs) ? Math.round(snapshot.health.cycleMs / 100) / 10 : null;
    if (ticks.length >= 7 && cad !== null && cad > Math.max(15, settingSec * 1.5)) {
      alert('data', 'warn', 'Refresh is slow', `Prices arrive every ~${cad}s (setting is ${settingSec}s${cycleSec !== null ? `, last fetch cycle took ${cycleSec}s` : ''}).`, 'cadence', 10 * 60_000);
    }
    if (missingLadderRun >= 3) alert('data', 'warn', 'OI ladder missing', 'The last snapshots carry no per-strike OI; walls cannot be read.', 'ladder', 10 * 60_000);
  }

  /** Called with every snapshot the app posts. */
  function onState(snapshot) {
    const t = now();
    const d = istDateStr(t);
    if (d !== day) resetDay(d);
    if (!isTradingDay(t)) return;
    const mk = snapshot?.market ?? {};
    const quoteAt = Number(mk.quoteAt);
    const spot = Number(mk.spot);
    const pi = mk.pulse && typeof mk.pulse === 'object' ? mk.pulse : null;
    const candidate = {
      t: quoteAt, spot, oiLadder: typeof mk.oiLadder === 'string' && mk.oiLadder ? mk.oiLadder : null,
      ...(Number(mk.dayOpen) > 0 ? { open: Number(mk.dayOpen) } : {}),
      ...(pi ? { adv: pi.adv ?? null, dec: pi.dec ?? null, pcr: pi.pcr ?? null, sent: pi.sent ?? null, callsOI: pi.callsOI ?? null, putsOI: pi.putsOI ?? null, movers: Array.isArray(pi.movers) ? pi.movers.slice(0, 20) : null } : {})
    };
    if (Number.isFinite(quoteAt) && quoteAt > lastQuoteAt && istDateStr(quoteAt) === d && acceptTick(candidate, ticks[ticks.length - 1])) {
      lastQuoteAt = quoteAt;
      const tick = candidate;
      missingLadderRun = tick.oiLadder ? 0 : missingLadderRun + 1;
      const prev = ticks[ticks.length - 1];
      ticks.push(tick);
      try { journal('ticks', tick); } catch { /* ignore */ }
      if (tick.oiLadder && istMinutes(t) >= hhmm(9, 14) && istMinutes(t) < GO_UNTIL_MIN && !done.has('push-live')) {
        done.add('push-live');
        try { journal('copilot', { event: 'CHECK_DONE', check: 'push-live' }); } catch { /* ignore */ }
        push('live', 'System live ✅ watching', `Nifty ${Math.round(tick.spot)}. If no GO alert comes, there is no trade today. No "System live" message by 09:20 = SKIP the day.`, { ttlSec: 1800 });
      }
      if (prev && minuteOf(prev.t) !== minuteOf(tick.t)) {
        const all = toMinuteBars(ticks);
        const finished = all.filter(b => b.t > (bars[bars.length - 1]?.t ?? 0) && b.t < minuteOf(tick.t));
        finished.forEach(b => completeBar(b));
      }
    }
    refreshWatched();
    if (istMinutes(t) >= SESSION_FROM && istMinutes(t) <= SESSION_TO && ticks.length && Math.abs(spot - ticks[ticks.length - 1].spot) / ticks[ticks.length - 1].spot <= MAX_TICK_JUMP) watchTrade(spot);
    dataChecks(snapshot, t);
  }

  /** Once-a-day checks; `ctx` gives the morning data the copilot cannot see itself. */
  async function tickClock({ state, premarketRows, preflight, chartsToday, repullCharts, journalRecord } = {}) {
    const t = now();
    const d = istDateStr(t);
    if (d !== day) resetDay(d);
    if (!isTradingDay(t)) return;
    const m = istMinutes(t);
    const once = async (name, fn) => {
      if (done.has(name)) return;
      done.add(name);
      try { journal('copilot', { event: 'CHECK_DONE', check: name }); } catch { /* ignore */ }
      await fn();
    };
    if (m >= COPILOT_TIMES.morningFrom && m < COPILOT_TIMES.open && preflight) {
      await once('preflight', async () => {
        const r = await preflight();
        const failed = (r?.checks || []).filter(c => !c.ok);
        alert('morning', failed.some(c => c.critical) ? 'action' : failed.length ? 'warn' : 'info',
          failed.length ? `Pre-flight: ${failed.length} problem(s)` : 'Pre-flight passed',
          failed.length ? failed.map(c => `${c.label}: ${c.detail}`).join(' · ') : 'Server, token, expiry, lot size, sidecar all OK.', 'preflight', 0);
      });
    }
    // Self-heal: no chart set by 08:55 -> one guarded pull through the sidecar (the OTP/token stays the user's).
    if (m >= hhmm(8, 55) && m < COPILOT_TIMES.open && chartsToday && repullCharts) {
      await once('charts', async () => {
        const have = chartsToday();
        if (have >= 4) { alert('morning', 'info', 'Charts present', `${have} chart file(s) pulled today.`, 'charts', 0); return; }
        const r = await repullCharts();
        const ok = r && !r.error && r.ok;
        alert('morning', ok ? 'info' : 'action', ok ? 'Charts re-pulled' : 'Chart pull failed',
          ok ? `Only ${have} chart file(s) found by 08:55, so I pulled them: ${r.accepted} accepted. Open PreMkt and generate the decision.`
             : `Only ${have} chart file(s) by 08:55 and the automatic pull failed (${r?.error ?? 'unknown'}). Pull them from PreMkt.`, 'charts', 0);
      });
    }
    if (m >= COPILOT_TIMES.feedCheck && m < COPILOT_TIMES.close) {
      await once('feed', async () => {
        const recent = ticks.filter(x => t - x.t < 5 * 60_000);
        const cad = cadenceSec(recent);
        const ladders = recent.filter(x => x.oiLadder).length;
        const problems = [];
        if (!recent.length) problems.push('no prices in the last 5 min (is the app tab open with a fresh token?)');
        if (cad !== null && cad > 45) problems.push(`refresh every ~${cad}s, not 30s`);
        if (recent.length && !ladders) problems.push('no OI ladder in the snapshots');
        if (state && (state.stale || !state.snapshot)) problems.push('the app tab is not reporting');
        alert('morning', problems.length ? 'action' : 'info', problems.length ? 'Live feed NOT healthy' : 'Live feed healthy',
          problems.length ? problems.join(' · ') : `${recent.length} ticks in 5 min, every ~${cad ?? '?'}s, OI ladder present.`, 'feed', 0);
      });
    }
    if (m >= COPILOT_TIMES.zoneCheck && m < COPILOT_TIMES.close && premarketRows) {
      await once('zone', async () => {
        const plan = [...premarketRows].reverse().find(r => Number.isFinite(r.expectedSupport));
        if (!plan) { alert('morning', 'action', 'No pre-market plan today', 'Open PreMkt and generate the decision.', 'zone', 0); return; }
        const width = plan.expectedResistance - plan.expectedSupport;
        const issues = [];
        if (width < 50) issues.push(`zone ${plan.expectedSupport}–${plan.expectedResistance} is only ${width} pts`);
        if (Array.isArray(plan.chartsRead) && !plan.chartsRead.includes('OI_SNAPSHOT')) issues.push('the Sensibull OI chart was not read');
        if (Number.isFinite(plan.chartCoverage) && plan.chartCoverage < 4) issues.push(`${plan.chartCoverage}/4 charts readable`);
        if (plan.provisional) issues.push('the latest plan is still provisional (charts only)');
        if (walls && (plan.expectedSupport < walls.floor - 60 || plan.expectedResistance > walls.ceiling + 60)) {
          issues.push(`live walls ${walls.floor}/${walls.ceiling} differ from the plan`);
        }
        alert('morning', issues.length ? 'warn' : 'info', issues.length ? 'Pre-market plan needs a look' : 'Pre-market plan looks sane',
          issues.length ? issues.join(' · ') : `zone ${plan.expectedSupport}–${plan.expectedResistance} (${width} pts), ${plan.headline ?? ''}`, 'zone', 0);
      });
    }
    // phone: the GO window closed with no trade logged; data stopped while the day is still open
    if (firstGo && t > firstGo.validUntil && !watched) {
      await once('push-expired', async () => {
        push('expired', 'GO window closed · no trade today', `Today's GO (${firstGo.side} off ${firstGo.wall}) expired at ${istTimeStr(firstGo.validUntil).slice(0, 5)}. Skipping it is following the plan.`, { ttlSec: 3600 });
      });
    }
    if (!firstGo && !watched && m >= hhmm(9, 15) && m <= GO_UNTIL_MIN) {
      const last = ticks[ticks.length - 1];
      const ageMs = last ? t - last.t : Infinity;
      if (ageMs > 2 * 60_000 && (last || m >= hhmm(9, 20))) {
        const a = alert('data', 'action', 'Feed stopped', last ? `No price for ${Math.round(ageMs / 60_000)} min. No GO can be seen until the app tab is live again.` : 'No prices since the open. Open the app tab and check the token.', 'push:feed', 15 * 60_000);
        if (a) push('feed', 'Feed stopped · no alerts possible', a.message, { ttlSec: 900 });
      }
    }
    if (m >= COPILOT_TIMES.eod) {
      await once('eod', async () => {
        const path = writeEod();
        alert('eod', 'info', 'End-of-day report written', path, 'eod', 0);
        if (lastEodMd) {
          await Promise.resolve(sync.postReport('eod', 'text/markdown', lastEodMd, d)).catch(() => {});
        }
      });
    }
    // --- v1.2 agent reports (SYNC_PROTOCOL.md): best-effort, a failure never touches the watcher ---
    const postAgentReport = (name, body) => Promise.resolve(sync.postReport(name, 'application/json', JSON.stringify(body), d)).catch(() => false);
    const rowsOf = (stream, date) => { try { return readDay(stream, date) || []; } catch { return []; } };
    if (m >= COPILOT_TIMES.brief && m < COPILOT_TIMES.close) {
      // wait for the morning plan (the autopilot starts 08:45) until 09:10, then brief without it
      const plan = premarketRows ? [...premarketRows].reverse().find(r => Number.isFinite(r?.expectedSupport)) ?? null : null;
      if (plan || m >= hhmm(9, 10)) {
        await once('report-brief', async () => {
          const body = await buildBrief({ day: d, at: t, plan, prevClose: prevClose(d), word });
          await postAgentReport('brief', body);
        });
      }
    }
    if (m >= COPILOT_TIMES.eod) {
      await once('report-review', async () => {
        const review = await buildReview({ day: d, at: t, go: firstGo, manualRows: rowsOf('manual', d), copilotRows: rowsOf('copilot', d), word });
        await postAgentReport('review', review);
        const sessions = recordedDays(d).slice(-60).map(day => ({ day, copilotRows: rowsOf('copilot', day), manualRows: rowsOf('manual', day) }));
        await postAgentReport('paper', buildPaper({ day: d, at: t, sessions }));
      });
      if (lastTradingDayOfWeek(d, isTradingDay)) {
        await once('report-health', async () => {
          // replaying every recorded day takes seconds: run it after the clock returns
          setTimeout(() => {
            Promise.resolve(replay()).then(r => {
              if (!r) return null;
              return postAgentReport('health', buildHealth({ day: d, at: now(), dayTicks: r.dayTicks, holidays: nseHolidays(), firstGos: r.firstGos, replayDays: r.replayDays }));
            }).catch(err => console.warn('[Ops] health report:', err.message));
          }, 0)?.unref?.();
        });
      }
    }
    // --- Device sync (best-effort, never blocks the watcher) ---
    if (m >= COPILOT_TIMES.morningFrom && premarketRows) {
      const plan = [...premarketRows].reverse().find(r => Number.isFinite(r?.expectedSupport));
      if (plan) {
        const body = JSON.stringify(plan);
        if (body !== lastPremarketBody) {
          const ok = await Promise.resolve(sync.postReport('premarket', 'application/json', body, d)).catch(() => false);
          if (ok !== false) lastPremarketBody = body;
        }
      }
    }
    if (m >= SESSION_FROM && m <= hhmm(15, 36)) {
      const last = ticks[ticks.length - 1];
      const live = Boolean(last && t - last.t <= 90_000);
      const dec = decision();
      await Promise.resolve(sync.postPresence({
        device: 'mac',
        at: t,
        feed: { live, lastTickAt: last?.t ?? null, ticks: ticks.length },
        decision: dec ? { state: dec.state, title: dec.title } : null,
        app: 'mac-web'
      })).catch(() => {});
      const incoming = await Promise.resolve(sync.pollEvents()).catch(() => []);
      if (Array.isArray(incoming) && incoming.length) applyRemote(incoming);
      if (t - lastPresenceGetAt >= 2 * 60_000) {
        lastPresenceGetAt = t;
        await Promise.resolve(sync.getPresence()).catch(() => null);
      }
    }
    if (m >= COPILOT_TIMES.eod && journalRecord) {
      await once('sync-journal', async () => {
        const trades = (await Promise.resolve(journalRecord()).catch(() => null)) || [];
        await Promise.resolve(sync.postReport('journal', 'application/json', JSON.stringify(trades), d)).catch(() => {});
      });
    }
    // each phone's own tick record (Android → ticks-phone.jsonl, iPhone → ticks-iphone.jsonl)
    for (const device of ['phone', 'iphone']) {
      const check = device === 'phone' ? 'sync-phone-ticks' : 'sync-iphone-ticks';
      if (m < hhmm(15, 45) || done.has(check)) continue;
      const res = await Promise.resolve(sync.getTicks(d, device)).catch(() => null);
      if (res && res.encoding === 'gzip-base64' && typeof res.body === 'string') {
        try {
          const jsonl = gunzipSync(Buffer.from(res.body, 'base64')).toString('utf8');
          writeFile(`ticks-${device}.jsonl`, jsonl, d);
          done.add(check);
          try { journal('copilot', { event: 'CHECK_DONE', check }); } catch { /* ignore */ }
        } catch { /* retry on next tickClock if corrupt */ }
      }
    }
  }

  /** Replays the day's confirmed setups (every one) for the EOD report. */
  function replayDay() {
    const st = initialSetupState();
    const out = [];
    const dayBars = toMinuteBars(ticks);
    for (const b of dayBars) {
      const w = wallsAt(ticks, b.t + 59_999, b.c);
      if (!w) continue;
      for (const ev of stepWallSetup(st, b, w, params)) {
        const mm = istMinutes(ev.t);
        if (ev.stage === 'CONFIRMED' && ev.plan && mm >= COPILOT_TIMES.signalFrom && mm <= COPILOT_TIMES.signalUntil) {
          out.push({ ev, out: scorePlan(ev.plan, ev.t, dayBars) });
        }
      }
    }
    return out;
  }

  function writeEod() {
    const manual = (() => { try { return read('manual', { date: day, limit: 0 }); } catch { return []; } })();
    // a re-save of the same trade replaces the earlier one
    const trades = [...new Map(manual.filter(r => r.event === 'TRADE').map(r => [r.entryTime, r])).values()];
    const tickets = manual.filter(r => r.event === 'TICKET');
    const replay = replayDay();
    const failures = events.filter(e => e.stage === 'FAILED');
    const sum = list => Math.round(list.reduce((a, s) => a + s.out.points, 0) * 10) / 10;
    const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
    const dayBars = toMinuteBars(ticks);
    const hi = dayBars.length ? Math.max(...dayBars.map(b => b.h)) : null;
    const lo = dayBars.length ? Math.min(...dayBars.map(b => b.l)) : null;
    const dataAlerts = alerts.filter(a => a.kind === 'data' || a.kind === 'morning');
    const lines = [
      `# Co-pilot end of day — ${day}`,
      '',
      `Written ${istTimeStr(now())} IST by Nifty50Ops. Facts from ticks.jsonl (${ticks.length} ticks), manual.jsonl and copilot.jsonl. No predictions, no parameter changes.`,
      '',
      '## Market',
      `- Range ${lo ?? '?'} – ${hi ?? '?'} (${hi && lo ? Math.round(hi - lo) : '?'} pts), ${ticks.filter(t => t.oiLadder).length}/${ticks.length} ticks with an OI ladder, median refresh ${cadenceSec(ticks, ticks.length) ?? '?'}s.`,
      `- 5-minute trend at the close: ${fiveMinuteTrend(toFiveMinuteBars(dayBars).slice(0, -1))}.`,
      '',
      '## Your trades (Manual tab)',
      ...(trades.length
        ? trades.map(r => `- ${r.view ?? '?'} ${r.strike ?? ''} ${r.optionType ?? ''} ${r.entryTime}→${r.exitTime} · ₹${r.gross} gross${r.charges ? `, net ₹${Math.round((r.gross - r.charges) * 100) / 100}` : ''} · Nifty ${r.excursion?.spotIn ?? '?'}→${r.excursion?.spotOut ?? '?'} · best ${r.excursion?.mfe ?? '?'} / worst ${r.excursion?.mae ?? '?'} pts · feelings ${JSON.stringify(r.feelings ?? {})}${r.setup ? ` · setup: ${r.setup}` : ''}${r.stop ? ` · stop ${r.stop}` : ''}${r.exitDriver ? ` · exit: ${r.exitDriver}${r.exitNote ? ` (${r.exitNote})` : ''}` : ''}${r.lesson ? ` · lesson: ${r.lesson}` : ''}`)
        : [`- none saved${tickets.length ? ` (${tickets.length} ticket(s) logged: paste the Kite lines in the Manual tab to complete them)` : ''}`]),
      '',
      '## PAPER shadow (today\'s GO, mechanical: day rule, target/stop, 60-min exit)',
      shadow
        ? `- ${shadow.side} ${shadow.entryTime} entry ${shadow.entry}, stop ${shadow.stop}, target ${shadow.target} → ${shadow.status === 'CLOSED' ? `${shadow.result} ${shadow.points >= 0 ? '+' : ''}${shadow.points} pts at ${shadow.exitTime}` : 'still open at report time'}`
        : '- no qualifying setup today',
      '',
      '## Every confirmed setup (replay, spot points, stop before target)',
      replay.length
        ? `- ${replay.length} signals · win ${pct(replay.filter(s => s.out.points > 0).length, replay.length)}% · net ${sum(replay)} pts · defended walls ${sum(replay.filter(s => s.ev.plan.wallDefended === true))} pts · undefended ${sum(replay.filter(s => s.ev.plan.wallDefended === false))} pts`
        : '- none',
      ...replay.slice(0, 20).map(s => `  - ${istTimeStr(s.ev.t).slice(0, 5)} ${s.ev.side} wall ${s.ev.plan.wall} entry ${s.ev.plan.entry} → ${s.out.result} ${s.out.points >= 0 ? '+' : ''}${s.out.points}${s.ev.plan.roomOk ? '' : ' (room<30)'}${s.ev.plan.wallDefended === false ? ' (undefended)' : ''}`),
      '',
      '## Walls that failed',
      failures.length ? failures.map(f => `- ${istTimeStr(f.t).slice(0, 5)} ${f.wall} (${f.side}) · ${f.note}`).join('\n') : '- none',
      '',
      '## Data and morning checks',
      dataAlerts.length ? dataAlerts.map(a => `- ${a.time} ${a.title}: ${a.message}`).join('\n') : '- no data alerts',
      '',
      '_One day is not evidence. The 6-day replay of 2026-11-27 showed no mechanical edge (49% win, −297 pts); keep judging the system on many days._',
      ''
    ];
    const md = lines.join('\n');
    lastEodMd = md;
    return writeFile('copilot-eod.md', md, day);
  }

  function status() {
    const t = now();
    const last = ticks[ticks.length - 1];
    const lastEvent = side => [...events].reverse().find(e => e.side === side) ?? null;
    return {
      asOf: t,
      day,
      spot: last?.spot ?? null,
      lastTickAgeSec: last ? Math.round((t - last.t) / 1000) : null,
      cadenceSec: cadenceSec(ticks),
      ladder: Boolean(last?.oiLadder),
      walls,
      stages: {
        long: { stage: setup.long.stage, wall: setup.long.wall, last: lastEvent('LONG') },
        short: { stage: setup.short.stage, wall: setup.short.wall, last: lastEvent('SHORT') }
      },
      trend5m: fiveMinuteTrend(toFiveMinuteBars(bars).slice(0, -1)),
      events: events.slice(-40),
      alerts: alerts.slice(-60),
      shadow,
      watched,
      decision: decision(),
      ticksToday: ticks.length,
      checksDone: [...done],
      pulse: pulses[pulses.length - 1] ?? null,
      pulses: pulses.slice(-30),
      sync: sync.status()
    };
  }

  /** Notifications from the agent and daemon (preflight, watchdog, debrief) shown in the app. */
  function inbox(title, message) {
    const d = istDateStr(now());
    if (d !== day) resetDay(d);
    return alert('ops', /🚨|FAILED|NOT/.test(title) ? 'action' : 'info', String(title).slice(0, 80), String(message).slice(0, 600), `ops:${title}:${message}`, 60_000);
  }

  /** Today's ticks (oldest first) for the Manual tab's wall machine: every reading, not one per minute. */
  function tickList(since = 0) {
    const d = istDateStr(now());
    if (d !== day) return { day: d, ticks: [] };
    return { day, ticks: ticks.filter(x => x.t > since).map(x => ({ t: x.t, spot: x.spot, oiLadder: x.oiLadder ?? null })) };
  }

  return { onState, tickClock, status, decision, tickList, writeEod, inbox, applyRemote, _internals: { get ticks() { return ticks; } } };
}

/** Where the server's co-pilot sends phone-worthy moments (ops/routes.mjs wires ops/remote.mjs). */
let pushSink = () => {};
export function setCopilotPush(fn) { pushSink = typeof fn === 'function' ? fn : () => {}; }

/** Where the server's co-pilot syncs facts with the phone (ops/routes.mjs wires ops/sync.mjs). */
let syncSink = NOOP_SYNC;
export function setCopilotSync(s) { syncSink = s && typeof s.postEvent === 'function' ? s : NOOP_SYNC; }
const syncProxy = {
  postEvent: (...a) => syncSink.postEvent(...a),
  pollEvents: (...a) => syncSink.pollEvents(...a),
  postPresence: (...a) => syncSink.postPresence(...a),
  getPresence: (...a) => syncSink.getPresence(...a),
  postReport: (...a) => syncSink.postReport(...a),
  getTicks: (...a) => syncSink.getTicks(...a),
  status: () => syncSink.status()
};

/** The server process's single co-pilot. */
/** How the server's co-pilot rewords report texts (ops/routes.mjs wires the model; null = deterministic). */
let wordSink = null;
export function setCopilotWord(fn) { wordSink = typeof fn === 'function' ? fn : null; }

export const copilot = createCopilot({
  push: (...args) => { try { pushSink(...args); } catch (err) { console.warn('[Ops] push:', err.message); } },
  sync: syncProxy,
  word: (...a) => (wordSink ? wordSink(...a) : Promise.resolve(a[2]))
});
