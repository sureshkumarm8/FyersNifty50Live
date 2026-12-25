/**
 * DAEMON JOBS — the daily routine, one function per job.
 *
 * Deterministic code decides everything. The model is used only to word the
 * 09:05 readiness note and the debrief narrative, with a deterministic
 * fallback if it is slow or unavailable. Watchdog alerts are never routed
 * through the model: a critical alert must not wait on an API call.
 *
 * Every job goes through the same guard and audit as chat (at L1), so the
 * daemon has no capability the chat tab does not.
 */

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFile } from 'node:child_process';
import { appendJournal, readJournal } from './journal.mjs';
import { countBrokerOpen, emptyWatchdogMemory, evaluateWatchdog } from './watchdog.mjs';
import { gradeDay } from './scorecard.mjs';
import { buildDebriefData } from './debrief.mjs';
import { TOOL_BY_NAME } from './tools.mjs';
import { hhmm, istDateStr, istTimeStr } from './time.mjs';

export const SCHEDULE = Object.freeze({
  preflight: hhmm(8, 35),
  brief: hhmm(8, 55),
  charts: hhmm(8, 50),
  verify: hhmm(9, 5),
  watchStart: hhmm(9, 15),
  watchEnd: hhmm(15, 30),
  review: hhmm(15, 40),
  debrief: hhmm(15, 35),
  exit: hhmm(15, 45)
});

/** Jobs already completed today, so a restarted daemon does not repeat them. */
export function completedJobs(date = istDateStr()) {
  return new Set(readJournal('ops', { date, limit: 0 }).filter(r => r.kind === 'run' && r.status === 'done').map(r => r.job));
}

/** Run a tool exactly as chat would: guard check, audit, result. */
export async function runTool(rt, name, args = {}) {
  const tool = TOOL_BY_NAME.get(name);
  const verdict = rt.guard.check(tool, args);
  if (!verdict.ok) {
    rt.audit.toolDenied('daemon', name, args, verdict.reason);
    return { error: `denied: ${verdict.reason}` };
  }
  rt.audit.toolCall('daemon', name, args);
  try {
    const result = await tool.run(args, { ...rt.ctx, audit: rt.audit });
    rt.audit.toolResult('daemon', name, !result?.error, result);
    return result;
  } catch (err) {
    rt.audit.toolResult('daemon', name, false, { error: err.message });
    return { error: err.message };
  }
}

/** Notifications go through the guarded `notify` tool (rate limit + audit). */
export async function notify(rt, topic, title, message) {
  if (rt.dryRun) {
    console.log(`[ops-daemon] (dry run) ${title} — ${message}`);
    return;
  }
  rt.guard.startTurn();
  await runTool(rt, 'notify', { topic, title, message });
}

/** Ask the model to word some facts; fall back to `fallback` on any problem. */
export async function wordWithModel(rt, instruction, facts, fallback, timeoutMs = rt.config?.local ? 120_000 : 20_000) {
  if (!rt.useModel) return fallback;
  try {
    const provider = rt.provider();
    const reply = await Promise.race([
      provider.chat({
        system: 'You word operational notes for a trading app. Use only the facts given. No predictions, probabilities, advice or parameter suggestions. Plain text.',
        messages: [{ role: 'user', content: `${instruction}\n\nFacts (JSON):\n${JSON.stringify(facts)}` }],
        tools: []
      }),
      new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), timeoutMs))
    ]);
    const text = String(reply.text || '').trim();
    return text || fallback;
  } catch (err) {
    console.warn(`[ops-daemon] model wording skipped: ${err.message}`);
    return fallback;
  }
}

// --- jobs -------------------------------------------------------------------

