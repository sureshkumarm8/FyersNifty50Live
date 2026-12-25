/**
 * /api/ops/* — dispatched from server.js so it does not keep growing.
 * Every route here is loopback-only (enforced in server.js via ops/net.mjs).
 *
 *   POST /api/ops/state    browser snapshot in (services/opsState.ts)
 *   GET  /api/ops/state    { snapshot, ageSec, stale }
 *   POST /api/ops/agent-note  { title, message } — the app reports what it did on its own (autopilot)
 *   GET  /api/ops/manual-record  the trader's own trades (scalping-journal.md + Manual tab saves)
 *   GET  /api/ops/ticks    today's ticks {t, spot, oiLadder} (?since=ms), every reading for the Manual tab
 *   GET  /api/ops/copilot  live co-pilot: walls, setup stages, in-app alerts, PAPER shadow, watched trade, Today's Decision
 *   GET  /api/ops/remote   phone link status (publishing to Vercel, phones subscribed, last error)
 *   GET  /api/ops/sync     device sync status (configured, lastPollAt, lastError, phone presence)
 *   POST /api/ops/remote-test  send a test notification to every subscribed phone
 *   GET  /api/ops/health   deterministic health checks, no LLM
 *   GET  /api/ops/events   timeline: daemon runs, notifications, alerts, answers (?since=ms)
 *   GET  /api/ops/runs     daemon job runs only
 *   GET  /api/ops/config   provider, model, where the choice came from, autonomy levels (never keys)
 *   POST /api/ops/config   { provider, model } — the AI provider picked in Settings
 *   POST /api/ops/chat     { question, history } → text/event-stream
 */

import { runAgent } from './agent.mjs';
import { listEvents } from './audit.mjs';
import { readJournal } from './journal.mjs';
import { createRuntime } from './runtime.mjs';
import { saveProviderChoice, SERVER_PROVIDERS } from './config.mjs';
import { stateStore } from './stateStore.mjs';
import { TOOL_BY_NAME } from './tools.mjs';
import { copilot, setCopilotPush, setCopilotSync, setCopilotWord } from './copilot.mjs';
import { wordWithModel } from './daemonJobs.mjs';
import { remote } from './remote.mjs';
import { sync } from './sync.mjs';
import { manualRecord } from './manualRecord.mjs';
import { readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { istDateStr } from './time.mjs';
import { runPreflight } from './preflight.mjs';

const json = (res, status, body) => {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
};

function readBody(req, limit = 512_000) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => {
      body += chunk.toString();
      if (body.length > limit) {
        reject(new Error('body too large'));
        req.destroy();
      }
    });
    req.on('end', () => resolve(body));
    req.on('error', reject);
  });
}

let chatInFlight = false;

/** Today's pre-market chart files in ~/Downloads (YYYYMMDD-HHMMSS-<chart>.png). */
function chartFilesToday() {
  const dir = join(homedir(), 'Downloads');
  const prefix = istDateStr().replace(/-/g, '');
  try { return readdirSync(dir).filter(f => f.startsWith(prefix) && f.endsWith('.png')).length; } catch { return 0; }
}

/** The pull_premarket_charts tool at L1, with the same guard and audit as chat and the daemon. */
async function guardedChartPull() {
  const rt = createRuntime({ level: 1 });
  const tool = TOOL_BY_NAME.get('pull_premarket_charts');
  rt.guard.startTurn();
  const verdict = rt.guard.check(tool, {});
  if (!verdict.ok) return { error: `denied: ${verdict.reason}` };
  rt.audit.toolCall('copilot', tool.name, {});
  try {
    const result = await tool.run({}, { ...rt.ctx, audit: rt.audit });
    rt.audit.toolResult('copilot', tool.name, !result?.error, result);
    return result;
  } catch (err) {
    rt.audit.toolResult('copilot', tool.name, false, { error: err.message });
    return { error: err.message };
  }
}

