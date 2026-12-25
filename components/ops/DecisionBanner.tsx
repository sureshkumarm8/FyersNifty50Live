/**
 * TODAY'S DECISION banner — the one answer, on every tab, on the Mac and on the phones.
 *
 *   Mac (localhost):  reads GET /api/ops/copilot → decision (services/dayDecision.ts), and shows
 *                     the phone-link status (ops/remote.mjs) with a "test alert" button.
 *   Phone (Vercel):   reads GET /api/ops-remote?action=decision (published by the Mac), and sets
 *                     up Web Push for this phone. A decision older than STALE_REMOTE_MS means the
 *                     Mac stopped reporting: no alerts can come, so it says SKIP.
 *
 * Read-only: shows text and stores this phone's push subscription. No order path.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { fetchCopilot } from './CopilotPanel';
import type { DayDecision, Tone } from '../../services/dayDecision';

const KEY_STORE = 'ops.pushKey';
const STALE_REMOTE_MS = 120_000;
/**
 * The Mac's own server is reachable (vite proxies /api to it): localhost, loopback, a home-network
 * address or an mDNS name. There the banner reads the co-pilot directly and needs no key.
 */
export const isLocalHost = (host = typeof location !== 'undefined' ? location.hostname : '') =>
  ['localhost', '127.0.0.1', '::1', '[::1]'].includes(host)
  || /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host)
  || host.endsWith('.local');
/** Phones and tablets get the "connect this phone" form; a computer on the Vercel site only a small link. */
const isMobileDevice = () => typeof navigator !== 'undefined'
  && (/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches));
const DISMISS_STORE = 'ops.connectDismissed';

const TONE: Record<Tone, { box: string; badge: string; dot: string }> = {
  go: { box: 'border-emerald-400/60 bg-emerald-500/15', badge: 'bg-emerald-500 text-white', dot: 'bg-emerald-400' },
  wait: { box: 'border-slate-700 bg-slate-900/70', badge: 'bg-slate-700 text-slate-100', dot: 'bg-slate-400' },
  warn: { box: 'border-amber-400/50 bg-amber-500/10', badge: 'bg-amber-500 text-black', dot: 'bg-amber-400' },
  stop: { box: 'border-rose-400/50 bg-rose-500/10', badge: 'bg-rose-500 text-white', dot: 'bg-rose-400' },
  done: { box: 'border-sky-400/40 bg-sky-500/10', badge: 'bg-sky-500 text-white', dot: 'bg-sky-400' },
  off: { box: 'border-slate-800 bg-slate-900/50', badge: 'bg-slate-800 text-slate-300', dot: 'bg-slate-500' }
};
const LABEL: Record<string, string> = { CLOSED: 'CLOSED', PRE: 'PRE-OPEN', NO_DATA: 'NO DATA', WAITING: 'WAIT', GO: 'GO', MISSED: 'NO TRADE', IN_TRADE: 'IN TRADE', DONE: 'DONE', NO_TRADE: 'NO TRADE' };

/** "Fri 25 Dec" in IST: the day the decision belongs to. */
const dayLabel = (t: number) => new Date(t).toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata', weekday: 'short', day: 'numeric', month: 'short' });
const clock = (t: number) => new Date(t).toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false });
const marketHoursNow = () => {
  const d = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
  const m = d.getHours() * 60 + d.getMinutes();
  return d.getDay() !== 0 && d.getDay() !== 6 && m >= 9 * 60 && m <= 15 * 60 + 30;
};
const readKey = () => { try { return localStorage.getItem(KEY_STORE) || ''; } catch { return ''; } };
const writeKey = (k: string) => { try { k ? localStorage.setItem(KEY_STORE, k) : localStorage.removeItem(KEY_STORE); } catch { /* private mode */ } };

function urlB64ToUint8(b64: string) {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from([...raw].map(c => c.charCodeAt(0)));
}
const isStandalone = () => (typeof window !== 'undefined' && (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as any).standalone === true));
const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent);

interface RemoteRecord { decision: DayDecision | null; publishedAt: number | null; vapidPublicKey: string | null; serverNow: number }
interface RemoteStatus { configured: boolean; publishing: boolean; lastPublishAt: number | null; lastPushAt: number | null; phones: number; lastError: string | null }
interface SyncStatus { configured: boolean; lastPollAt: number | null; lastError: string | null; phone: { at: number; live: boolean } | null; iphone?: { at: number; live: boolean } | null }