export async function jobPreflight(rt, { startServer } = {}) {
  rt.guard.startTurn();
  let report = await runTool(rt, 'run_preflight');
  const serverDown = report.checks?.some(c => c.id === 'server' && !c.ok);
  if (serverDown && startServer) {
    await startServer();
    await new Promise(r => setTimeout(r, 6000));
    rt.guard.startTurn();
    report = await runTool(rt, 'run_preflight');
  }
  const failed = (report.checks || []).filter(c => !c.ok);
  const summary = failed.length
    ? failed.map(c => `${c.critical ? '❌' : '⚠️'} ${c.label}: ${c.detail}`).join('\n')
    : 'All checks passed.';
  await notify(rt, 'preflight', report.ok ? 'Pre-flight passed' : 'Pre-flight FAILED', summary);
  return { ok: Boolean(report.ok), failed: failed.map(c => c.id) };
}

export async function jobCharts(rt) {
  rt.guard.startTurn();
  const r = await runTool(rt, 'pull_premarket_charts');
  const text = r.error
    ? `Chart pull failed: ${r.error}`
    : `${r.accepted} chart(s) accepted${r.rejected?.length ? `; rejected: ${r.rejected.map(x => `${x.file} (${x.why})`).join('; ')}` : ''}. Open PreMkt to build the plan.`;
  await notify(rt, 'charts', r.ok ? 'Charts pulled' : 'Chart pull problem', text);
  return { ok: Boolean(r.ok), accepted: r.accepted ?? 0 };
}

/** Pure: the 09:05 readiness verdict from the app state and today's journal. */
export function readiness({ state, today, chartsToday }) {
  const snap = state?.snapshot;
  const reasons = [];
  if (!snap || state.stale) reasons.push(snap ? `app tab silent for ${state.ageSec}s` : 'no app tab has reported');
  if (snap) {
    if (snap.premarket?.decisionDate !== today) reasons.push(`no pre-market plan dated ${today}${snap.premarket?.decisionDate ? ` (latest is ${snap.premarket.decisionDate})` : ''}`);
    if (snap.engines?.sniper?.playbookDate !== today) reasons.push('Sniper has not loaded a playbook for today');
    if (snap.engines?.autotrade?.killed) reasons.push('kill switch is latched');
  }
  if (!chartsToday.some(c => c.ok)) reasons.push('no accepted chart pull today');
  return { ready: reasons.length === 0, reasons, mode: snap?.engines?.autotrade?.mode ?? null };
}

export async function jobVerify(rt) {
  const today = istDateStr(rt.ctx.now());
  const state = (await rt.ctx.client.get('/api/ops/state')).json;
  const verdict = readiness({ state, today, chartsToday: readJournal('charts', { date: today, limit: 0 }) });
  const fallback = verdict.ready
    ? `Ready for the open (${verdict.mode ?? 'mode unknown'}).`
    : `NOT ready: ${verdict.reasons.join('; ')}.`;
  const text = await wordWithModel(rt, 'Write one short notification (max 2 sentences) saying whether the app is ready for the 09:15 open and why.', verdict, fallback);
  await notify(rt, 'verify', verdict.ready ? 'Ready for open' : 'NOT ready for open', text);
  return verdict;
}

/** Last sleep/wake lines from the power log, to attach to an "app silent" alert. */
export function lastSleepWake() {
  if (process.platform !== 'darwin') return Promise.resolve(null);
  return new Promise(resolve => {
    execFile('pmset', ['-g', 'log'], { maxBuffer: 64 * 1024 * 1024, timeout: 10_000 }, (err, stdout) => {
      if (err || !stdout) return resolve(null);
      // Rows look like "2026-10-28 22:36:07 +0530 Sleep  Entering Sleep state due to …".
      const lines = stdout.split('\n').filter(l => /^\S+ \S+ [+-]\d{4}\s+(Sleep|Wake|DarkWake)\s+(?!Requests)/.test(l));
      resolve(lines.slice(-2).map(l => l.trim().replace(/\s+/g, ' ').slice(0, 120)).join(' | ') || null);
    });
  });
}