// Co-pilot clock: once-a-day checks (morning, feed, zone, EOD) every 30 s. Started on the
// first ops request, which the app tab makes within 5 s of opening.
// Phone link: every co-pilot push goes to the phones, then the fresh decision is published.
setCopilotPush((kind, title, body, opts) => {
  remote.push(kind, title, body, opts)
    .catch(err => console.warn('[Ops] push:', err.message))
    .finally(() => remote.publish(copilot.decision(), { force: true }));
});
setCopilotSync(sync);
// v1.2 agent reports: the configured model may reword brief/review texts; ops/agentReports.mjs keeps the
// deterministic text whenever the model fails, times out or writes a number that is not in the facts.
setCopilotWord((instruction, facts, fallback) => {
  const rt = createRuntime({ level: 0 });
  return wordWithModel({ useModel: true, provider: rt.provider, config: rt.config }, instruction, facts, fallback);
});
const publishDecision = () => { try { remote.publish(copilot.decision()); } catch (err) { console.warn('[Ops] publish:', err.message); } };

let copilotClock = null;
function startCopilotClock() {
  if (copilotClock) return;
  const run = () => copilot.tickClock({
    state: stateStore.get(),
    premarketRows: readJournal('premarket', { limit: 0 }),
    preflight: () => runPreflight(),
    chartsToday: () => chartFilesToday(),
    repullCharts: () => guardedChartPull(),
    journalRecord: () => manualRecord().slice(0, 30)
  }).catch(err => console.warn('[Ops] co-pilot clock:', err.message)).finally(publishDecision);
  // the clock keeps publishing when the app tab dies, so the phone sees NO_DATA, not a frozen WAITING
  copilotClock = setInterval(run, 30_000);
  copilotClock.unref?.();
  setTimeout(run, 2_000).unref?.();
}

