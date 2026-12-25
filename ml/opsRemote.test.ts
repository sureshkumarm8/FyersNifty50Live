/**
 * Phone link: ops/remote.mjs (Mac side) against api/_opsRemote.js (Vercel side) with an
 * in-memory Redis and a stub push service. No network.
 *   npx tsx ml/opsRemote.test.ts
 */
import { createRemote, REPUBLISH_MS } from '../ops/remote.mjs';
import { handleOpsRemote } from '../api/_opsRemote.js';

let failures = 0;
const check = (name: string, cond: boolean, detail = '') => {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? ` (${detail})` : ''}`);
  if (!cond) failures++;
};

// --- fake Upstash
const kv = new Map<string, any>();
const redis = {
  async set(k: string, v: any) { kv.set(k, v); },
  async get(k: string) { return kv.get(k) ?? null; },
  async hset(k: string, o: Record<string, any>) { kv.set(k, { ...(kv.get(k) || {}), ...o }); },
  async hgetall(k: string) { return kv.get(k) ?? null; },
  async hdel(k: string, f: string) { const o = { ...(kv.get(k) || {}) }; delete o[f]; kv.set(k, o); }
};
process.env.OPS_PUSH_KEY = 'secret-123';

// --- Vercel handler driven like Vercel would (req.query, req.body parsed, res.status().json())
async function vercel(method: string, action: string, key: string, body?: any) {
  let status = 0, out: any = null;
  const res: any = { setHeader() {}, status(s: number) { status = s; return res; }, json(j: any) { out = j; return res; }, end() { return res; } };
  await handleOpsRemote({ method, query: { action, ops: '1' }, headers: { 'x-ops-key': key }, body } as any, res, redis);
  return { status, out };
}
// fetch stub that routes the Mac's calls to the handler
const calls: string[] = [];
const fetchImpl = async (url: string, init: any) => {
  const u = new URL(url);
  const action = u.searchParams.get('action')!;
  calls.push(`${init.method} ${action}`);
  const r = await vercel(init.method, action, init.headers['x-ops-key'], init.body ? JSON.parse(init.body) : undefined);
  return { ok: r.status < 400, status: r.status, json: async () => r.out } as any;
};

(async () => {
  check('Vercel: wrong key is refused', (await vercel('GET', 'decision', 'nope')).status === 401);
  check('Vercel: missing key is refused', (await vercel('GET', 'decision', '')).status === 401);

  let clock = 1_000_000;
  const sent: { endpoint: string; payload: any; opts: any }[] = [];
  const gone = new Set(['https://push.example/gone']);
  const wp = {
    setVapidDetails() {},
    async sendNotification(sub: any, payload: string, opts: any) {
      if (gone.has(sub.endpoint)) { const e: any = new Error('gone'); e.statusCode = 410; throw e; }
      sent.push({ endpoint: sub.endpoint, payload: JSON.parse(payload), opts });
    }
  };
  const mac: string[] = [];
  const env = { OPS_PUSH_KEY: 'secret-123', VAPID_PUBLIC_KEY: 'pub-key', VAPID_PRIVATE_KEY: 'priv-key', OPS_REMOTE_URL: 'https://example.vercel.app' };
  const remote = createRemote({ env, fetchImpl, wp, macNotify: (t: string) => mac.push(t), now: () => clock, log: { warn() {} } });

  const d1 = { state: 'WAITING', title: 'No GO yet', lines: ['Nothing to do.'], asOf: clock };
  check('publish: first decision goes out', await remote.publish(d1));
  check('publish: unchanged decision is not resent at once', !(await remote.publish({ ...d1, asOf: clock + 5_000 })));
  clock += REPUBLISH_MS + 1;
  check('publish: unchanged decision is resent as a heartbeat', await remote.publish(d1));
  check('publish: a changed decision goes out at once', await remote.publish({ ...d1, state: 'GO', title: 'GO · SHORT now' }));
  const read = await vercel('GET', 'decision', 'secret-123');
  check('phone reads the decision + VAPID key', read.out.decision?.title === 'GO · SHORT now' && read.out.vapidPublicKey === 'pub-key' && Number.isFinite(read.out.publishedAt), JSON.stringify(read.out));

  const sub = (endpoint: string) => ({ subscription: { endpoint, keys: { p256dh: 'p', auth: 'a' } }, label: 'Android' });
  check('phone subscribes', (await vercel('POST', 'subscribe', 'secret-123', sub('https://push.example/android'))).status === 200);
  await vercel('POST', 'subscribe', 'secret-123', sub('https://push.example/gone'));
  check('bad subscription is rejected', (await vercel('POST', 'subscribe', 'secret-123', { subscription: { endpoint: 'x' } })).status === 400);

  const r = await remote.push('go', 'GO · SHORT now', 'SHORT off 25400', { urgent: true, ttlSec: 150 });
  check('push: sent to the live phone', r.sent === 1 && sent[0]?.endpoint === 'https://push.example/android', JSON.stringify(r));
  check('push: GO is urgent with the window as TTL', sent[0]?.opts.urgency === 'high' && sent[0]?.opts.TTL === 150 && sent[0]?.payload.tag === 'go');
  check('push: payload opens the decision', sent[0]?.payload.url === '/?decision=1' && sent[0]?.payload.title === 'GO · SHORT now');
  check('push: a gone phone (410) is removed', !Object.keys(kv.get('ops:push-subs') || {}).includes('https://push.example/gone'));
  check('push: the Mac shows it too', mac.includes('GO · SHORT now'));

  const off = createRemote({ env: { }, fetchImpl, wp, macNotify: () => {}, now: () => clock, log: { warn() {} } });
  check('not configured: no publish, no push, no throw', !(await off.publish(d1)) && (await off.push('go', 't', 'b')).sent === 0);
  check('status reports phones and config', remote.status().configured && remote.status().phones >= 1, JSON.stringify(remote.status()));

  if (failures) { console.log(`\n${failures} check(s) failed`); process.exit(1); }
  console.log('\nall phone-link checks passed');
})();