export function createWatchdog(rt) {
  let memory = emptyWatchdogMemory();
  return async function tick() {
    const state = (await rt.ctx.client.get('/api/ops/state')).json ?? { snapshot: null, ageSec: null };
    let brokerOpenCount = null;
    const snap = state.snapshot;
    if (snap?.engines?.autotrade?.mode === 'LIVE') {
      const broker = snap.engines.autotrade.broker === 'paytm' ? 'paytm' : 'fyers';
      const r = await rt.ctx.client.get(`/api/${broker}/positions`);
      brokerOpenCount = r.ok ? countBrokerOpen(r.json) : null;
    }
    const out = evaluateWatchdog({ now: rt.ctx.now(), state, brokerOpenCount }, memory);
    memory = out.memory;
    for (const alert of out.alerts) {
      let message = alert.message;
      if (alert.rule === 'app_silent') {
        const power = await lastSleepWake();
        if (power) message += ` Last power events: ${power}`;
      }
      appendJournal('alerts', { rule: alert.rule, severity: alert.severity, message, source: 'watchdog' });
      await notify(rt, `watchdog:${alert.rule}`, alert.severity === 'critical' ? '🚨 Watchdog' : '⚠️ Watchdog', message);
    }
    return out.alerts;
  };
}

export async function jobDebrief(rt) {
  const today = istDateStr(rt.ctx.now());
  const { card } = gradeDay(today, { write: true });
  const data = buildDebriefData(today);
  const facts = {
    trades: card.metrics, plan: data.plan, sniper: data.sniper, momentum: data.momentum,
    pilot: data.pilot, alerts: data.alerts.length, gaps: data.gaps
  };
  const narrative = await wordWithModel(
    rt,
    'Write a short narrative (max 6 sentences) of the trading day: what happened, what was skipped and why, any data gaps. No lessons, no parameter changes, no predictions.',
    facts,
    null
  );
  rt.guard.startTurn();
  const r = await runTool(rt, 'write_debrief', narrative ? { narrative } : {});
  await notify(rt, 'debrief', 'Debrief written',
    `${card.metrics.totalTrades} trade(s), net ₹${card.metrics.netPnl}; ${data.gaps.length} data gap(s), ${data.alerts.length} alert(s). ${r.path ?? ''}`);
  return { path: r.path ?? null, trades: card.metrics.totalTrades };
}

/** Brief report at 08:55 (3 short lines: day context, prev close/gap, key walls). */
export async function jobBrief(rt) {
  if (!rt.useModel) return { error: 'Model not available' };
  rt.guard.startTurn();
  const today = istDateStr(rt.ctx.now());
  const premarket = (await rt.ctx.client.get('/api/premarket-state')).json;
  const state = (await rt.ctx.client.get('/api/ops/state')).json ?? {};
  const snap = state.snapshot;
  const ticks = snap?.market ? [{ spot: snap.market.spot }] : [];
  const walls = snap?.walls;
  const { briefReport, buildBriefFacts, numbersAllowed } = await import('./agentReports.mjs');
  const facts = buildBriefFacts(premarket?.analysis?.summary, ticks, walls);
  const report = briefReport(facts);
  const text = report.lines.join('\n');
  const worded = numbersAllowed(text, facts) ? 'fallback' : 'model';
  const body = JSON.stringify({ day: today, at: rt.ctx.now(), lines: report.lines, facts, worded }, null, 2);
  await (rt.sync || {}).postReport?.('brief', 'application/json', body, today);
  await notify(rt, 'brief', 'Brief report', text);
  return { lines: report.lines.length, worded };
}