async function fetchRemote(key: string): Promise<RemoteRecord> {
  const r = await fetch('/api/ops-remote?action=decision', { cache: 'no-store', headers: { 'x-ops-key': key } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.success === false) throw new Error(r.status === 401 ? 'Wrong key' : j.error || `HTTP ${r.status}`);
  return j;
}

export default function DecisionBanner() {
  const local = isLocalHost();
  const [decision, setDecision] = useState<DayDecision | null>(null);
  const [publishedAt, setPublishedAt] = useState<number | null>(null);
  const [skew, setSkew] = useState(0);
  const [vapid, setVapid] = useState<string | null>(null);
  const [key, setKey] = useState(readKey);
  const [keyDraft, setKeyDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [link, setLink] = useState<RemoteStatus | null>(null);
  const [syncState, setSyncState] = useState<SyncStatus | null>(null);
  const [pushState, setPushState] = useState<'unknown' | 'on' | 'off' | 'unsupported' | 'denied'>('unknown');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [expandDesktop, setExpandDesktop] = useState(false);
  const [dismissed, setDismissed] = useState(() => { try { return localStorage.getItem(DISMISS_STORE) === '1'; } catch { return false; } });
  const [, setTick] = useState(0);

  const load = useCallback(async () => {
    if (local) {
      const st = await fetchCopilot();
      // reachable but without a decision = a server started before Today's Decision existed
      if (st && (st as any).decision) { setDecision((st as any).decision); setError(null); }
      else setError(st ? 'Mac server is running older code: restart npm run dev' : 'Mac server not reachable: is npm run dev running?');
      return;
    }
    if (!key) return;
    try {
      const rec = await fetchRemote(key);
      setDecision(rec.decision); setPublishedAt(rec.publishedAt); setVapid(rec.vapidPublicKey);
      setSkew(rec.serverNow - Date.now()); setError(null);
    } catch (e: any) {
      setError(e.message);
      if (e.message === 'Wrong key') { writeKey(''); setKey(''); }
    }
  }, [local, key]);

  // poll: 5 s on the Mac, 10 s on the phone; refresh when the app comes back to the front
  useEffect(() => {
    load();
    const id = setInterval(load, local ? 5_000 : 10_000);
    const vis = () => { if (document.visibilityState === 'visible') load(); };
    document.addEventListener('visibilitychange', vis);
    const onMsg = (e: MessageEvent) => { if (e.data?.type === 'ops-decision-refresh') { load(); setOpen(true); } };
    navigator.serviceWorker?.addEventListener?.('message', onMsg);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', vis); navigator.serviceWorker?.removeEventListener?.('message', onMsg); };
  }, [load, local]);

  // 1-s tick for the GO countdown and the "as of" age
  useEffect(() => { const id = setInterval(() => setTick(t => t + 1), 1_000); return () => clearInterval(id); }, []);

  // opened from a notification
  useEffect(() => { if (new URLSearchParams(location.search).get('decision')) setOpen(true); }, []);

  // Mac: phone-link & device-sync status
  useEffect(() => {
    if (!local) return;
    const get = () => fetch('/api/ops/remote', { cache: 'no-store' }).then(r => (r.ok ? r.json() : null)).then(setLink).catch(() => {});
    const getSync = () => fetch('/api/ops/sync', { cache: 'no-store' }).then(r => (r.ok ? r.json() : null)).then(setSyncState).catch(() => {});
    fetch('/api/ops/remote?fresh=1', { cache: 'no-store' }).then(r => (r.ok ? r.json() : null)).then(setLink).catch(() => {});
    getSync();
    const id = setInterval(() => { get(); getSync(); }, 30_000);
    return () => clearInterval(id);
  }, [local]);

  // phone: is push on for this device?
  useEffect(() => {
    if (local) return;
    (async () => {
      if (!('serviceWorker' in navigator) || !('PushManager' in window) || typeof Notification === 'undefined') { setPushState('unsupported'); return; }
      if (Notification.permission === 'denied') { setPushState('denied'); return; }
      try {
        const reg = await navigator.serviceWorker.getRegistration();
        const sub = await reg?.pushManager.getSubscription();
        setPushState(sub && Notification.permission === 'granted' ? 'on' : 'off');
      } catch { setPushState('off'); }
    })();
  }, [local, key]);

  async function enablePush() {
    setBusy(true); setNote(null);
    try {
      if (!vapid) throw new Error('The Mac has not published its push key yet (VAPID_PUBLIC_KEY). Open the app on the Mac first.');
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') { setPushState(perm === 'denied' ? 'denied' : 'off'); throw new Error('Notifications not allowed.'); }
      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64ToUint8(vapid) });
      const label = isIOS() ? 'iPhone' : /Android/.test(navigator.userAgent) ? 'Android' : 'Browser';
      const r = await fetch('/api/ops-remote?action=subscribe', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-ops-key': key }, body: JSON.stringify({ subscription: sub.toJSON(), label }) });
      if (!r.ok) throw new Error(`Could not register this phone (HTTP ${r.status}).`);
      setPushState('on'); setNote('Alerts are on for this phone. Send a test from the Mac banner.');
    } catch (e: any) { setNote(e.message); }
    finally { setBusy(false); }
  }

  async function testPush() {
    setBusy(true); setNote(null);
    try {
      const r = await fetch('/api/ops/remote-test', { method: 'POST' });
      const j = await r.json();
      setLink(j.status ?? link);
      setNote(j.sent ? `Test sent to ${j.sent} of ${j.of} phone(s).` : `Not sent: ${j.reason ?? j.status?.lastError ?? 'no phones subscribed yet'}`);
    } catch (e: any) { setNote(e.message); }
    finally { setBusy(false); }
  }

  // ---------- computer on the Vercel site without a key: one dismissible line, not the phone form
  if (!local && !key && !isMobileDevice() && !expandDesktop) {
    if (dismissed) return null;
    return (
      <div className="mx-4 mt-3 flex items-center gap-3 rounded-xl border border-slate-800 bg-slate-900/60 px-3 py-1.5 text-[11px] text-slate-400">
        <span className="flex-1">Today's Decision lives on the Mac (<span className="font-mono">localhost:5173</span>). Viewing the Vercel site?</span>
        <button type="button" onClick={() => setExpandDesktop(true)} className="font-bold text-sky-300 hover:text-sky-200">Connect with key</button>
        <button type="button" aria-label="Dismiss" onClick={() => { try { localStorage.setItem(DISMISS_STORE, '1'); } catch { /* private mode */ } setDismissed(true); }} className="text-slate-500 hover:text-slate-300">✕</button>
      </div>
    );
  }

  // ---------- phone without a key: one small connect bar
  if (!local && !key) {
    return (
      <div className="mx-4 mt-3 rounded-xl border border-slate-700 bg-slate-900/80 p-3 text-xs text-slate-200">
        <div className="font-bold text-slate-100 mb-1">Today's Decision · connect this phone</div>
        <div className="text-slate-400 mb-2">Enter the OPS key from the Mac (<span className="font-mono">.env.local → OPS_PUSH_KEY</span>). Typed once, kept on this phone.</div>
        <form className="flex gap-2" onSubmit={e => { e.preventDefault(); const k = keyDraft.trim(); if (k) { writeKey(k); setKey(k); setKeyDraft(''); } }}>
          <input value={keyDraft} onChange={e => setKeyDraft(e.target.value)} type="password" autoComplete="off" placeholder="OPS key" className="flex-1 min-w-0 rounded-lg bg-slate-950 border border-slate-700 px-2 py-1.5 font-mono" />
          <button className="rounded-lg bg-blue-600 px-3 py-1.5 font-bold text-white">Connect</button>
        </form>
        {error && <div className="mt-2 text-rose-300">{error}</div>}
      </div>
    );
  }

  // ---------- what to show
  const now = Date.now() + skew;
  const remoteStale = !local && publishedAt !== null && now - publishedAt > STALE_REMOTE_MS;
  let d: DayDecision | null = decision;
  let tone: Tone = d?.tone ?? 'off';
  let label = d ? LABEL[d.state] ?? d.state : '…';
  let title = d?.title ?? (error ? error : 'Loading Today\'s Decision…');
  let lines = d?.lines ?? [];
  if (remoteStale && marketHoursNow()) {
    tone = 'warn'; label = 'MAC OFFLINE';
    title = `Mac not reporting since ${clock(publishedAt!)} · treat today as SKIP`;
    lines = ['No alerts can come while the Mac is asleep, off, or the app tab is closed.', ...(d ? [`Last answer: ${d.title}`] : [])];
  } else if (!local && !decision && !error) {
    title = 'Waiting for the Mac to publish…';
  }
  const goLeft = d?.state === 'GO' && d.go ? Math.max(0, d.go.validUntil - now) : null;
  const urgent = tone === 'go' || tone === 'warn' || tone === 'stop' || d?.state === 'IN_TRADE';
  const expanded = open || urgent;
  const T = TONE[tone];

  return (
    <div className={`mx-4 mt-3 rounded-xl border ${T.box} text-slate-100 shadow-lg`}>
      <button type="button" onClick={() => setOpen(o => !o)} className="w-full flex items-center gap-2 px-3 py-2 text-left">
        <span className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-black tracking-wide ${T.badge}`}>{label}</span>
        <span className="flex-1 min-w-0 truncate text-sm font-bold">{title}</span>
        {goLeft !== null && (
          <span className={`shrink-0 font-mono text-lg font-black ${goLeft < 60_000 ? 'text-amber-300' : 'text-emerald-300'}`}>
            {goLeft > 0 ? `${Math.floor(goLeft / 60_000)}:${String(Math.floor((goLeft % 60_000) / 1000)).padStart(2, '0')}` : 'closed'}
          </span>
        )}
        {d && <span className="shrink-0 text-[11px] font-semibold text-slate-400">{dayLabel(local ? d.asOf : publishedAt ?? d.asOf)}</span>}
        <span className={`shrink-0 h-2 w-2 rounded-full ${T.dot} ${urgent ? 'animate-pulse' : ''}`} />
      </button>
      {expanded && (
        <div className="px-3 pb-3 -mt-1 text-xs space-y-1">
          {lines.map((l, i) => <div key={i} className={i === 0 ? 'text-slate-100 font-semibold' : 'text-slate-300'}>{l}</div>)}
          <div className="pt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
            {d && <span>{dayLabel(local ? d.asOf : publishedAt ?? d.asOf)} · as of {clock(local ? d.asOf : publishedAt ?? d.asOf)}{d.spot ? ` · Nifty ${Math.round(d.spot).toLocaleString('en-IN')}` : ''}</span>}
            {local && link && (
              link.configured
                ? <span>📱 {link.phones} phone(s){link.lastPublishAt ? ` · published ${Math.max(0, Math.round((Date.now() - link.lastPublishAt) / 1000))}s ago` : ''}{link.lastError ? ` · ⚠ ${link.lastError}` : ''}</span>
                : <span>📱 phone alerts not configured (OPS_PUSH_KEY / VAPID keys in .env.local)</span>
            )}
            {local && link?.configured && <button type="button" disabled={busy} onClick={testPush} className="rounded border border-slate-600 px-2 py-0.5 text-slate-300 hover:text-white">Send test alert</button>}
            {local && syncState?.configured && syncState.phone && (
              <span>{syncState.phone.live ? '📱 Phone live' : `Phone offline since ${clock(syncState.phone.at)}`}</span>
            )}
            {local && syncState?.configured && syncState.iphone && (
              <span>{syncState.iphone.live ? '📱 iPhone live' : `iPhone offline since ${clock(syncState.iphone.at)}`}</span>
            )}
            {!local && pushState === 'on' && <span>🔔 alerts on</span>}
            {!local && pushState === 'off' && (isIOS() && !isStandalone()
              ? <span className="text-amber-300">iPhone: Share → Add to Home Screen, open from the icon, then enable alerts.</span>
              : <button type="button" disabled={busy} onClick={enablePush} className="rounded bg-blue-600 px-2 py-0.5 font-bold text-white">Enable alerts on this phone</button>)}
            {!local && pushState === 'denied' && <span className="text-amber-300">Notifications are blocked for this app in the phone's settings.</span>}
            {!local && pushState === 'unsupported' && <span className="text-amber-300">This browser cannot receive push. iPhone: iOS 16.4+ and the Home Screen app.</span>}
            {!local && <button type="button" onClick={() => { writeKey(''); setKey(''); }} className="underline">change key</button>}
          </div>
          {note && <div className="text-[11px] text-amber-200">{note}</div>}
        </div>
      )}
    </div>
  );
}
