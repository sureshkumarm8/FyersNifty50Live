/**
 * Device sync v1 (Mac/Vercel side):
 *   (a) api/_opsRemote.js handler with an in-memory Redis (rpush/lrange/expire/set/get)
 *   (b) ops/sync.mjs createSync against the handler via fetch stub
 *   (c) ops/copilot.mjs merge rules with a stub sync + real 2026-11-27 open fixture
 * No network.
 *   npx tsx ml/opsSync.test.ts
 */
import fs from 'node:fs';
import { gzipSync } from 'node:zlib';
import { handleOpsRemote } from '../api/_opsRemote.js';
import { createSync } from '../ops/sync.mjs';
import { createCopilot } from '../ops/copilot.mjs';

let failures = 0;
const check = (name: string, cond: boolean, detail = '') => {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? ` (${detail})` : ''}`);
  if (!cond) failures++;
};

// --- in-memory Upstash Redis fake supporting list + TTL + kv + hash
function makeRedis() {
  const kv = new Map<string, any>();
  const lists = new Map<string, string[]>();
  const ttls = new Map<string, number>();
  return {
    kv, lists, ttls,
    async rpush(k: string, v: string) {
      const arr = lists.get(k) ?? [];
      arr.push(v);
      lists.set(k, arr);
      return arr.length;
    },
    async lrange(k: string, start: number, stop: number) {
      const arr = lists.get(k) ?? [];
      const end = stop === -1 ? arr.length : stop + 1;
      return arr.slice(Math.max(0, start), end);
    },
    async expire(k: string, sec: number) { ttls.set(k, sec); return 1; },
    async set(k: string, v: any, opts?: { ex?: number }) {
      kv.set(k, v);
      if (opts?.ex !== undefined) ttls.set(k, opts.ex);
    },
    async get(k: string) { return kv.get(k) ?? null; },
    async hset(k: string, o: Record<string, any>) { kv.set(k, { ...(kv.get(k) || {}), ...o }); },
    async hgetall(k: string) { return kv.get(k) ?? null; },
    async hdel(k: string, f: string) { const o = { ...(kv.get(k) || {}) }; delete o[f]; kv.set(k, o); }
  };
}

const ist = (day: string, hms: string) => Date.parse(`${day}T${hms}+05:30`);
const hhmm = (t: number) => new Date(t).toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' });

(async () => {
  // =========================================================================
  // (a) Handler tests
  // =========================================================================
  const redis = makeRedis();
  async function vercel(method: string, query: Record<string, string>, key: string, body?: any) {
    let status = 0, out: any = null;
    const res: any = {
      setHeader() {},
      status(s: number) { status = s; return res; },
      json(j: any) { out = j; return res; },
      end() { return res; }
    };
    await handleOpsRemote({ method, query: { ops: '1', ...query }, headers: { 'x-ops-key': key }, body } as any, res, redis);
    return { status, out };
  }

  delete process.env.OPS_PUSH_KEY;
  check('handler: 503 when OPS_PUSH_KEY missing', (await vercel('GET', { action: 'presence' }, 'any')).status === 503);

  const SECRET = 'sync-secret-xyz';
  process.env.OPS_PUSH_KEY = SECRET;
  check('handler: 401 when key wrong', (await vercel('GET', { action: 'presence' }, 'wrong')).status === 401);
  check('handler: 401 when key empty', (await vercel('GET', { action: 'presence' }, '')).status === 401);

  const atDay1 = ist('2026-11-27', '09:22:05');
  const validGo = (over: any = {}) => ({
    id: `${atDay1}-phone-abcd`,
    v: 1,
    day: '2026-11-27',
    at: atDay1,
    device: 'phone',
    deviceId: 'phone-uuid-1',
    type: 'GO',
    data: { side: 'LONG', wall: 25850, entry: 25855, stop: 25825, target: 25915, barAt: ist('2026-11-27', '09:21:00') },
    ...over
  });

  // Event validation rejections
  check('event reject: missing event', (await vercel('POST', { action: 'event' }, SECRET, {})).status === 400);
  check('event reject: bad version', (await vercel('POST', { action: 'event' }, SECRET, { event: validGo({ v: 2 }) })).status === 400);
  check('event reject: unknown type', (await vercel('POST', { action: 'event' }, SECRET, { event: validGo({ type: 'ORDER' }) })).status === 400);
  check('event reject: bad device', (await vercel('POST', { action: 'event' }, SECRET, { event: validGo({ device: 'ipad' }) })).status === 400);
  check('event reject: empty id', (await vercel('POST', { action: 'event' }, SECRET, { event: validGo({ id: '' }) })).status === 400);
  check('event reject: id > 80 chars', (await vercel('POST', { action: 'event' }, SECRET, { event: validGo({ id: 'a'.repeat(81) }) })).status === 400);
  check('event reject: deviceId > 80 chars', (await vercel('POST', { action: 'event' }, SECRET, { event: validGo({ deviceId: 'd'.repeat(81) }) })).status === 400);
  check('event reject: non-finite at', (await vercel('POST', { action: 'event' }, SECRET, { event: validGo({ at: Number.NaN }) })).status === 400);
  // IST mismatch: 2026-11-27T01:00:00+05:30 is 2026-11-26 in UTC, so claiming 2026-11-26 must fail.
  const istEarly = ist('2026-11-27', '01:00:00');
  check('event reject: day mismatch (UTC vs IST)', (await vercel('POST', { action: 'event' }, SECRET, { event: validGo({ at: istEarly, day: '2026-11-26' }) })).status === 400);
  check('event reject: GO bad side', (await vercel('POST', { action: 'event' }, SECRET, { event: validGo({ data: { ...validGo().data, side: 'BUY' } }) })).status === 400);
  check('event reject: GO non-finite stop', (await vercel('POST', { action: 'event' }, SECRET, { event: validGo({ data: { ...validGo().data, stop: '25825' } }) })).status === 400);
  check('event reject: TRADE_OPEN invalid entry', (await vercel('POST', { action: 'event' }, SECRET, {
    event: validGo({ type: 'TRADE_OPEN', data: { side: 'SHORT', entry: 'bad', stop: null, target: null, loggedAt: atDay1 } })
  })).status === 400);
  check('event reject: TRADE_CLOSE missing closedAt', (await vercel('POST', { action: 'event' }, SECRET, {
    event: validGo({ type: 'TRADE_CLOSE', data: { loggedAt: atDay1 } })
  })).status === 400);
  check('event reject: body > 4 KB', (await vercel('POST', { action: 'event' }, SECRET, { event: validGo(), pad: 'x'.repeat(5000) })).status === 400);

  // Event append + seq + EXPIRE + events GET since/next
  const e1 = await vercel('POST', { action: 'event' }, SECRET, { event: validGo({ id: 'ev-1' }) });
  const e2 = await vercel('POST', { action: 'event' }, SECRET, {
    event: validGo({ id: 'ev-2', type: 'TRADE_OPEN', data: { side: 'LONG', entry: 25855, stop: 25825, target: null, loggedAt: atDay1 + 10_000 } })
  });
  const e3 = await vercel('POST', { action: 'event' }, SECRET, {
    event: validGo({ id: 'ev-3', type: 'TRADE_CLOSE', data: { loggedAt: atDay1 + 10_000, closedAt: atDay1 + 120_000 } })
  });
  check('event seq numbers 1, 2, 3', e1.out?.seq === 1 && e2.out?.seq === 2 && e3.out?.seq === 3, `${e1.out?.seq},${e2.out?.seq},${e3.out?.seq}`);
  check('event TTL set to 3 days', redis.ttls.get('ops:events:2026-11-27') === 3 * 86400);

  const gAll = await vercel('GET', { action: 'events', day: '2026-11-27' }, SECRET);
  check('events GET default since=0 returns all 3 with next=3', gAll.out?.events?.length === 3 && gAll.out?.next === 3, JSON.stringify(gAll.out?.next));
  const gSince1 = await vercel('GET', { action: 'events', day: '2026-11-27', since: '1' }, SECRET);
  check('events GET since=1 returns ev-2, ev-3 with next=3', gSince1.out?.events?.length === 2 && gSince1.out?.events[0].id === 'ev-2' && gSince1.out?.next === 3);
  const gSince3 = await vercel('GET', { action: 'events', day: '2026-11-27', since: '3' }, SECRET);
  check('events GET since=3 returns [] with next=3', gSince3.out?.events?.length === 0 && gSince3.out?.next === 3);
  check('events GET bad day -> 400', (await vercel('GET', { action: 'events', day: '27-11-2026' }, SECRET)).status === 400);
  check('events GET bad since -> 400', (await vercel('GET', { action: 'events', day: '2026-11-27', since: '-1' }, SECRET)).status === 400);

  // Presence POST / GET
  const pBad = await vercel('POST', { action: 'presence' }, SECRET, { device: 'mac', deviceId: 'm1', at: atDay1, feed: { live: 'yes', lastTickAt: null, ticks: 0 }, decision: null, app: 'mac-web' });
  check('presence reject bad feed.live', pBad.status === 400);
  const pOk = await vercel('POST', { action: 'presence' }, SECRET, {
    device: 'phone', deviceId: 'phone-1', at: atDay1, feed: { live: true, lastTickAt: atDay1 - 5_000, ticks: 42 }, decision: { state: 'WAITING', title: 'No GO yet' }, app: 'android-v1'
  });
  check('presence POST ok with EX 300', pOk.status === 200 && redis.ttls.get('ops:presence:phone') === 300);
  const pGet = await vercel('GET', { action: 'presence' }, SECRET);
  check('presence GET shape { success, mac, phone, serverNow }', pGet.out?.success === true && pGet.out?.mac === null && pGet.out?.phone?.device === 'phone' && Number.isFinite(pGet.out?.serverNow));

  // Report POST / GET
  check('report reject unknown name', (await vercel('POST', { action: 'report' }, SECRET, { name: 'secret', day: '2026-11-27', at: atDay1, contentType: 'text/markdown', body: 'hi' })).status === 400);
  check('report reject bad contentType', (await vercel('POST', { action: 'report' }, SECRET, { name: 'eod', day: '2026-11-27', at: atDay1, contentType: 'text/html', body: 'hi' })).status === 400);
  check('report reject body > 200 KB', (await vercel('POST', { action: 'report' }, SECRET, { name: 'eod', day: '2026-11-27', at: atDay1, contentType: 'text/markdown', body: 'x'.repeat(200 * 1024 + 1) })).status === 400);
  const repOk = await vercel('POST', { action: 'report' }, SECRET, { name: 'eod', day: '2026-11-27', at: atDay1, contentType: 'text/markdown', body: '# EOD\nall good' });
  check('report POST ok with EX 7d', repOk.status === 200 && redis.ttls.get('ops:report:eod') === 7 * 86400);
  const repGet = await vercel('GET', { action: 'report', name: 'eod' }, SECRET);
  check('report GET round-trip', repGet.out?.report?.body === '# EOD\nall good' && repGet.out?.report?.name === 'eod');
  const repMiss = await vercel('GET', { action: 'report', name: 'journal' }, SECRET);
  check('report GET missing -> null', repMiss.out?.success === true && repMiss.out?.report === null);

  // v1.2: iphone device, GO_SKIP event, agent reports (on their own day, so the seq checks above stay put)
  const atV12 = Date.parse('2026-12-28T09:31:00+05:30');
  const skip = (over: any = {}) => ({ ...validGo({ id: 'skip-1', day: '2026-12-28', at: atV12, device: 'iphone', type: 'GO_SKIP', data: { side: 'SHORT', barAt: atV12 - 60_000, reason: 'in a meeting' } }), ...over });
  const sk = await vercel('POST', { action: 'event' }, SECRET, { event: skip() });
  check('v1.2 GO_SKIP from iphone accepted', sk.status === 200, JSON.stringify(sk.out));
  const skGet = await vercel('GET', { action: 'events', day: '2026-12-28' }, SECRET);
  check('v1.2 GO_SKIP stored with whitelisted data', JSON.stringify(skGet.out?.events?.[0]?.data) === JSON.stringify({ side: 'SHORT', barAt: atV12 - 60_000, reason: 'in a meeting' }));
  check('v1.2 GO_SKIP bad side rejected', (await vercel('POST', { action: 'event' }, SECRET, { event: skip({ id: 'skip-2', data: { side: 'BUY', barAt: atV12 } }) })).status === 400);
  check('v1.2 GO_SKIP missing barAt rejected', (await vercel('POST', { action: 'event' }, SECRET, { event: skip({ id: 'skip-3', data: { side: 'LONG' } }) })).status === 400);
  check('v1.2 GO_SKIP reason > 200 rejected', (await vercel('POST', { action: 'event' }, SECRET, { event: skip({ id: 'skip-4', data: { side: 'LONG', barAt: atV12, reason: 'r'.repeat(201) } }) })).status === 400);
  for (const name of ['brief', 'go', 'review', 'health', 'paper']) {
    const r = await vercel('POST', { action: 'report' }, SECRET, { name, day: '2026-12-28', at: atV12, contentType: 'application/json', body: JSON.stringify({ day: '2026-12-28' }) });
    check(`v1.2 report '${name}' accepted`, r.status === 200 && (await vercel('GET', { action: 'report', name }, SECRET)).out?.report?.name === name);
  }
  const ip = await vercel('POST', { action: 'presence' }, SECRET, { device: 'iphone', deviceId: 'ios-1', at: atV12, feed: { live: true, lastTickAt: atV12, ticks: 3 }, decision: null, app: 'ios 0.1' });
  const pres = await vercel('GET', { action: 'presence' }, SECRET);
  check('v1.2 iphone presence round trip', ip.status === 200 && pres.out?.iphone?.deviceId === 'ios-1');
  const tkPhone = await vercel('POST', { action: 'ticks' }, SECRET, { day: '2026-12-28', device: 'phone', encoding: 'gzip-base64', count: 1, body: 'QQ==' });
  const tkIphone = await vercel('POST', { action: 'ticks' }, SECRET, { day: '2026-12-28', device: 'iphone', encoding: 'gzip-base64', count: 2, body: 'Qg==' });
  const gPhone = await vercel('GET', { action: 'ticks', day: '2026-12-28' }, SECRET);
  const gIphone = await vercel('GET', { action: 'ticks', day: '2026-12-28', device: 'iphone' }, SECRET);
  check('v1.2 ticks: phone and iphone stored apart', tkPhone.status === 200 && tkIphone.status === 200 && gPhone.out?.ticks?.body === 'QQ==' && gIphone.out?.ticks?.body === 'Qg==' && gIphone.out?.ticks?.device === 'iphone');
  check('v1.2 ticks: unknown device rejected', (await vercel('POST', { action: 'ticks' }, SECRET, { day: '2026-12-28', device: 'ipad', encoding: 'gzip-base64', count: 1, body: 'QQ==' })).status === 400);

  // Ticks POST / GET
  const sampleJsonl = '{"t":1,"spot":25800,"oiLadder":null}\n{"t":2,"spot":25805,"oiLadder":null}\n';
  const gzB64 = gzipSync(Buffer.from(sampleJsonl, 'utf8')).toString('base64');
  check('ticks reject device != phone', (await vercel('POST', { action: 'ticks' }, SECRET, { day: '2026-11-27', device: 'mac', encoding: 'gzip-base64', count: 2, body: gzB64 })).status === 400);
  check('ticks reject bad encoding', (await vercel('POST', { action: 'ticks' }, SECRET, { day: '2026-11-27', device: 'phone', encoding: 'plain', count: 2, body: sampleJsonl })).status === 400);
  check('ticks reject body > 900 KB', (await vercel('POST', { action: 'ticks' }, SECRET, { day: '2026-11-27', device: 'phone', encoding: 'gzip-base64', count: 2, body: 'A'.repeat(900 * 1024 + 1) })).status === 400);
  const tkOk = await vercel('POST', { action: 'ticks' }, SECRET, { day: '2026-11-27', device: 'phone', encoding: 'gzip-base64', count: 2, body: gzB64 });
  check('ticks POST ok with EX 7d', tkOk.status === 200 && redis.ttls.get('ops:ticks:phone:2026-11-27') === 7 * 86400);
  const tkGet = await vercel('GET', { action: 'ticks', day: '2026-11-27' }, SECRET);
  check('ticks GET round-trip', tkGet.out?.ticks?.count === 2 && tkGet.out?.ticks?.body === gzB64);

  // =========================================================================
  // (b) createSync client tests against the handler
  // =========================================================================
  const redis2 = makeRedis();
  async function fetchStub(url: string, init: any) {
    const u = new URL(url);
    const query: Record<string, string> = {};
    u.searchParams.forEach((v, k) => { query[k] = v; });
    let status = 0, out: any = null;
    const res: any = { setHeader() {}, status(s: number) { status = s; return res; }, json(j: any) { out = j; return res; }, end() { return res; } };
    await handleOpsRemote({ method: init.method, query: { ops: '1', ...query }, headers: init.headers, body: init.body ? JSON.parse(init.body) : undefined } as any, res, redis2);
    return { ok: status < 400, status, json: async () => out } as any;
  }

  let sClock = ist('2026-11-27', '09:30:00');
  const warnings: string[] = [];
  const client = createSync({
    env: { OPS_PUSH_KEY: SECRET, OPS_REMOTE_URL: 'https://example.vercel.app' },
    fetchImpl: fetchStub,
    now: () => sClock,
    deviceId: 'mac-test-box',
    log: { warn: (m: string) => warnings.push(m) }
  });

  // Post our own event + a phone event + a duplicate phone event id
  const own = await client.postEvent('GO', { side: 'LONG', wall: 25800, entry: 25805, stop: 25775, target: 25865, barAt: ist('2026-11-27', '09:29:00') });
  check('sync.postEvent builds v1 event and returns seq', own?.seq === 1 && own.event.v === 1 && own.event.device === 'mac' && own.event.day === '2026-11-27' && /^[0-9a-z]{4}$/.test(own.event.id.split('-').pop()!));

  const phoneEv = {
    id: 'ph-dup-1', v: 1, day: '2026-11-27', at: sClock + 1000, device: 'phone', deviceId: 'phone-uuid-9',
    type: 'TRADE_OPEN', data: { side: 'LONG', entry: 25810, stop: 25780, target: 25870, loggedAt: sClock + 1000 }
  };
  await redis2.rpush('ops:events:2026-11-27', JSON.stringify(phoneEv));
  await redis2.rpush('ops:events:2026-11-27', JSON.stringify(phoneEv)); // duplicate id

  const polled1 = await client.pollEvents();
  check('sync.pollEvents skips own deviceId and dedupes ids', polled1.length === 1 && polled1[0].id === 'ph-dup-1', JSON.stringify(polled1.map((e: any) => e.id)));
  const polled2 = await client.pollEvents();
  check('sync.pollEvents advances cursor (no repeats)', polled2.length === 0);

  // Next day resets cursor to 0
  sClock = ist('2026-11-28', '09:20:00');
  const nextDayEv = {
    id: 'ph-day2-1', v: 1, day: '2026-11-28', at: sClock, device: 'phone', deviceId: 'phone-uuid-9',
    type: 'TRADE_OPEN', data: { side: 'SHORT', entry: 25900, stop: 25930, target: 25840, loggedAt: sClock }
  };
  await redis2.rpush('ops:events:2026-11-28', JSON.stringify(nextDayEv));
  const polledDay2 = await client.pollEvents();
  check('sync.pollEvents resets cursor on a new IST day', polledDay2.length === 1 && polledDay2[0].id === 'ph-day2-1');

  // Presence + error throttling (never logs key)
  await redis2.set('ops:presence:phone', JSON.stringify({
    device: 'phone', deviceId: 'phone-uuid-9', at: Date.now() - 10_000,
    feed: { live: true, lastTickAt: Date.now() - 12_000, ticks: 10 }, decision: { state: 'WAITING', title: 'Wait' }, app: 'android'
  }), { ex: 300 });
  await client.getPresence();
  check('sync.status reports phone live within 90s', client.status().configured === true && client.status().phone?.live === true);
  await redis2.set('ops:presence:phone', JSON.stringify({
    device: 'phone', deviceId: 'phone-uuid-9', at: Date.now() - 120_000,
    feed: { live: true, lastTickAt: Date.now() - 120_000, ticks: 10 }, decision: null, app: 'android'
  }), { ex: 300 });
  await client.getPresence();
  check('sync.status reports phone offline after 90s', client.status().phone?.live === false);

  const errClient = createSync({
    env: { OPS_PUSH_KEY: 'top-secret-key-999' },
    fetchImpl: async () => { throw new Error('boom with top-secret-key-999'); },
    now: () => sClock,
    log: { warn: (m: string) => warnings.push(m) }
  });
  await errClient.pollEvents();
  await errClient.pollEvents();
  check('sync errors never throw, throttle to 5m, redact key', warnings.length === 1 && !warnings[0].includes('top-secret-key-999'), JSON.stringify(warnings));

  const offClient = createSync({ env: {}, fetchImpl: fetchStub, now: () => sClock, log: { warn() {} } });
  check('unconfigured sync is no-op', (await offClient.postEvent('GO', {})) === null && (await offClient.pollEvents()).length === 0 && offClient.status().configured === false);

  // =========================================================================
  // (c) Copilot merge rules with stub sync + 2026-11-27 fixture
  // =========================================================================
  const ticks = fs.readFileSync(new URL('./fixtures/ticks-2026-11-27-open.jsonl', import.meta.url), 'utf8')
    .split('\n').filter(Boolean).map(l => JSON.parse(l));

  function makeStubSync() {
    const postedEvents: { type: string; data: any }[] = [];
    const postedReports: { name: string; contentType: string; body: string; day: string }[] = [];
    const postedPresence: any[] = [];
    let nextPoll: any[] = [];
    let nextTicks: any = null;
    return {
      postedEvents, postedReports, postedPresence,
      setNextPoll(evs: any[]) { nextPoll = evs; },
      setNextTicks(t: any) { nextTicks = t; },
      async postEvent(type: string, data: any) { postedEvents.push({ type, data }); return { seq: postedEvents.length }; },
      async pollEvents() { const out = nextPoll; nextPoll = []; return out; },
      async postPresence(p: any) { postedPresence.push(p); return true; },
      async getPresence() { return null; },
      async postReport(name: string, contentType: string, body: string, day: string) { postedReports.push({ name, contentType, body, day }); return true; },
      async getTicks() { return nextTicks; },
      status() { return { configured: true, lastPollAt: null, lastError: null, phone: null, serverNow: null }; }
    };
  }

  // c1: Local GO posts exactly one GO event; later remote GO is ignored
  {
    const rows: Record<string, any[]> = { manual: [], copilot: [], ticks: [], premarket: [] };
    const files: Record<string, string> = {};
    const pushes: { kind: string; title: string }[] = [];
    const stSync = makeStubSync();
    let clock = ticks[0].t;
    const cp = createCopilot({
      sync: stSync,
      push: ((kind: string, title: string) => pushes.push({ kind, title })) as any,
      now: () => clock,
      journal: ((stream: string, payload: any) => { (rows[stream] ||= []).push({ timestamp: clock, ...payload }); return {}; }) as any,
      read: ((stream: string) => rows[stream] ?? []) as any,
      writeFile: ((name: string, content: string) => { files[name] = content; return `/journal/${name}`; }) as any
    });
    for (const t of ticks) {
      clock = t.t + 3_000;
      cp.onState({ market: { spot: t.spot, quoteAt: t.t, oiLadder: t.oiLadder, quoteAgeSec: 5 } });
    }
    const goEvents = stSync.postedEvents.filter(e => e.type === 'GO');
    check('copilot: local GO posts exactly one GO event', goEvents.length === 1 && goEvents[0].data.side === 'LONG' && goEvents[0].data.wall === 25850, JSON.stringify(goEvents));
    const origBarAt = cp.status().decision.go!.barAt;

    // Later remote GO is ignored
    cp.applyRemote([{
      id: 'rem-late', v: 1, day: '2026-11-27', at: origBarAt + 120_000, device: 'phone', deviceId: 'phone-1',
      type: 'GO', data: { side: 'SHORT', wall: 25900, entry: 25895, stop: 25925, target: 25835, barAt: origBarAt + 60_000 }
    }]);
    check('copilot: later remote GO is ignored', cp.status().decision.go!.barAt === origBarAt && cp.status().decision.go!.side === 'LONG');

    // Equal remote GO is ignored (keep ours)
    cp.applyRemote([{
      id: 'rem-eq', v: 1, day: '2026-11-27', at: origBarAt + 60_000, device: 'phone', deviceId: 'phone-1',
      type: 'GO', data: { side: 'SHORT', wall: 25900, entry: 25895, stop: 25925, target: 25835, barAt: origBarAt }
    }]);
    check('copilot: equal-barAt remote GO keeps ours', cp.status().decision.go!.side === 'LONG');

    // c2: Earlier remote GO is adopted, shadow re-derived, no double push since local already pushed
    const earlierBar = origBarAt - 60_000;
    cp.applyRemote([{
      id: 'rem-early', v: 1, day: '2026-11-27', at: earlierBar + 60_000, device: 'phone', deviceId: 'phone-1',
      type: 'GO', data: { side: 'SHORT', wall: 25880, entry: 25870, stop: 25900, target: 25810, barAt: earlierBar }
    }]);
    const adopted = cp.status().decision.go!;
    check('copilot: earlier remote GO is adopted', adopted.barAt === earlierBar && adopted.side === 'SHORT' && adopted.wall === 25880);
    check('copilot: adopted remote GO journalled with source remote', rows.copilot.some((r: any) => r.event === 'FIRST_GO' && r.source === 'remote' && r.go.barAt === earlierBar));
    check('copilot: adopted remote GO re-derives shadow from its barAt', cp.status().shadow?.entryT === earlierBar && cp.status().shadow?.side === 'SHORT');
    check('copilot: no double GO push when local already pushed today', pushes.filter(p => p.kind === 'go').length === 1);

    // c3: Phone TRADE_OPEN writes TICKET with source phone and watched becomes OPEN with that loggedAt
    const phoneLoggedAt = ist('2026-11-27', '09:35:00');
    cp.applyRemote([{
      id: 'ph-open-1', v: 1, day: '2026-11-27', at: phoneLoggedAt, device: 'phone', deviceId: 'phone-1',
      type: 'TRADE_OPEN', data: { side: 'LONG', entry: 25810, stop: 25780, target: 25870, loggedAt: phoneLoggedAt }
    }]);
    const phTicket = rows.manual.find((r: any) => r.event === 'TICKET' && r.source === 'phone');
    check('copilot: phone TRADE_OPEN writes TICKET row with source phone', Boolean(phTicket && phTicket.loggedAt === phoneLoggedAt));
    check('copilot: watched trade is OPEN with phone loggedAt', cp.status().watched?.status === 'OPEN' && cp.status().watched?.loggedAt === phoneLoggedAt);
    check('copilot: phone TRADE_OPEN is NOT echoed back', stSync.postedEvents.filter(e => e.type === 'TRADE_OPEN').length === 0);

    // c4: Phone TRADE_CLOSE writes TICKET_CLOSED and watched trade closes
    const phoneClosedAt = ist('2026-11-27', '09:50:00');
    cp.applyRemote([{
      id: 'ph-close-1', v: 1, day: '2026-11-27', at: phoneClosedAt, device: 'phone', deviceId: 'phone-1',
      type: 'TRADE_CLOSE', data: { loggedAt: phoneLoggedAt, closedAt: phoneClosedAt }
    }]);
    const phCloseRow = rows.manual.find((r: any) => r.event === 'TICKET_CLOSED' && r.source === 'phone');
    check('copilot: phone TRADE_CLOSE writes TICKET_CLOSED row', Boolean(phCloseRow && phCloseRow.ticketAt === phoneLoggedAt && phCloseRow.closedAt === phoneClosedAt));
    check('copilot: watched trade is CLOSED after phone TRADE_CLOSE', cp.status().watched?.status === 'CLOSED');
    check('copilot: phone TRADE_CLOSE is NOT echoed back', stSync.postedEvents.filter(e => e.type === 'TRADE_CLOSE').length === 0);

    // c5: tickClock sync duties: premarket, presence, eod, journal, phone ticks
    clock = ist('2026-11-27', '09:25:00');
    rows.premarket.push({ expectedSupport: 25750, expectedResistance: 25900, headline: 'TEST' });
    await cp.tickClock({ state: null, premarketRows: rows.premarket });
    check('copilot tickClock: posts premarket report from 08:45', stSync.postedReports.some(r => r.name === 'premarket' && r.contentType === 'application/json'));
    check('copilot tickClock: posts mac presence during 09:00-15:36', stSync.postedPresence.length === 1 && stSync.postedPresence[0].app === 'mac-web');

    clock = ist('2026-11-27', '15:46:00');
    stSync.setNextTicks({ day: '2026-11-27', device: 'phone', encoding: 'gzip-base64', count: 2, body: gzB64 });
    await cp.tickClock({ state: null, premarketRows: rows.premarket, journalRecord: () => [{ side: 'LONG', net: 500 }] });
    check('copilot tickClock: posts eod and journal reports after 15:40', stSync.postedReports.some(r => r.name === 'eod' && r.contentType === 'text/markdown') && stSync.postedReports.some(r => r.name === 'journal' && r.contentType === 'application/json'));
    check('copilot tickClock: decodes and writes ticks-phone.jsonl after 15:45', files['ticks-phone.jsonl'] === sampleJsonl);
    check('copilot status exposes sync', cp.status().sync?.configured === true);
  }

  // c6: Earlier remote GO pushes once when NO local GO has fired yet
  {
    const rows: Record<string, any[]> = { manual: [], copilot: [], ticks: [], premarket: [] };
    const pushes: { kind: string; title: string }[] = [];
    const stSync = makeStubSync();
    const barAt = ist('2026-11-27', '09:25:00');
    let clock = barAt + 90_000; // inside 3-min validUntil window
    const cp = createCopilot({
      sync: stSync,
      push: ((kind: string, title: string) => pushes.push({ kind, title })) as any,
      now: () => clock,
      journal: ((stream: string, payload: any) => { (rows[stream] ||= []).push({ timestamp: clock, ...payload }); return {}; }) as any,
      read: ((stream: string) => rows[stream] ?? []) as any,
      writeFile: (() => '') as any
    });
    cp.applyRemote([{
      id: 'rem-only', v: 1, day: '2026-11-27', at: barAt + 60_000, device: 'phone', deviceId: 'phone-1',
      type: 'GO', data: { side: 'LONG', wall: 25800, entry: 25805, stop: 25775, target: 25865, barAt }
    }]);
    check('copilot: remote GO pushes once when inside window and no push raised', pushes.filter(p => p.kind === 'go').length === 1);
  }

  // c7: Local Manual TICKET posts TRADE_OPEN exactly once
  {
    const rows: Record<string, any[]> = { manual: [], copilot: [], ticks: [], premarket: [] };
    const stSync = makeStubSync();
    let clock = ist('2026-11-27', '09:32:00');
    const cp = createCopilot({
      sync: stSync,
      push: (() => {}) as any,
      now: () => clock,
      journal: ((stream: string, payload: any) => { (rows[stream] ||= []).push({ timestamp: clock, ...payload }); return {}; }) as any,
      read: ((stream: string) => rows[stream] ?? []) as any,
      writeFile: (() => '') as any
    });
    rows.manual.push({ timestamp: clock, event: 'TICKET', side: 'LONG', entry: 25820, stop: 25795, target: 25850 });
    cp.onState({ market: { spot: 25820, quoteAt: clock, oiLadder: null, quoteAgeSec: 5 } });
    clock += 30_000;
    cp.onState({ market: { spot: 25825, quoteAt: clock, oiLadder: null, quoteAgeSec: 5 } });
    const opens = stSync.postedEvents.filter(e => e.type === 'TRADE_OPEN');
    check('copilot: local Manual TICKET posts TRADE_OPEN exactly once', opens.length === 1 && opens[0].data.loggedAt === ist('2026-11-27', '09:32:00'), JSON.stringify(opens));

    // Closing locally via TRADE row posts TRADE_CLOSE once
    clock += 60_000;
    rows.manual.push({ timestamp: clock, event: 'TRADE', view: 'LONG', gross: 1000 });
    cp.onState({ market: { spot: 25840, quoteAt: clock, oiLadder: null, quoteAgeSec: 5 } });
    clock += 30_000;
    cp.onState({ market: { spot: 25842, quoteAt: clock, oiLadder: null, quoteAgeSec: 5 } });
    const closes = stSync.postedEvents.filter(e => e.type === 'TRADE_CLOSE');
    check('copilot: local TRADE close posts TRADE_CLOSE exactly once', closes.length === 1 && closes[0].data.loggedAt === ist('2026-11-27', '09:32:00'), JSON.stringify(closes));
  }

  // c-restart (reviewer): an adopted remote GO and its shadow survive a server restart
  {
    const rows: Record<string, any[]> = { manual: [], copilot: [], ticks: [], premarket: [] };
    let clock = ticks[0].t;
    const mk = () => createCopilot({
      sync: makeStubSync(), push: (() => {}) as any, now: () => clock,
      journal: ((stream: string, payload: any) => { (rows[stream] ||= []).push({ timestamp: clock, ...payload }); return {}; }) as any,
      read: ((stream: string) => rows[stream] ?? []) as any,
      writeFile: (() => '') as any
    });
    const cp1 = mk();
    for (const t of ticks) { clock = t.t + 3_000; cp1.onState({ market: { spot: t.spot, quoteAt: t.t, oiLadder: t.oiLadder, quoteAgeSec: 5 } }); }
    const localBar = cp1.status().decision.go!.barAt;
    const earlier = localBar - 5 * 60_000;
    cp1.applyRemote([{ id: 'rem-restart', v: 1, day: '2026-11-27', at: earlier + 60_000, device: 'phone', deviceId: 'phone-1',
      type: 'GO', data: { side: 'SHORT', wall: 25880, entry: 25870, stop: 25885, target: 25840, barAt: earlier } }]);
    const cp2 = mk(); // same journal, fresh process
    cp2.inbox('restart', 'probe'); // first call on a new instance rebuilds the day from the journal
    const g2 = cp2.status().decision.go;
    check('restart: adopted remote GO restored from the journal', g2?.barAt === earlier && g2?.side === 'SHORT', JSON.stringify(g2 && { barAt: g2.barAt, side: g2.side }));
    check('restart: shadow restored for the adopted GO (not the replaced local one)', cp2.status().shadow?.entryT === earlier, JSON.stringify(cp2.status().shadow?.entryT));
  }

  if (failures) { console.error(`\n${failures} check(s) failed`); process.exit(1); }
  console.log('\nall device-sync checks passed');
})();
