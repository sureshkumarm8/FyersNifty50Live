/**
 * /api/ops-remote — the phone's link to the Mac (Today's Decision + Web Push subscriptions).
 *
 * Not a function of its own (the leading _ keeps Vercel from deploying it as one: the Hobby
 * plan allows 12 and the project already has 12). vercel.json rewrites /api/ops-remote to
 * /api/get-redis-data?ops=1, which hands the request here.
 *
 *   POST ?action=decision     the Mac publishes Today's Decision (+ the VAPID public key)
 *   GET  ?action=decision     the phone PWA reads it
 *   POST ?action=subscribe    the phone stores its push subscription
 *   GET  ?action=subs         the Mac reads the subscriptions to push to
 *   POST ?action=unsubscribe  the Mac drops a subscription the push service says is gone
 *
 * Every action needs the header x-ops-key = OPS_PUSH_KEY (Vercel env), so nobody else can
 * read the decision, add a phone or publish a fake GO. Nothing here can place an order.
 */
import crypto from 'node:crypto';

const DECISION_KEY = 'ops:decision';
const SUBS_KEY = 'ops:push-subs';

const sameKey = (a, b) => {
  const x = Buffer.from(String(a || '')), y = Buffer.from(String(b || ''));
  return x.length > 0 && x.length === y.length && crypto.timingSafeEqual(x, y);
};
const parse = v => (typeof v === 'string' ? (() => { try { return JSON.parse(v); } catch { return null; } })() : v);

export async function handleOpsRemote(req, res, redis) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(200).end();
  const secret = process.env.OPS_PUSH_KEY;
  if (!secret) return res.status(503).json({ success: false, error: 'OPS_PUSH_KEY is not set on Vercel' });
  if (!sameKey(req.headers['x-ops-key'], secret)) return res.status(401).json({ success: false, error: 'bad key' });

  const action = String(req.query?.action || '');
  const body = typeof req.body === 'string' ? parse(req.body) : req.body;

  if (action === 'decision' && req.method === 'POST') {
    if (!body?.decision || typeof body.decision !== 'object') return res.status(400).json({ success: false, error: 'decision required' });
    const record = { decision: body.decision, vapidPublicKey: typeof body.vapidPublicKey === 'string' ? body.vapidPublicKey : null, publishedAt: Date.now() };
    await redis.set(DECISION_KEY, JSON.stringify(record), { ex: 7 * 86400 });
    return res.status(200).json({ success: true });
  }
  if (action === 'decision' && req.method === 'GET') {
    const record = parse(await redis.get(DECISION_KEY));
    return res.status(200).json({ success: true, serverNow: Date.now(), ...(record || { decision: null, publishedAt: null, vapidPublicKey: null }) });
  }
  if (action === 'subscribe' && req.method === 'POST') {
    const sub = body?.subscription;
    if (!sub?.endpoint || !sub?.keys?.p256dh || !sub?.keys?.auth) return res.status(400).json({ success: false, error: 'subscription required' });
    const entry = { subscription: { endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth } }, label: String(body.label || '').slice(0, 60), addedAt: Date.now() };
    await redis.hset(SUBS_KEY, { [sub.endpoint]: JSON.stringify(entry) });
    return res.status(200).json({ success: true });
  }
  if (action === 'subs' && req.method === 'GET') {
    const all = (await redis.hgetall(SUBS_KEY)) || {};
    return res.status(200).json({ success: true, subs: Object.values(all).map(parse).filter(Boolean) });
  }
  if (action === 'unsubscribe' && req.method === 'POST') {
    if (!body?.endpoint) return res.status(400).json({ success: false, error: 'endpoint required' });
    await redis.hdel(SUBS_KEY, String(body.endpoint));
    return res.status(200).json({ success: true });
  }
  return res.status(404).json({ success: false, error: `unknown action ${action}` });
}
