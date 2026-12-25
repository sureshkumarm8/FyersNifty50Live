/**
 * DEVICE SYNC CLIENT (Mac side) — implements SYNC_PROTOCOL.md v1 against /api/ops-remote.
 *
 * Best-effort by design: never throws to callers, throttles error logs to once per 5 min,
 * and never logs OPS_PUSH_KEY. Without OPS_PUSH_KEY the Mac simply runs alone.
 */
import os from 'node:os';
import { istDateStr } from './time.mjs';

const DEFAULT_URL = 'https://fyers-nifty50-live.vercel.app';
const PRESENCE_LIVE_MS = 90_000;
const ERROR_LOG_EVERY_MS = 5 * 60_000;

const rand4 = () => Math.random().toString(36).slice(2, 6).padEnd(4, '0');

export function createSync({
  env = process.env,
  fetchImpl = (...a) => globalThis.fetch(...a),
  now = () => Date.now(),
  deviceId = `mac-${os.hostname()}`,
  log = console
} = {}) {
  let cursorDay = null;
  let cursor = 0;
  const seen = new Set();
  let lastPollAt = null;
  let lastError = null;
  let lastErrorLoggedAt = -Infinity;
  let peer = { phone: null, iphone: null, serverNow: null, fetchedAt: null };

  const cfg = () => ({
    base: String(env.OPS_REMOTE_URL || DEFAULT_URL).replace(/\/+$/, ''),
    key: env.OPS_PUSH_KEY || ''
  });

  const safeMsg = (err, key) => {
    let msg = String(err?.message || err);
    if (key) msg = msg.split(key).join('[redacted]');
    return msg;
  };

  const fail = (what, err, key) => {
    lastError = `${what}: ${safeMsg(err, key)}`;
    const t = now();
    if (t - lastErrorLoggedAt >= ERROR_LOG_EVERY_MS) {
      lastErrorLoggedAt = t;
      log.warn?.(`[Sync] ${lastError}`);
    }
  };

  const call = async (query, method, body) => {
    const c = cfg();
    const r = await fetchImpl(`${c.base}/api/ops-remote?action=${query}`, {
      method,
      headers: { 'Content-Type': 'application/json', 'x-ops-key': c.key },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(8_000)
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.success === false) throw new Error(j.error || `HTTP ${r.status}`);
    return j;
  };

  const ensureDay = (d) => {
    if (d !== cursorDay) {
      cursorDay = d;
      cursor = 0;
      seen.clear();
    }
  };

  async function postEvent(type, data) {
    const c = cfg();
    if (!c.key) return null;
    const at = now();
    const day = istDateStr(at);
    const event = {
      id: `${at}-mac-${rand4()}`,
      v: 1,
      day,
      at,
      device: 'mac',
      deviceId,
      type,
      data
    };
    try {
      const j = await call('event', 'POST', { event });
      lastError = null;
      return { seq: j.seq, event };
    } catch (err) {
      fail('postEvent', err, c.key);
      return null;
    }
  }

  async function pollEvents(targetDay) {
    const c = cfg();
    if (!c.key) return [];
    const d = targetDay || istDateStr(now());
    ensureDay(d);
    try {
      const j = await call(`events&day=${encodeURIComponent(d)}&since=${cursor}`, 'GET');
      if (Number.isInteger(j.next) && j.next >= cursor) cursor = j.next;
      const incoming = Array.isArray(j.events) ? j.events : [];
      const out = [];
      for (const ev of incoming) {
        if (!ev || typeof ev.id !== 'string') continue;
        if (seen.has(ev.id)) continue;
        seen.add(ev.id);
        if (ev.deviceId === deviceId) continue;
        out.push(ev);
      }
      lastPollAt = now();
      lastError = null;
      return out;
    } catch (err) {
      fail('pollEvents', err, c.key);
      return [];
    }
  }

  async function postPresence(p) {
    const c = cfg();
    if (!c.key || !p) return false;
    try {
      await call('presence', 'POST', {
        device: 'mac',
        deviceId,
        at: now(),
        feed: {
          live: Boolean(p.feed?.live),
          lastTickAt: Number.isFinite(p.feed?.lastTickAt) ? p.feed.lastTickAt : null,
          ticks: Number.isFinite(p.feed?.ticks) ? p.feed.ticks : 0
        },
        decision: p.decision ? { state: String(p.decision.state), title: String(p.decision.title) } : null,
        app: String(p.app || 'mac-web')
      });
      lastError = null;
      return true;
    } catch (err) {
      fail('postPresence', err, c.key);
      return false;
    }
  }

  async function getPresence() {
    const c = cfg();
    if (!c.key) return null;
    try {
      const j = await call('presence', 'GET');
      const serverNow = Number.isFinite(j.serverNow) ? j.serverNow : now();
      peer = { phone: j.phone ?? null, iphone: j.iphone ?? null, serverNow, fetchedAt: now() };
      lastError = null;
      return { mac: j.mac ?? null, phone: j.phone ?? null, iphone: j.iphone ?? null, serverNow };
    } catch (err) {
      fail('getPresence', err, c.key);
      return null;
    }
  }

  async function postReport(name, contentType, body, day = istDateStr(now())) {
    const c = cfg();
    if (!c.key) return false;
    try {
      await call('report', 'POST', { name, day, at: now(), contentType, body });
      lastError = null;
      return true;
    } catch (err) {
      fail('postReport', err, c.key);
      return false;
    }
  }

  async function getTicks(day = istDateStr(now()), device = 'phone') {
    const c = cfg();
    if (!c.key) return null;
    try {
      const j = await call(`ticks&day=${encodeURIComponent(day)}&device=${device === 'iphone' ? 'iphone' : 'phone'}`, 'GET');
      lastError = null;
      return j.ticks ?? null;
    } catch (err) {
      fail('getTicks', err, c.key);
      return null;
    }
  }

  function status() {
    const c = cfg();
    const t = now();
    const estServerNow = peer.serverNow !== null && peer.fetchedAt !== null ? peer.serverNow + (t - peer.fetchedAt) : t;
    // v1.2: the Android phone and the iPhone report presence separately; each is live within 90 s
    const withLive = p => (p ? { ...p, live: Boolean(p.feed?.live && Number.isFinite(p.at) && (estServerNow - p.at) <= PRESENCE_LIVE_MS) } : null);
    return {
      configured: Boolean(c.key),
      deviceId,
      lastPollAt,
      lastError,
      phone: withLive(peer.phone),
      iphone: withLive(peer.iphone),
      serverNow: peer.serverNow
    };
  }

  return { postEvent, pollEvents, postPresence, getPresence, postReport, getTicks, status };
}

export const sync = createSync();