/** Review + Paper at 15:40 (journal vs plan, paper twin results). */
export async function jobReview(rt) {
  if (!rt.useModel) return { error: 'Model not available' };
  rt.guard.startTurn();
  const today = istDateStr(rt.ctx.now());
  const { reviewReport, paperReport, buildReviewFacts, numbersAllowed } = await import('./agentReports.mjs');
  
  // Read manual.jsonl, copilot journal to build review
  let manualRows = [];
  let firstGo = null;
  let shadow = null;
  try {
    manualRows = readJournal('manual', { date: today, limit: 0 });
    const copilotRows = readJournal('copilot', { date: today, limit: 0 });
    const goRow = copilotRows.find(r => r.event === 'FIRST_GO');
    firstGo = goRow?.go ?? null;
    const shadowExit = copilotRows.find(r => r.event === 'SHADOW_EXIT');
    shadow = shadowExit?.shadow ?? null;
  } catch { /* ignore */ }
  
  const review = reviewReport(today, manualRows, firstGo, shadow);
  const reviewText = review.text;
  const reviewWorded = numbersAllowed(reviewText + ' ' + review.rulesKept.join(' '), review.facts) ? 'fallback' : 'model';
  const reviewBody = JSON.stringify({ day: today, at: rt.ctx.now(), text: reviewText, rulesKept: review.rulesKept, rulesBroken: review.rulesBroken, paper: review.paper, you: review.you, facts: review.facts, worded: reviewWorded }, null, 2);
  await (rt.sync || {}).postReport?.('review', 'application/json', reviewBody, today);
  
  // Paper report: last ≤60 sessions
  const sessions = [];
  const journalRoot = require('path').join(require('os').homedir(), 'TradingJournal');
  if (require('fs').existsSync(journalRoot)) {
    for (const d of require('fs').readdirSync(journalRoot).filter(f => /^\d{4}-\d{2}-\d{2}$/.test(f)).sort().reverse().slice(0, 60)) {
      const copilotPath = require('path').join(journalRoot, d, 'copilot.jsonl');
      let sessionGo = null;
      let sessionShadow = null;
      let sessionYou = 'NONE';
      try {
        const copilotLines = require('fs').readFileSync(copilotPath, 'utf8').split('\n').filter(Boolean);
        for (const line of copilotLines) {
          const r = JSON.parse(line);
          if (r.event === 'FIRST_GO') sessionGo = r.go;
          if (r.event === 'SHADOW_EXIT') sessionShadow = r.shadow;
        }
        const manualPath = require('path').join(journalRoot, d, 'manual.jsonl');
        if (require('fs').existsSync(manualPath)) {
          const manualLines = require('fs').readFileSync(manualPath, 'utf8').split('\n').filter(Boolean);
          for (const line of manualLines) {
            const r = JSON.parse(line);
            if (r.event === 'TICKET' && sessionGo) {
              sessionYou = 'ENTERED';
              break;
            }
            if (r.event === 'SKIP' && sessionGo) {
              sessionYou = 'SKIPPED';
              break;
            }
          }
        }
      } catch { /* ignore */ }
      sessions.push({ day: d, firstGo: sessionGo, shadow: sessionShadow, you: sessionYou });
    }
  }
  const paper = paperReport(sessions);
  const paperBody = JSON.stringify({ day: today, at: rt.ctx.now(), sessions: paper.sessions }, null, 2);
  await (rt.sync || {}).postReport?.('paper', 'application/json', paperBody, today);
  
  await notify(rt, 'review', 'Review & Paper', reviewText);
  return { reviewRulesKept: review.rulesKept.length, reviewRulesBroken: review.rulesBroken.length, paperSessions: paper.sessions.length };
}

