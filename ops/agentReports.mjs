/**
 * AGENT REPORTS — pure builders for v1.2 autonomous agent.
 * No side effects. Each report validated with numbersAllowed guard.
 *
 * Reports:
 *   - brief (08:55): 3 short lines (day context, prev close/gap, key walls)
 *   - go (within 30s of first GO): why this GO fired, killers
 *   - review (15:40): today's journal vs the plan, trader's discipline
 *   - paper (15:40): per session (newest first, ≤60): go, result, you
 *   - health (weekly): hygiene, replay stats, drift alarm, suggestions
 */

import { readJsonl } from './journal.mjs';
import { istDateStr, isTradingDay } from './time.mjs';
import { readdirSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** Normalize text numbers for comparison with facts: 25,400 / 25400 / 25400.0 → 25400 */
export function normalizeNum(text) {
  return String(text).replace(/,/g, '').replace(/\.0+$/, '');
}

/** Guard: every number in model-worded text must appear in facts. */
export function numbersAllowed(text, facts) {
  if (text === null || text === undefined) return false;
  if (!text || !facts) return true; // empty text or no facts to check against is OK
  const numPattern = /\b(\d{1,10}(?:,\d{3})*(?:\.\d{1,2})?)\b/g;
  const inText = new Set();
  let m;
  while ((m = numPattern.exec(text)) !== null) {
    inText.add(normalizeNum(m[1]));
  }
  if (inText.size === 0) return true;
  const flatFacts = JSON.stringify(facts);
  for (const num of inText) {
    if (!flatFacts.includes(num)) {
      return false;
    }
  }
  return true;
}

/** Build brief report facts (day context, prev close, gap, key walls). */
export function buildBriefFacts(premarket, ticks, walls) {
  const facts = {
    date: premarket?.date || null,
    prevClose: premarket?.prevClose ?? null,
    openSpot: ticks?.[0]?.spot ?? null,
    gap: null,
    gapPct: null,
    keyFloor: walls?.floor ?? null,
    keyCeiling: walls?.ceiling ?? null
  };
  if (facts.prevClose && facts.openSpot) {
    facts.gap = Math.round((facts.openSpot - facts.prevClose) * 10) / 10;
    facts.gapPct = Math.round((facts.gap / facts.prevClose) * 10000) / 100;
  }
  return facts;
}

/** Build brief report (3 short lines). */
export function briefReport(facts) {
  if (!facts) return { lines: [], facts: {} };
  const lines = [];
  if (facts.date) lines.push(`Today: ${facts.date}`);
  if (facts.prevClose && facts.openSpot) {
    const gapText = facts.gap >= 0 ? `↑ ${facts.gap}` : `↓ ${Math.abs(facts.gap)}`;
    lines.push(`Close ${facts.prevClose} → Open ${facts.openSpot} ${gapText} (${facts.gapPct}%)`);
  } else if (facts.openSpot) {
    lines.push(`Open: ${facts.openSpot}`);
  }
  if (facts.keyFloor || facts.keyCeiling) {
    const walls = [];
    if (facts.keyFloor) walls.push(`floor ${facts.keyFloor}`);
    if (facts.keyCeiling) walls.push(`ceiling ${facts.keyCeiling}`);
    lines.push(`Key walls: ${walls.join(', ')}`);
  }
  return {
    lines: lines.slice(0, 3),
    facts
  };
}

/** Build GO report facts (why it fired, confirmations from engine). */
export function buildGoFacts(go, snapshot) {
  if (!go) return {};
  const side = go.side || 'UNKNOWN';
  const facts = {
    side,
    barAt: go.barAt,
    wall: go.wall ?? null,
    entry: go.entry ?? null,
    stop: go.stop ?? null,
    target: go.target ?? null,
    room: go.room ?? null,
    validUntil: go.validUntil ?? null,
    chaseLimit: go.chaseLimit ?? null,
    timeExit: go.timeExitAt ?? null,
    confirmations: []
  };
  if (snapshot) {
    if (snapshot.wallDefended) facts.confirmations.push('wall defended');
    if (snapshot.roomOk) facts.confirmations.push('room ok');
    if (snapshot.breadth !== null) facts.confirmations.push(`breadth ${snapshot.breadth}`);
  }
  return facts;
}

/** Build GO report (why it fired and killers). */
export function goReport(go, snapshot) {
  if (!go) return { day: null, at: null, barAt: null, side: null, why: '', killers: [], facts: {}, worded: 'fallback' };
  const facts = buildGoFacts(go, snapshot);
  const confirmations = facts.confirmations || [];
  const why = confirmations.length > 0
    ? `${go.side} at ${go.wall} with ${confirmations.join(', ')}`
    : `${go.side} at ${go.wall}`;
  const killers = [];
  if (Number.isFinite(go.stop)) killers.push(`stop: ${go.stop}`);
  if (Number.isFinite(go.chaseLimit)) killers.push(`chase limit ±${go.chaseLimit}`);
  if (Number.isFinite(go.validUntil)) killers.push(`window closes in 3 min`);
  if (Number.isFinite(go.timeExitAt)) killers.push(`time exit after 60 min`);
  return {
    day: facts.date || null,
    at: Date.now(),
    barAt: go.barAt,
    side: go.side,
    why,
    killers,
    facts,
    worded: 'fallback'
  };
}

/** Build review facts (manual.jsonl today + plan vs reality). */
export function buildReviewFacts(day, manualRows, firstGo, shadow) {
  const facts = {
    date: day,
    planGo: firstGo ? { side: firstGo.side, wall: firstGo.wall, entry: firstGo.entry, stop: firstGo.stop, target: firstGo.target } : null,
    planDuration: firstGo ? Math.round((firstGo.validUntil - firstGo.barAt) / 1000 / 60) : null,
    shadowResult: shadow?.result || null,
    shadowPts: shadow?.points ?? null,
    tickets: 0,
    trades: 0,
    skips: 0,
    rulesPassed: 0,
    rulesFailed: 0
  };
  for (const row of manualRows) {
    if (row.event === 'TICKET') facts.tickets++;
    if (row.event === 'TRADE') facts.trades++;
    if (row.event === 'SKIP') facts.skips++;
  }
  return facts;
}

/** Build review report (today's journal vs plan). */
export function reviewReport(day, manualRows, firstGo, shadow) {
  const facts = buildReviewFacts(day, manualRows, firstGo, shadow);
  const rulesKept = [];
  const rulesBroken = [];
  if (firstGo) {
    const actedWithin3min = manualRows.some(r => r.event === 'TICKET' && r.timestamp - firstGo.barAt <= 3 * 60_000);
    if (actedWithin3min) rulesKept.push('acted within 3 min of GO');
    else rulesBroken.push('missed GO window');
    const oneTradeOnly = facts.trades <= 1;
    if (oneTradeOnly) rulesKept.push('one trade or none');
    else rulesBroken.push(`more than one trade (${facts.trades})`);
  }
  if (facts.skips > 0) rulesKept.push(`${facts.skips} skip${facts.skips > 1 ? 's' : ''} (discipline)`);
  const you = {
    acted: facts.tickets > 0 || facts.trades > 0,
    skipped: facts.skips > 0,
    trades: facts.trades,
    rulesPassed: rulesKept.length,
    rulesFailed: rulesBroken.length
  };
  const text = rulesKept.length > 0 ? rulesKept.join('; ') : (rulesBroken.length > 0 ? rulesBroken.join('; ') : 'No GO today');
  return {
    day,
    at: Date.now(),
    text,
    rulesKept,
    rulesBroken,
    paper: shadow ? { result: shadow.result, pts: shadow.points } : null,
    you,
    facts,
    worded: 'fallback'
  };
}

/** Build paper report (per session, newest first ≤60). */
export function paperReport(sessions) {
  if (!Array.isArray(sessions)) sessions = [];
  return {
    at: Date.now(),
    sessions: sessions.map(s => ({
      day: s.day,
      go: s.firstGo ? { side: s.firstGo.side, barAt: s.firstGo.barAt, entry: s.firstGo.entry, stop: s.firstGo.stop, target: s.firstGo.target } : null,
      result: s.shadow?.result || null,
      pts: s.shadow?.points ?? null,
      you: s.you || 'NONE'
    })).slice(0, 60)
  };
}

/** Check for missing trading days (weekdays not in NSE holidays, between first and last recorded day). */
function checkMissingTradingDays(dayDirs) {
  if (dayDirs.length < 2) return [];
  const days = dayDirs.sort();
  const issues = [];
  const nseHolidays = new Set([
    '2026-01-26', '2026-03-10', '2026-03-29', '2026-03-30', '2026-04-02', '2026-04-10',
    '2026-05-15', '2026-05-26', '2026-07-17', '2026-08-15', '2026-08-27', '2026-09-16',
    '2026-10-02', '2026-10-05', '2026-10-19', '2026-11-14', '2026-11-16', '2026-12-25'
  ]);
  const first = new Date(days[0] + 'T00:00:00Z');
  const last = new Date(days[days.length - 1] + 'T00:00:00Z');
  const hasDay = new Set(days);
  for (let d = new Date(first); d <= last; d.setUTCDate(d.getUTCDate() + 1)) {
    const dow = d.getUTCDay();
    if (dow === 0 || dow === 6) continue; // skip weekends
    const dateStr = d.toISOString().slice(0, 10);
    if (nseHolidays.has(dateStr) || hasDay.has(dateStr)) continue;
    issues.push(`missing ${dateStr}`);
  }
  return issues;
}

/** Check for feed gaps > 5 min inside 09:15–15:30. */
function checkFeedGaps(ticks) {
  const issues = [];
  if (!ticks || ticks.length < 2) return issues;
  for (let i = 1; i < ticks.length; i++) {
    const prev = ticks[i - 1];
    const curr = ticks[i];
    const gapMs = curr.t - prev.t;
    if (gapMs > 5 * 60_000) {
      const prevHm = new Date(prev.t).toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' });
      const currHm = new Date(curr.t).toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' });
      if (prevHm >= '09:15' && currHm <= '15:30') {
        const gapMin = Math.round(gapMs / 60_000);
        issues.push(`gap ${gapMin} min at ${currHm}`);
      }
    }
  }
  return issues;
}

/** Check for OI ladder anomalies (strike list capped, far fewer strikes than median, OI unchanged > 15 min). */
function checkOiAnomalies(ticks) {
  const issues = [];
  if (!ticks || ticks.length < 2) return issues;
  const withLadder = ticks.filter(t => t.oiLadder && typeof t.oiLadder === 'string');
  if (withLadder.length < 2) return issues;
  
  const strikeCounts = [];
  for (const t of withLadder) {
    try {
      const ladder = JSON.parse(t.oiLadder);
      if (Array.isArray(ladder)) strikeCounts.push(ladder.length);
    } catch {}
  }
  if (strikeCounts.length < 2) return issues;
  
  const median = strikeCounts.sort((a, b) => a - b)[Math.floor(strikeCounts.length / 2)];
  for (const count of strikeCounts) {
    if (count < median * 0.7) {
      issues.push(`strike list capped (${count} vs median ${median})`);
      break;
    }
  }
  
  for (let i = 1; i < withLadder.length; i++) {
    const timeDiffMin = (withLadder[i].t - withLadder[i - 1].t) / 60_000;
    if (timeDiffMin > 15) {
      try {
        const prev = JSON.parse(withLadder[i - 1].oiLadder);
        const curr = JSON.parse(withLadder[i].oiLadder);
        if (JSON.stringify(prev) === JSON.stringify(curr)) {
          issues.push(`OI unchanged for ${Math.round(timeDiffMin)} min`);
          break;
        }
      } catch {}
    }
  }
  return issues;
}

/** Build health report facts (hygiene, replay stats, drift). */
export function buildHealthFacts(hygiene, replay, drift) {
  return {
    hygiene: hygiene || [],
    replay: replay || { days: 0, firstGo: { n: 0, wins: 0, pts: 0 } },
    drift: drift || { last10: { n: 0, wins: 0, pts: 0 }, alarm: false }
  };
}

/** Build health report (hygiene, replay stats, drift). */
export function healthReport(hygiene, replay, drift) {
  const facts = buildHealthFacts(hygiene, replay, drift);
  const suggestions = [];
  if (drift?.alarm) {
    const wins = drift.last10?.wins ?? 0;
    const pts = drift.last10?.pts ?? 0;
    suggestions.push(`Last 10 signals: ${wins} wins, ${pts} pts — system off until reviewed`);
  }
  return {
    day: istDateStr(),
    at: Date.now(),
    hygiene: hygiene || [],
    replay: replay || { days: 0, firstGo: { n: 0, wins: 0, pts: 0 } },
    drift: drift || { last10: { n: 0, wins: 0, pts: 0 }, alarm: false },
    suggestions,
    facts,
    worded: 'fallback'
  };
}

export function createAgentReports({ now = () => Date.now() } = {}) {
  return {
    buildBriefFacts,
    briefReport,
    buildGoFacts,
    goReport,
    buildReviewFacts,
    reviewReport,
    paperReport,
    buildHealthFacts,
    healthReport,
    numbersAllowed
  };
}

export const agentReports = createAgentReports();
