/**
 * /api/ops-remote — the phone's link to the Mac (Today's Decision, Web Push subscriptions,
 * and v1 device sync: event log, presence, reports, phone ticks). See SYNC_PROTOCOL.md.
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
 *   POST ?action=event        append a validated sync Event to ops:events:<day> (EX 3d)
 *   GET  ?action=events       read events for ?day=YYYY-MM-DD&since=<n>
 *   POST ?action=presence     store device presence at ops:presence:<device> (EX 300s)
 *   GET  ?action=presence     read { mac, phone, iphone, serverNow }
 *   POST ?action=report       store a Mac report at ops:report:<name> (EX 7d, ≤ 200 KB)
 *   GET  ?action=report       read a report by ?name=premarket|eod|journal
 *   POST ?action=ticks        store phone gzip-base64 ticks at ops:ticks:phone:<day> (EX 7d, ≤ 900 KB)
 *   GET  ?action=ticks        read phone ticks by ?day=YYYY-MM-DD
 *
 * Every action needs the header x-ops-key = OPS_PUSH_KEY (Vercel env), so nobody else can
 * read the decision, add a phone or publish a fake GO. Nothing here can place an order.
 */
import crypto from 'node:crypto';

const DECISION_KEY = 'ops:decision';
const SUBS_KEY = 'ops:push-subs';
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const EVENTS_TTL_SEC = 3 * 86400;
const PRESENCE_TTL_SEC = 300;
const REPORT_TTL_SEC = 7 * 86400;
const TICKS_TTL_SEC = 7 * 86400;
const MAX_EVENT_BYTES = 4 * 1024;
const MAX_REPORT_BYTES = 200 * 1024;
const MAX_TICKS_BYTES = 900 * 1024;

const DEVICES = new Set(['mac', 'phone', 'iphone']);
const EVENT_TYPES = new Set(['GO', 'TRADE_OPEN', 'TRADE_CLOSE', 'JOURNAL_TRADE', 'GO_SKIP']);
const HMS = /^\d{2}:\d{2}:\d{2}$/;
const isStrMax = (v, max) => typeof v === 'string' && v.length <= max;
const strOrNull = (v, max) => v === null || v === undefined || isStrMax(v, max);
const intIn = (v, lo, hi) => v === null || v === undefined || (Number.isInteger(v) && v >= lo && v <= hi);
/** v1.1 JOURNAL_TRADE: the phone's journal trade, in the fields of the Mac's own manual.jsonl TRADE row. */
function journalTradeData(d) {
  if (!HMS.test(d.entryTime ?? '') || !HMS.test(d.exitTime ?? '')) return { error: 'JOURNAL_TRADE entryTime/exitTime must be HH:MM:SS' };
  if (!(d.view === null || SIDES.has(d.view))) return { error: 'JOURNAL_TRADE view must be LONG, SHORT or null' };
  for (const k of ['entryPrice', 'exitPrice', 'gross']) if (!isFinNum(d[k])) return { error: `JOURNAL_TRADE ${k} must be a finite number` };
  for (const k of ['strike', 'charges', 'stop']) if (!isNumOrNull(d[k] ?? null)) return { error: `JOURNAL_TRADE ${k} must be a finite number or null` };
  if (!Number.isInteger(d.qty) || d.qty <= 0) return { error: 'JOURNAL_TRADE qty must be a positive integer' };
  if (!isStrMax(d.instrument, 80) || !isStrMax(d.product, 10) || !strOrNull(d.optionType, 2)) return { error: 'JOURNAL_TRADE instrument/product/optionType invalid' };
  if (!isStrMax(d.row ?? '', 2000)) return { error: 'JOURNAL_TRADE row must be a string ≤ 2000 chars' };
  for (const k of ['setupType', 'setup', 'exitDriver', 'exitNote', 'lesson']) if (!strOrNull(d[k], 400)) return { error: `JOURNAL_TRADE ${k} must be a string ≤ 400 chars or null` };
  const ex = isObj(d.excursion) ? d.excursion : {};
  const fe = isObj(d.feelings) ? d.feelings : {};
  if (![fe.before, fe.worst, fe.after].every(v => intIn(v, 1, 5))) return { error: 'JOURNAL_TRADE feelings must be 1–5 or null' };
  const rules = Array.isArray(d.rules) ? d.rules.slice(0, 8).filter(r => isObj(r) && isStrMax(r.rule, 40)).map(r => ({ rule: r.rule, ok: r.ok === true ? true : r.ok === false ? false : null, note: isStrMax(r.note, 80) ? r.note : '' })) : [];
  const n = v => (isFinNum(v) ? v : null);
  return { data: {
    instrument: d.instrument, strike: n(d.strike), optionType: d.optionType ?? null, view: d.view, product: d.product, qty: d.qty,
    entryTime: d.entryTime, exitTime: d.exitTime, entryPrice: d.entryPrice, exitPrice: d.exitPrice, gross: d.gross, heldSec: Number.isInteger(d.heldSec) ? d.heldSec : null,
    excursion: { spotIn: n(ex.spotIn), spotOut: n(ex.spotOut), mfe: n(ex.mfe), mae: n(ex.mae), samples: Number.isInteger(ex.samples) ? ex.samples : 0 },
    charges: n(d.charges), stop: n(d.stop),
    feelings: { before: fe.before ?? null, worst: fe.worst ?? null, after: fe.after ?? null, words: isStrMax(fe.words, 200) ? fe.words : '' },
    setupType: d.setupType ?? null, setup: d.setup ?? null, confirmed: d.confirmed === true ? true : d.confirmed === false ? false : null,
    exitDriver: d.exitDriver ?? null, exitNote: d.exitNote ?? null, rules, lesson: d.lesson ?? null, row: d.row ?? ''
  } };
}
const SIDES = new Set(['LONG', 'SHORT']);
// v1.2: the AI agent's reports (brief, go, review, health) and the paper-twin scoreboard (paper)
const REPORT_NAMES = new Set(['premarket', 'eod', 'journal', 'brief', 'go', 'review', 'health', 'paper']);
const REPORT_CONTENT_TYPES = new Set(['text/markdown', 'application/json']);