/** Health report (weekly): hygiene, replay stats, drift alarm. */
export async function jobHealth(rt) {
  rt.guard.startTurn();
  const today = istDateStr(rt.ctx.now());
  const { healthReport, buildHealthFacts } = await import('./agentReports.mjs');
  
  let hygiene = [];
  let replay = { days: 0, firstGo: { n: 0, wins: 0, pts: 0 } };
  let drift = { last10: { n: 0, wins: 0, pts: 0 }, alarm: false };
  
  try {
    // Load replay stats using the wall evidence replay analysis
    const { analyzeReplay, firstGoStats } = await import('../scripts/wallEvidenceReplay');
    const path = await import('node:path');
    const fs = await import('node:fs');
    const os = await import('node:os');
    
    const HOME = os.default.homedir();
    const ist = (t) => new Date(t).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    const byDay = new Map();
    const add = (r) => {
      if (!(r.spot > 0) || !Number.isFinite(r.t)) return;
      const d = ist(r.t);
      if (!byDay.has(d)) byDay.set(d, new Map());
      const m = byDay.get(d);
      const prev = m.get(r.t);
      m.set(r.t, { ...prev, ...r, oiLadder: r.oiLadder || (prev?.oiLadder || null) });
    };
    
    const J = path.default.join(HOME, 'TradingJournal');
    if (fs.default.existsSync(J)) {
      for (const d of fs.default.readdirSync(J)) {
        const f = path.default.join(J, d, 'ticks.jsonl');
        if (fs.default.existsSync(f)) {
          for (const l of fs.default.readFileSync(f, 'utf8').split('\n')) {
            try {
              const r = JSON.parse(l);
              add({ t: r.t, spot: r.spot, oiLadder: r.oiLadder, adv: r.adv, dec: r.dec });
            } catch {}
          }
        }
      }
    }
    
    const days = {};
    for (const [d, m] of [...byDay].sort()) {
      const ticks = [...m.values()]
        .sort((a, b) => a.t - b.t)
        .filter((r) => {
          const hm = new Date(r.t).toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata' });
          return hm >= '09:15' && hm <= '15:30';
        });
      if (ticks.length >= 100) days[d] = ticks;
    }
    
    if (Object.keys(days).length > 0) {
      const rows = analyzeReplay(days);
      replay.days = Object.keys(days).length;
      replay.firstGo = firstGoStats(rows);
      
      // Extract last 10 and check drift
      const aligned = (r) =>
        r.vsOpen > 0 &&
        (r.breadth === null || r.breadth >= -5) &&
        (r.time < '11:30' ? r.trend >= 0 : r.trend > 0) &&
        (r.defended === null || r.defended >= 0);
      const dayList = [...new Set(rows.map((r) => r.day))].sort();
      const last10 = [];
      for (const d of dayList.slice(-10)) {
        const f = rows
          .filter((r) => r.day === d && aligned(r))
          .sort((a, b) => (a.time < b.time ? -1 : 1))[0];
        if (f) last10.push({ day: d, result: f.result, pts: f.pts });
      }
      
      const wins = last10.filter((x) => x.result === 'TARGET').length;
      const pts = last10.reduce((s, x) => s + x.pts, 0);
      drift = { last10: { n: last10.length, wins, pts }, alarm: wins < 5 || pts < 0 };
    }
  } catch (err) {
    // If replay fails, keep defaults
  }
  
  const health = healthReport(hygiene, replay, drift);
  const body = JSON.stringify(health, null, 2);
  await (rt.sync || {}).postReport?.('health', 'application/json', body, today);
  
  await notify(rt, 'health', 'Health report', health.suggestions.join('; ') || 'All systems OK');
  return { hygiene: hygiene.length, alarm: drift.alarm };
}

export const JOB_LABEL = { preflight: 'Pre-flight', charts: 'Charts', verify: 'Verify', brief: 'Brief', review: 'Review', debrief: 'Debrief', health: 'Health' };

/** Wraps a job with run audit rows (started/done/failed) and timing. */
export async function runJob(rt, job, fn) {
  const started = Date.now();
  rt.audit.run(job, { status: 'started', at: istTimeStr(started) });
  try {
    const result = await fn();
    rt.audit.run(job, { status: 'done', ms: Date.now() - started, result });
    return result;
  } catch (err) {
    rt.audit.run(job, { status: 'failed', ms: Date.now() - started, error: err.message });
    console.error(`[ops-daemon] ${job} failed:`, err);
    return null;
  }
}
