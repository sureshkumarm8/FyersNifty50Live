/**
 * PHONE LINK — publishes Today's Decision to the Vercel deployment and sends Web Push
 * notifications to the PWA on the trader's phones (Android + iPhone Home Screen app).
 *
 *   Mac (co-pilot) ──POST /api/ops-remote?action=decision──▶ Vercel (Upstash) ◀── phone PWA reads
 *   Mac ──web-push (VAPID)──▶ Google / Apple push service ──▶ phone notification
 *
 * Config (.env.local on the Mac; never sent anywhere except as noted):
 *   OPS_PUSH_KEY       shared secret; also set on Vercel and typed once on each phone
 *   VAPID_PUBLIC_KEY   published with the decision so the phone can subscribe
 *   VAPID_PRIVATE_KEY  stays on the Mac (signs the pushes)
 *   OPS_REMOTE_URL     default https://fyers-nifty50-live.vercel.app
 *
 * Read-only by design: it sends text to the phone. It never places, modifies or
 * closes an order (ml/opsNoOrders.test.ts).
 */
import webpush from 'web-push';
import { sendNotification } from '../services/notify.mjs';

const DEFAULT_URL = 'https://fyers-nifty50-live.vercel.app';
/** Republish an unchanged decision at least this often, so the phone can tell a live Mac from a dead one. */
export const REPUBLISH_MS = 30_000;
const SUBS_TTL_MS = 5 * 60_000;

export function createRemote({ env = process.env, fetchImpl = (...a) => globalThis.fetch(...a), wp = webpush, macNotify = sendNotification, now = () => Date.now(), log = console } = {}) {
  let vapidSet = null;
  let lastSig = null, lastAt = 0, inflight = false;
  let lastError = null, lastErrorLoggedAt = 0, lastPushAt = null, lastPublishAt = null;
  let subs = { at: 0, list: [] };

  const cfg = () => ({
    base: String(env.OPS_REMOTE_URL || DEFAULT_URL).replace(/\/+$/, ''),
    key: env.OPS_PUSH_KEY || '',
    pub: env.VAPID_PUBLIC_KEY || '',
    priv: env.VAPID_PRIVATE_KEY || ''
  });
  const fail = (what, err) => {
    lastError = `${what}: ${err?.message || err}`;
    if (now() - lastErrorLoggedAt > 5 * 60_000) { lastErrorLoggedAt = now(); log.warn?.(`[Remote] ${lastError}`); }
  };
  const call = async (action, method, body) => {
    const c = cfg();
    const r = await fetchImpl(`${c.base}/api/ops-remote?action=${action}`, {
      method,
      headers: { 'Content-Type': 'application/json', 'x-ops-key': c.key },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(8_000)
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.success === false) throw new Error(j.error || `HTTP ${r.status}`);
    return j;
  };

  /** Publish when the decision changed, or every REPUBLISH_MS as a heartbeat. */
  async function publish(decision, { force = false } = {}) {
    const c = cfg();
    if (!c.key || !decision) return false;
    const sig = JSON.stringify([decision.state, decision.title, decision.lines]);
    if (!force && sig === lastSig && now() - lastAt < REPUBLISH_MS) return false;
    if (inflight) return false;
    inflight = true;
    try {
      await call('decision', 'POST', { decision, vapidPublicKey: c.pub || null });
      lastSig = sig; lastAt = now(); lastPublishAt = lastAt; lastError = null;
      return true;
    } catch (err) { fail('publish', err); return false; }
    finally { inflight = false; }
  }

  async function subscriptions(fresh = false) {
    if (!fresh && now() - subs.at < SUBS_TTL_MS) return subs.list;
    const j = await call('subs', 'GET');
    subs = { at: now(), list: Array.isArray(j.subs) ? j.subs : [] };
    return subs.list;
  }

  /** One notification: macOS always; every subscribed phone when configured. */
  async function push(kind, title, body, { urgent = false, ttlSec = 600 } = {}) {
    try { macNotify(title, body); } catch { /* ignore */ }
    const c = cfg();
    if (!c.key || !c.pub || !c.priv) return { sent: 0, reason: 'not configured' };
    if (vapidSet !== c.pub) { wp.setVapidDetails(c.base, c.pub, c.priv); vapidSet = c.pub; }
    let list;
    try { list = await subscriptions(); } catch (err) { fail('subs', err); return { sent: 0, reason: lastError }; }
    const payload = JSON.stringify({ kind, title, body, urgent, tag: kind === 'go' ? 'go' : `ops-${kind}`, url: '/?decision=1', at: now() });
    let sent = 0;
    await Promise.all(list.map(async s => {
      try {
        await wp.sendNotification(s.subscription, payload, { TTL: Math.max(30, Math.round(ttlSec)), urgency: urgent ? 'high' : 'normal' });
        sent++;
      } catch (err) {
        if (err?.statusCode === 404 || err?.statusCode === 410) {
          try { await call('unsubscribe', 'POST', { endpoint: s.subscription.endpoint }); } catch { /* ignore */ }
          subs.at = 0;
        } else fail('push', err);
      }
    }));
    if (sent) lastPushAt = now();
    return { sent, of: list.length };
  }

  function status() {
    const c = cfg();
    return { configured: Boolean(c.key && c.pub && c.priv), publishing: Boolean(c.key), url: c.base, lastPublishAt, lastPushAt, phones: subs.list.length, lastError };
  }

  return { publish, push, subscriptions, status };
}

export const remote = createRemote();