const sameKey = (a, b) => {
  const x = Buffer.from(String(a || '')), y = Buffer.from(String(b || ''));
  return x.length > 0 && x.length === y.length && crypto.timingSafeEqual(x, y);
};
const parse = v => (typeof v === 'string' ? (() => { try { return JSON.parse(v); } catch { return null; } })() : v);
const istDay = ms => new Date(ms + IST_OFFSET_MS).toISOString().slice(0, 10);
const isDay = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const isShortStr = (v, max = 80) => typeof v === 'string' && v.length > 0 && v.length <= max;
const isFinNum = v => typeof v === 'number' && Number.isFinite(v);
const isNumOrNull = v => v === null || isFinNum(v);
const byteLen = s => Buffer.byteLength(s, 'utf8');

function validateEvent(body, rawBody) {
  if (rawBody !== undefined && byteLen(rawBody) > MAX_EVENT_BYTES) {
    return { error: 'event body exceeds 4 KB' };
  }
  const ev = body?.event;
  if (!isObj(ev)) return { error: 'event object required' };
  if (ev.v !== 1) return { error: 'event.v must be 1' };
  if (!EVENT_TYPES.has(ev.type)) return { error: 'invalid event.type' };
  if (!DEVICES.has(ev.device)) return { error: 'invalid event.device' };
  if (!isShortStr(ev.id, 80)) return { error: 'event.id must be a non-empty string ≤ 80 chars' };
  if (!isShortStr(ev.deviceId, 80)) return { error: 'event.deviceId must be a non-empty string ≤ 80 chars' };
  if (!isFinNum(ev.at)) return { error: 'event.at must be a finite number' };
  if (!isDay(ev.day) || ev.day !== istDay(ev.at)) return { error: 'event.day must match IST date of event.at' };
  if (!isObj(ev.data)) return { error: 'event.data object required' };

  const d = ev.data;
  let data;
  if (ev.type === 'GO') {
    if (!SIDES.has(d.side)) return { error: 'GO.side must be LONG or SHORT' };
    if (!isFinNum(d.wall) || !isFinNum(d.entry) || !isFinNum(d.stop) || !isFinNum(d.target) || !isFinNum(d.barAt)) {
      return { error: 'GO wall, entry, stop, target and barAt must be finite numbers' };
    }
    data = { side: d.side, wall: d.wall, entry: d.entry, stop: d.stop, target: d.target, barAt: d.barAt };
  } else if (ev.type === 'TRADE_OPEN') {
    if (!SIDES.has(d.side)) return { error: 'TRADE_OPEN.side must be LONG or SHORT' };
    if (!isNumOrNull(d.entry) || !isNumOrNull(d.stop) || !isNumOrNull(d.target) || !isFinNum(d.loggedAt)) {
      return { error: 'TRADE_OPEN entry/stop/target must be finite number or null, loggedAt finite number' };
    }
    data = { side: d.side, entry: d.entry, stop: d.stop, target: d.target, loggedAt: d.loggedAt };
  } else if (ev.type === 'GO_SKIP') {
    // v1.2: the trader chose Skip on today's GO (a skip inside the 3-minute window is discipline kept)
    if (!SIDES.has(d.side) || !isFinNum(d.barAt)) return { error: 'GO_SKIP.side must be LONG or SHORT and barAt a finite number' };
    if (!strOrNull(d.reason, 200)) return { error: 'GO_SKIP.reason must be a string ≤ 200 chars or null' };
    data = { side: d.side, barAt: d.barAt, reason: d.reason ?? null };
  } else if (ev.type === 'JOURNAL_TRADE') {
    const j = journalTradeData(d);
    if (j.error) return { error: j.error };
    data = j.data;
  } else {
    if (!isFinNum(d.loggedAt) || !isFinNum(d.closedAt)) {
      return { error: 'TRADE_CLOSE loggedAt and closedAt must be finite numbers' };
    }
    data = { loggedAt: d.loggedAt, closedAt: d.closedAt };
  }
  return { event: { id: ev.id, v: 1, day: ev.day, at: ev.at, device: ev.device, deviceId: ev.deviceId, type: ev.type, data } };
}