export async function handleOpsRoute(req, res, reqUrl, { port }) {
  const path = reqUrl.pathname;
  const base = `http://127.0.0.1:${port}`;
  try {
    if (path === '/api/ops/state' && req.method === 'POST') {
      let snapshot;
      try {
        snapshot = JSON.parse(await readBody(req));
      } catch {
        return json(res, 400, { success: false, error: 'invalid JSON' });
      }
      const error = stateStore.put(snapshot);
      if (!error) {
        startCopilotClock();
        try { copilot.onState(snapshot); } catch (err) { console.warn('[Ops] co-pilot:', err.message); }
        publishDecision();
      }
      return error ? json(res, 400, { success: false, error }) : json(res, 200, { success: true });
    }

    if (path === '/api/ops/agent-note' && req.method === 'POST') {
      let note;
      try { note = JSON.parse(await readBody(req, 8_000)); } catch { return json(res, 400, { success: false, error: 'invalid JSON' }); }
      const title = String(note?.title || '').slice(0, 80);
      const message = String(note?.message || '').slice(0, 600);
      if (!title) return json(res, 400, { success: false, error: 'title required' });
      copilot.inbox(title, message);
      return json(res, 200, { success: true });
    }

    if (path === '/api/ops/manual-record' && req.method === 'GET') {
      return json(res, 200, { trades: manualRecord() });
    }

    if (path === '/api/ops/ticks' && req.method === 'GET') {
      const since = Number(reqUrl.searchParams.get('since')) || 0;
      return json(res, 200, copilot.tickList(since));
    }

    if (path === '/api/ops/copilot' && req.method === 'GET') {
      return json(res, 200, copilot.status());
    }

    if (path === '/api/ops/remote' && req.method === 'GET') {
      if (reqUrl.searchParams.get('fresh')) { try { await remote.subscriptions(true); } catch { /* status shows the error */ } }
      return json(res, 200, remote.status());
    }

    if (path === '/api/ops/sync' && req.method === 'GET') {
      return json(res, 200, sync.status());
    }

    if (path === '/api/ops/remote-test' && req.method === 'POST') {
      const r = await remote.push('test', 'Test alert ✅', 'Phone alerts work. A GO alert will look like this.', { ttlSec: 300 });
      return json(res, 200, { success: true, ...r, status: remote.status() });
    }

    if (path === '/api/ops/state' && req.method === 'GET') {
      return json(res, 200, stateStore.get());
    }

    if (path === '/api/ops/health' && req.method === 'GET') {
      const rt = createRuntime({ base, level: 0 });
      return json(res, 200, await TOOL_BY_NAME.get('get_system_health').run({}, rt.ctx));
    }

    if (path === '/api/ops/events' && req.method === 'GET') {
      const since = Number(reqUrl.searchParams.get('since')) || 0;
      return json(res, 200, { events: listEvents({ since }) });
    }

    if (path === '/api/ops/runs' && req.method === 'GET') {
      return json(res, 200, { runs: readJournal('ops', { limit: 0 }).filter(r => r.kind === 'run') });
    }

    if (path === '/api/ops/config' && req.method === 'GET') {
      const { config, level } = createRuntime({ base });
      return json(res, 200, {
        provider: config.provider, model: config.model, source: config.source,
        supported: [...SERVER_PROVIDERS], chatLevel: level, daemonLevel: config.daemonLevel
      });
    }

    if (path === '/api/ops/config' && req.method === 'POST') {
      let body;
      try {
        body = JSON.parse(await readBody(req, 4_000));
      } catch {
        return json(res, 400, { success: false, error: 'invalid JSON' });
      }
      try {
        saveProviderChoice({ provider: body?.provider, model: body?.model });
      } catch (err) {
        return json(res, 400, { success: false, error: err.message });
      }
      const { config, level } = createRuntime({ base });
      return json(res, 200, {
        success: true, provider: config.provider, model: config.model, source: config.source,
        supported: [...SERVER_PROVIDERS], chatLevel: level, daemonLevel: config.daemonLevel
      });
    }

    if (path === '/api/ops/chat' && req.method === 'POST') {
      let body;
      try {
        body = JSON.parse(await readBody(req, 64_000));
      } catch {
        return json(res, 400, { success: false, error: 'invalid JSON' });
      }
      const question = String(body?.question || '').trim().slice(0, 2000);
      if (!question) return json(res, 400, { success: false, error: 'question required' });
      // One question at a time: bounds LLM spend and keeps the audit readable.
      if (chatInFlight) return json(res, 429, { success: false, error: 'Another question is still being answered.' });
      chatInFlight = true;

      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no'
      });
      const send = event => {
        if (!res.writableEnded) res.write(`data: ${JSON.stringify(event)}\n\n`);
      };
      try {
        const rt = createRuntime({ base });
        let provider;
        try {
          provider = rt.provider();
        } catch (err) {
          provider = { name: 'unavailable', chat: async () => { throw err; } };
        }
        // The tab's "stop" (or a closed tab) ends the turn and any CLI it started.
        const cancel = new AbortController();
        res.on('close', () => { if (!res.writableEnded) cancel.abort(); });
        send({ type: 'meta', provider: provider.name, level: rt.level });
        const result = await runAgent({
          question,
          history: Array.isArray(body.history) ? body.history : [],
          provider,
          guard: rt.guard,
          audit: rt.audit,
          ctx: rt.ctx,
          level: rt.level,
          limits: rt.limits,
          signal: cancel.signal,
          onEvent: send
        });
        send({ type: 'done', turnId: result.turnId, flags: result.flags, usage: result.usage });
      } catch (err) {
        send({ type: 'error', error: err.message });
      } finally {
        chatInFlight = false;
        res.end();
      }
      return;
    }

    return json(res, 404, { success: false, error: `No ops route for ${req.method} ${path}` });
  } catch (err) {
    console.error(`[Ops] ${path} failed:`, err.message);
    if (!res.headersSent) json(res, 500, { success: false, error: err.message });
    else if (!res.writableEnded) res.end();
  }
}
