/**
 * CROSS-DEVICE CONTRACT (SYNC_PROTOCOL.md v1), half 2 of 2.
 *  A. The phone's real payloads (android-app/app/build/sync-contract/android.json, written by the Kotlin
 *     SyncWireContractTest from SyncWire — the code the app sends with) must be accepted by the real
 *     Vercel handler (api/_opsRemote.js) and merged by the Mac co-pilot.
 *  B. The Mac's real events (ops/sync.mjs through the handler) are written to mac.json for the Kotlin
 *     test to apply to the phone's engine.
 * Run both halves in order: `npm run sync:contract`. Without android.json, part A is skipped (so
 * `npm run ops:test` works without a Gradle run).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { handleOpsRemote } from '../api/_opsRemote.js';
import { createSync } from '../ops/sync.mjs';
import { createCopilot } from '../ops/copilot.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(ROOT, 'android-app/app/build/sync-contract');
const KEY = 'contract-key';
process.env.OPS_PUSH_KEY = KEY;
let failures = 0;
const check = (name: string, cond: boolean, detail = '') => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? ` (${detail})` : ''}`); if (!cond) failures++; };
const ist = (hms: string) => Date.parse(`2026-12-24T${hms}+05:30`);

function fakeRedis() {
  const kv = new Map<string, any>();
  return {
    async rpush(k: string, v: string) { const l = kv.get(k) ?? []; l.push(v); kv.set(k, l); return l.length; },
    async lrange(k: string, a: number, b: number) { const l = kv.get(k) ?? []; return l.slice(a, b === -1 ? undefined : b + 1); },
    async expire() { return 1; },
    async set(k: string, v: string) { kv.set(k, v); return 'OK'; },
    async get(k: string) { return kv.get(k) ?? null; }
  };
}
async function call(redis: any, method: string, query: Record<string, string>, body?: any) {
  let status = 0, out: any = null;
  const res: any = { setHeader() {}, status(s: number) { status = s; return res; }, json(j: any) { out = j; return res; }, end() { return res; } };
  await handleOpsRemote({ method, query: { ops: '1', ...query }, headers: { 'x-ops-key': KEY }, body } as any, res, redis);
  return { status, out };
}

(async () => {
  // ---------- A. phone → Vercel → Mac
  const androidFile = path.join(DIR, 'android.json');
  if (!fs.existsSync(androidFile)) {
    console.log('SKIP  part A: android.json missing (run `npm run sync:contract`)');
  } else {
    const a = JSON.parse(fs.readFileSync(androidFile, 'utf8'));
    const redis = fakeRedis();
    for (const ev of a.events) {
      const r = await call(redis, 'POST', { action: 'event' }, { event: ev });
      check(`handler accepts phone ${ev.type} event`, r.status === 200, r.out?.error ?? '');
    }
    for (const [i, p] of a.presence.entries()) {
      const r = await call(redis, 'POST', { action: 'presence' }, p);
      check(`handler accepts phone presence #${i + 1}${p.decision === null ? ' (decision null)' : ''}`, r.status === 200, r.out?.error ?? '');
    }
    const t = await call(redis, 'POST', { action: 'ticks' }, a.ticks);
    check('handler accepts phone ticks upload', t.status === 200, t.out?.error ?? '');
    const back = await call(redis, 'GET', { action: 'ticks', day: '2026-12-24' });
    const lines = gunzipSync(Buffer.from(back.out?.ticks?.body ?? '', 'base64')).toString('utf8').split('\n').filter(Boolean);
    check('phone ticks decode on the Mac (gzip-base64 → JSONL)', lines.length === a.ticks.count && JSON.parse(lines[0]).spot > 0, `${lines.length} lines`);

    // the Mac co-pilot merges what the phone posted
    const got = await call(redis, 'GET', { action: 'events', day: '2026-12-24', since: '0' });
    const rows: Record<string, any[]> = { manual: [], copilot: [], ticks: [], premarket: [] };
    let clock = ist('09:57:30');
    const cp = createCopilot({
      now: () => clock,
      journal: ((s: string, p: any) => { (rows[s] ||= []).push({ timestamp: clock, ...p }); return {}; }) as any,
      read: ((s: string) => rows[s] ?? []) as any,
      writeFile: (() => '') as any
    });
    cp.applyRemote(got.out.events);
    const go = cp.status().decision.go;
    check('Mac adopts the phone GO', go?.side === 'SHORT' && go?.wall === 25400 && go?.barAt === ist('09:56:00'), JSON.stringify(go && { side: go.side, wall: go.wall }));
    const tickets = rows.manual.filter(r => r.event === 'TICKET' && r.source === 'phone');
    check('Mac journals both phone trades as TICKET rows (source phone)', tickets.length === 2 && tickets[0].loggedAt === ist('09:58:30') && tickets[1].entry === null);
    check('Mac journals the phone close as TICKET_CLOSED', rows.manual.some(r => r.event === 'TICKET_CLOSED' && r.ticketAt === ist('11:00:00')));
    const jt = rows.manual.find(r => r.event === 'TRADE' && r.source === 'phone');
    check('Mac writes the phone journal trade as a TRADE row (v1.1)', !!jt && jt.entryTime === '09:38:10' && jt.view === 'SHORT' && jt.gross === 884.0 && jt.charges === 81.23 && jt.excursion?.mfe === 41.5 && jt.feelings?.worst === 3 && jt.rules?.length === 4 && /^\| 2026-12-24 \| 1 \|/.test(jt.row), JSON.stringify(jt && { entryTime: jt.entryTime, view: jt.view, gross: jt.gross }));
    cp.applyRemote(got.out.events); // re-delivery
    check('journal trade written once (idempotent)', rows.manual.filter(r => r.event === 'TRADE' && r.source === 'phone').length === 1);
    const bad = await call(redis, 'POST', { action: 'event' }, { event: { ...a.events.find((e: any) => e.type === 'JOURNAL_TRADE'), data: { ...a.events.find((e: any) => e.type === 'JOURNAL_TRADE').data, entryTime: '9:38' } } });
    check('handler rejects a malformed journal trade', bad.status === 400, bad.out?.error);
    check('Mac watches the latest phone trade as closed', cp.status().watched?.status === 'CLOSED' && cp.status().watched?.loggedAt === ist('11:00:00'), JSON.stringify(cp.status().watched));
  }

  // ---------- B. Mac → Vercel → phone (mac.json for SyncWireContractTest)
  {
    const redis = fakeRedis();
    let clock = ist('09:44:30');
    const fetchImpl = async (url: string, init: any) => {
      const u = new URL(url);
      const q = Object.fromEntries(u.searchParams.entries());
      const r = await call(redis, init.method, q, init.body ? JSON.parse(init.body) : undefined);
      return { ok: r.status < 400, status: r.status, json: async () => r.out } as any;
    };
    const mac = createSync({ env: { OPS_PUSH_KEY: KEY, OPS_REMOTE_URL: 'https://example.test' }, fetchImpl, now: () => clock, deviceId: 'mac-contract', log: { warn() {} } as any });
    const g = await mac.postEvent('GO', { side: 'SHORT', wall: 25400, entry: 25390, stop: 25405, target: 25360, barAt: ist('09:44:00') });
    clock = ist('09:46:00');
    const o = await mac.postEvent('TRADE_OPEN', { side: 'SHORT', entry: 25391, stop: 25405, target: 25361, loggedAt: ist('09:46:00') });
    clock = ist('10:05:00');
    const c = await mac.postEvent('TRADE_CLOSE', { loggedAt: ist('09:46:00'), closedAt: ist('10:05:00') });
    check('Mac events accepted by the handler', !!(g?.seq && o?.seq && c?.seq), JSON.stringify([g?.seq, o?.seq, c?.seq]));
    const all = await call(redis, 'GET', { action: 'events', day: '2026-12-24', since: '0' });
    fs.mkdirSync(DIR, { recursive: true });
    fs.writeFileSync(path.join(DIR, 'mac.json'), JSON.stringify({ events: all.out.events }));
    check('mac.json written for the Android half', all.out.events.length === 3);
  }

  if (failures) { console.error(`\n${failures} contract check(s) failed`); process.exit(1); }
  console.log('\nall cross-device contract checks passed');
})();