export async function handleOpsRemote(req, res, redis) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(200).end();
  const secret = process.env.OPS_PUSH_KEY;
  if (!secret) return res.status(503).json({ success: false, error: 'OPS_PUSH_KEY is not set on Vercel' });
  if (!sameKey(req.headers['x-ops-key'], secret)) return res.status(401).json({ success: false, error: 'bad key' });

  const action = String(req.query?.action || '');
  const rawStr = typeof req.body === 'string' ? req.body : undefined;
  const body = rawStr !== undefined ? parse(rawStr) : req.body;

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

  // --- Device sync protocol v1 (SYNC_PROTOCOL.md) ---
  if (action === 'event' && req.method === 'POST') {
    const serialized = rawStr !== undefined ? rawStr : (body === undefined ? '' : JSON.stringify(body));
    const check = validateEvent(body, serialized);
    if (check.error) return res.status(400).json({ success: false, error: check.error });
    const key = `ops:events:${check.event.day}`;
    const seq = await redis.rpush(key, JSON.stringify(check.event));
    await redis.expire(key, EVENTS_TTL_SEC);
    return res.status(200).json({ success: true, seq });
  }
  if (action === 'events' && req.method === 'GET') {
    const day = String(req.query?.day || '');
    if (!isDay(day)) return res.status(400).json({ success: false, error: 'valid day (YYYY-MM-DD) required' });
    const sinceRaw = req.query?.since;
    const since = sinceRaw === undefined || sinceRaw === '' ? 0 : Number(sinceRaw);
    if (!Number.isInteger(since) || since < 0) return res.status(400).json({ success: false, error: 'since must be a non-negative integer' });
    const raw = (await redis.lrange(`ops:events:${day}`, since, -1)) || [];
    const events = raw.map(parse).filter(Boolean);
    return res.status(200).json({ success: true, events, next: since + events.length });
  }
  if (action === 'presence' && req.method === 'POST') {
    if (!isObj(body)) return res.status(400).json({ success: false, error: 'body object required' });
    if (!DEVICES.has(body.device)) return res.status(400).json({ success: false, error: 'device must be mac, phone or iphone' });
    if (!isShortStr(body.deviceId, 80)) return res.status(400).json({ success: false, error: 'deviceId must be a non-empty string ≤ 80 chars' });
    if (!isFinNum(body.at)) return res.status(400).json({ success: false, error: 'at must be a finite number' });
    if (!isObj(body.feed) || typeof body.feed.live !== 'boolean' || !isNumOrNull(body.feed.lastTickAt) || !isFinNum(body.feed.ticks) || body.feed.ticks < 0) {
      return res.status(400).json({ success: false, error: 'invalid feed object' });
    }
    if (body.decision !== null && (!isObj(body.decision) || typeof body.decision.state !== 'string' || typeof body.decision.title !== 'string')) {
      return res.status(400).json({ success: false, error: 'decision must be null or { state, title }' });
    }
    if (!isShortStr(body.app, 80)) return res.status(400).json({ success: false, error: 'app must be a non-empty string ≤ 80 chars' });
    const record = {
      device: body.device,
      deviceId: body.deviceId,
      at: body.at,
      feed: { live: body.feed.live, lastTickAt: body.feed.lastTickAt, ticks: body.feed.ticks },
      decision: body.decision ? { state: body.decision.state.slice(0, 40), title: body.decision.title.slice(0, 200) } : null,
      app: body.app
    };
    await redis.set(`ops:presence:${record.device}`, JSON.stringify(record), { ex: PRESENCE_TTL_SEC });
    return res.status(200).json({ success: true });
  }
  if (action === 'presence' && req.method === 'GET') {
    const [macRaw, phoneRaw, iphoneRaw] = await Promise.all([
      redis.get('ops:presence:mac'),
      redis.get('ops:presence:phone'),
      redis.get('ops:presence:iphone')
    ]);
    return res.status(200).json({
      success: true,
      mac: parse(macRaw) ?? null,
      phone: parse(phoneRaw) ?? null,
      iphone: parse(iphoneRaw) ?? null,
      serverNow: Date.now()
    });
  }
  if (action === 'report' && req.method === 'POST') {
    if (!isObj(body)) return res.status(400).json({ success: false, error: 'body object required' });
    if (!REPORT_NAMES.has(body.name)) return res.status(400).json({ success: false, error: 'name must be one of ' + [...REPORT_NAMES].join(', ') });
    if (!isDay(body.day)) return res.status(400).json({ success: false, error: 'valid day (YYYY-MM-DD) required' });
    if (!isFinNum(body.at)) return res.status(400).json({ success: false, error: 'at must be a finite number' });
    if (!REPORT_CONTENT_TYPES.has(body.contentType)) return res.status(400).json({ success: false, error: 'contentType must be text/markdown or application/json' });
    if (typeof body.body !== 'string') return res.status(400).json({ success: false, error: 'body string required' });
    if (byteLen(body.body) > MAX_REPORT_BYTES) return res.status(400).json({ success: false, error: 'report body exceeds 200 KB' });
    const record = { name: body.name, day: body.day, at: body.at, contentType: body.contentType, body: body.body };
    await redis.set(`ops:report:${record.name}`, JSON.stringify(record), { ex: REPORT_TTL_SEC });
    return res.status(200).json({ success: true });
  }
  if (action === 'report' && req.method === 'GET') {
    const name = String(req.query?.name || '');
    if (!REPORT_NAMES.has(name)) return res.status(400).json({ success: false, error: 'name must be premarket, eod or journal' });
    const report = parse(await redis.get(`ops:report:${name}`)) ?? null;
    return res.status(200).json({ success: true, report });
  }
  if (action === 'ticks' && req.method === 'POST') {
    if (!isObj(body)) return res.status(400).json({ success: false, error: 'body object required' });
    if (!isDay(body.day)) return res.status(400).json({ success: false, error: 'valid day (YYYY-MM-DD) required' });
    if (body.device !== 'phone' && body.device !== 'iphone') return res.status(400).json({ success: false, error: 'device must be phone or iphone' });
    if (body.encoding !== 'gzip-base64') return res.status(400).json({ success: false, error: 'encoding must be gzip-base64' });
    if (!isFinNum(body.count) || body.count < 0) return res.status(400).json({ success: false, error: 'count must be a non-negative finite number' });
    if (typeof body.body !== 'string') return res.status(400).json({ success: false, error: 'body string required' });
    if (byteLen(body.body) > MAX_TICKS_BYTES) return res.status(400).json({ success: false, error: 'ticks body exceeds 900 KB' });
    // v1.2: the Android phone and the iPhone upload separately (ops:ticks:<device>:<day>)
    const record = { day: body.day, device: body.device, encoding: 'gzip-base64', count: body.count, body: body.body };
    await redis.set(`ops:ticks:${record.device}:${record.day}`, JSON.stringify(record), { ex: TICKS_TTL_SEC });
    return res.status(200).json({ success: true });
  }
  if (action === 'ticks' && req.method === 'GET') {
    const day = String(req.query?.day || '');
    if (!isDay(day)) return res.status(400).json({ success: false, error: 'valid day (YYYY-MM-DD) required' });
    const device = String(req.query?.device || 'phone');
    if (device !== 'phone' && device !== 'iphone') return res.status(400).json({ success: false, error: 'device must be phone or iphone' });
    const ticks = parse(await redis.get(`ops:ticks:${device}:${day}`)) ?? null;
    return res.status(200).json({ success: true, ticks });
  }

  return res.status(404).json({ success: false, error: `unknown action ${action}` });
}
