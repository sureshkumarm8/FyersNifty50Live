/**
 * MANUAL TRADING — the decision cockpit for the trader's own wall trades.
 *
 *   Decision        one word + one line: what your system sees right now (never advice)
 *   Wall map        per-strike put/call OI around price, floor/ceiling, writers' change
 *   Setup steppers  at wall → stalling → turning → confirmed, for each side
 *   On track?       your record vs your 75% goal and your rules, honest about sample size
 *   Plan the trade  the 5-line checklist that checks itself, with a risk/reward bar
 *   Trail · events  trail once the target is hit; today's setup timeline
 *   Journal         paste Kite's Executed lines → trade, best/worst move, journal row
 *
 * Read-only towards the engines and the broker. Writes only the `manual` journal
 * stream and a per-day trade counter in localStorage.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MarketSnapshot } from '../../types';
import { LiveTick, tickCadenceSec, ticksForSetup } from '../../services/liveTicks';
import { historyRow, WallHistoryRow } from '../../services/wallHistory';
import WallHistory from './WallHistory';
import WallDecisionPanel from './WallDecisionPanel';
import { sideDecision } from '../../services/wallDecision';
import { wallContext } from '../../services/oiWalls';
import {
  Bar, SetupEvent, SetupState, WallsAt, fiveMinuteTrend, initialSetupState, stepWallSetup, toFiveMinuteBars, toMinuteBars, trailLevel
} from '../../services/wallSetup';
import { DEFAULT_CHARGES, Product, Side, checkTicket } from '../../services/tradeTicket';
import {
  EXIT_DRIVERS, Feelings, SETUP_TYPES, journalRow, measureExcursion, missingFields, pairRoundTrips, parseExecutedOrders, rulesText, scoreRules, stopProblem
} from '../../services/manualJournal';
import { entryContext } from '../../services/entryContext';
import { niftyOpenToday, resolveDayOpen } from '../../services/dayOpen';
import { OI_WINDOWS, OiChangeRow, OiWindow, oiChange } from '../../services/oiChange';
import { dayLock, stopGuard, WatchedTrade } from '../../services/tradeGuard';
import { entryGate, leanWall, quickPlan } from '../../services/entryGate';
import { deriveManualDecision, marketPhase, onTrack, RecordTrade, Tone } from '../../services/manualDecision';
import { fetchOpsState } from '../../services/opsClient';
import { logJournal } from '../../services/journal';

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------
const istDay = (t = Date.now()) => new Date(t).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const hhmm = (t: number) => new Date(t).toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' });
const istMin = (t: number) => { const [h, m] = hhmm(t).split(':').map(Number); return h * 60 + m; };
const istWeekday = (t = Date.now()) => new Date(new Date(t).toLocaleString('en-US', { timeZone: 'Asia/Kolkata' })).getDay();
const fmt = (x: number | null | undefined, d = 0) => (x === null || x === undefined || !Number.isFinite(x) ? '—' : x.toLocaleString('en-IN', { maximumFractionDigits: d, minimumFractionDigits: d }));
const rupees = (x: number) => `${x < 0 ? '−' : '+'}₹${Math.abs(x).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
const store = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } }
};

const TONE: Record<Tone, { ring: string; glow: string; text: string; chip: string; dot: string }> = {
  slate: { ring: 'border-slate-700/80', glow: 'from-slate-500/10', text: 'text-slate-200', chip: 'bg-slate-700/60 text-slate-200', dot: 'bg-slate-400' },
  sky: { ring: 'border-sky-500/40', glow: 'from-sky-500/15', text: 'text-sky-200', chip: 'bg-sky-500/20 text-sky-200', dot: 'bg-sky-400' },
  amber: { ring: 'border-amber-500/40', glow: 'from-amber-500/15', text: 'text-amber-200', chip: 'bg-amber-500/20 text-amber-200', dot: 'bg-amber-400' },
  emerald: { ring: 'border-emerald-500/50', glow: 'from-emerald-500/20', text: 'text-emerald-200', chip: 'bg-emerald-500/20 text-emerald-200', dot: 'bg-emerald-400' },
  rose: { ring: 'border-rose-500/45', glow: 'from-rose-500/15', text: 'text-rose-200', chip: 'bg-rose-500/20 text-rose-200', dot: 'bg-rose-400' },
  violet: { ring: 'border-violet-500/45', glow: 'from-violet-500/20', text: 'text-violet-200', chip: 'bg-violet-500/20 text-violet-200', dot: 'bg-violet-400' }
};
const VERDICT_WORD: Record<string, string> = { GO: '✓ confirmed', READY: '◎ trigger set', WATCH: '◌ at the wall', AVOID: '✕ skip', NONE: 'no setup' };

function beep(freq: number) {
  try {
    const Ctx = (window as any).AudioContext || (window as any).webkitAudioContext;
    const ctx = new Ctx();
    const o = ctx.createOscillator(); const g = ctx.createGain();
    o.frequency.value = freq; o.connect(g); g.connect(ctx.destination);
    g.gain.setValueAtTime(0.15, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.5);
    o.start(); o.stop(ctx.currentTime + 0.5);
  } catch { /* audio blocked until the page has been clicked */ }
}
function notify(title: string, body: string) {
  try { if (typeof Notification !== 'undefined' && Notification.permission === 'granted') new Notification(title, { body }); } catch { /* ignore */ }
}
function nextOpenLabel(now = Date.now()) {
  const wd = istWeekday(now), m = istMin(now);
  let add = m < 9 * 60 + 15 && wd >= 1 && wd <= 5 ? 0 : 1;
  let d = (wd + add) % 7;
  while (d === 0 || d === 6) { add++; d = (wd + add) % 7; }
  return `Opens ${add === 0 ? 'today' : add === 1 ? 'tomorrow' : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d]} 09:15`;
}

/**
 * The panel's verdict on a confirmation, as it read at the moment the bar closed: the same
 * sideDecision the live panel runs, fed only what was known then (bars, ladders and the
 * breadth of the latest snapshot up to `now`). GO = allowed; AVOID = blocked, with why.
 */
function verdictAtConfirm(
  side: Side, now: number, spot: number, state: SetupState, events: SetupEvent[], walls: WallsAt,
  bars: Bar[], ticks: LiveTick[], laddered: LiveTick[], historyNewestFirst: MarketSnapshot[]
): { allowed: boolean; why: string } {
  const dayOpen = resolveDayOpen(niftyOpenToday(now), ticks);
  const fiveMinBars = toFiveMinuteBars(bars.filter(b => b.t < now)).filter(b => b.t + 300_000 <= now);
  const snap = historyNewestFirst.find(s => typeof s.timestamp === 'number' && s.timestamp <= now && Number.isFinite(s.adv) && Number.isFinite(s.dec));
  const adv = snap && snap.adv + snap.dec > 0 ? snap.adv : null;
  const dec = snap && snap.adv + snap.dec > 0 ? snap.dec : null;
  const ladderTicks = ticks.filter(t => t.t <= now);
  const ladderNow = [...laddered].reverse().find(t => t.t <= now)?.oiLadder ?? null;
  const d = sideDecision({
    side, now, spot, state, events, walls, ladderNow,
    day: { open: dayOpen, adv, dec, fiveMinCloses: fiveMinBars.slice(-3).map(b => b.c) },
    context: entryContext({
      side, now, spot, dayOpen, fiveMinBars, ladderTicks,
      supportWall: side === 'LONG' ? walls.floor ?? null : walls.ceiling ?? null,
      events, adv, dec
    })
  });
  return { allowed: d.verdict === 'GO', why: d.verdict === 'GO' ? 'panel said GO' : d.blockers.join(' · ') || 'blocked' };
}

/**
 * Runs the wall-setup machine over today's prices. Pure function of its inputs.
 * Bars come from every live tick (liveTicks), not just the one-per-minute history rows:
 * a bar from a single reading has no real high/low, so a dip through a wall inside the
 * minute was invisible (2026-12-04 replay: "LONG CONFIRMED @25600" at 09:16 on per-minute
 * rows, "25600 FAILED" at 09:17 on the real ticks).
 */
function runSetup(historyNewestFirst: MarketSnapshot[], liveTicks: LiveTick[] = []) {
  const today = istDay();
  const ticks = ticksForSetup(
    historyNewestFirst,
    liveTicks,
    t => istDay(t) === today && istMin(t) >= 9 * 60 && istMin(t) <= 15 * 60 + 30
  );
  const allBars = toMinuteBars(ticks).filter(b => istMin(b.t) >= 9 * 60 + 15);
  const currentMinute = Math.floor(Date.now() / 60_000) * 60_000;
  const bars = allBars.filter(b => b.t < currentMinute);
  const laddered = ticks.filter(t => t.oiLadder);
  const wallsAt = (t: number): WallsAt | null => {
    const hist: { timestamp: number; oiLadder: string }[] = [];
    for (let i = laddered.length - 1; i >= 0 && hist.length < 20; i--) {
      if (laddered[i].t <= t) hist.push({ timestamp: laddered[i].t, oiLadder: laddered[i].oiLadder! });
    }
    if (!hist.length || t - hist[0].timestamp > 5 * 60_000) return null;
    const spot = ticks.filter(x => x.t <= t).pop()?.spot;
    if (!spot) return null;
    const w = wallContext(hist, spot, 5);
    return { floor: w.floor, floorOIChangePct: w.floorOIChangePct, ceiling: w.ceiling, ceilingOIChangePct: w.ceilingOIChangePct };
  };
  const state = initialSetupState();
  const events: SetupEvent[] = [];
  const rows: WallHistoryRow[] = [];
  let walls: WallsAt | null = null;
  for (const b of bars) {
    const w = wallsAt(b.t + 59_999);
    if (!w) continue;
    walls = w;
    const ev = stepWallSetup(state, b, w);
    events.push(...ev);
    const row = historyRow(b, w, state, ev);
    for (const e of ev) {
      if (e.stage !== 'CONFIRMED') continue;
      const v = verdictAtConfirm(e.side, b.t + 60_000, e.spot, state, events, w, bars, ticks, laddered, historyNewestFirst);
      row.verdicts = { ...row.verdicts, [e.side]: v };
    }
    rows.push(row);
  }
  const fives = toFiveMinuteBars(bars).filter(b => b.t + 300_000 <= currentMinute);
  return { state, events, rows, walls, bars, trend: fiveMinuteTrend(fives), ticks, hasLadder: laddered.length > 0, lastLadder: laddered[laddered.length - 1]?.oiLadder ?? null };
}

// ---------------------------------------------------------------------------
// building blocks
// ---------------------------------------------------------------------------
/** A numbered step of the journal form. */
const Step: React.FC<{ n: number; title: string; sub?: string; children: React.ReactNode }> = ({ n, title, sub, children }) => (
  <div className="flex gap-3">
    <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-sky-500/15 text-[11px] font-black text-sky-300">{n}</div>
    <div className="min-w-0 flex-1">
      <div className="mb-1.5 text-[12.5px] font-bold text-slate-200">{title}{sub && <span className="ml-2 text-[10.5px] font-normal text-slate-500">{sub}</span>}</div>
      {children}
    </div>
  </div>
);

/** A one-tap choice. */
const Chip: React.FC<{ on: boolean; onClick: () => void; title?: string; tone?: 'emerald' | 'amber'; children: React.ReactNode }> = ({ on, onClick, title, tone = 'emerald', children }) => (
  <button type="button" title={title} onClick={onClick}
    className={`rounded-lg px-2.5 py-1.5 text-[11.5px] font-semibold transition ${on ? (tone === 'amber' ? 'bg-amber-500/20 text-amber-200 ring-1 ring-amber-500/50' : 'bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-500/50') : 'bg-slate-900 text-slate-400 hover:text-slate-200'}`}>
    {children}
  </button>
);

/**
 * A section. With `id` it can be collapsed: the header toggles it, the choice is remembered
 * per card, and `summary` shows a one-line read in the header while it is closed.
 * `forceOpen` overrides the remembered choice (e.g. the trail while trailing).
 */
const Card: React.FC<{
  title?: React.ReactNode; right?: React.ReactNode; className?: string; children: React.ReactNode;
  id?: string; defaultOpen?: boolean; summary?: React.ReactNode; forceOpen?: boolean;
}> = ({ title, right, className = '', children, id, defaultOpen = true, summary, forceOpen }) => {
  const key = id ? `manual_card_${id}` : null;
  const [stored, setStored] = useState<boolean>(() => {
    if (!key) return true;
    const v = store.get(key);
    return v === null ? defaultOpen : v === 'open';
  });
  const open = forceOpen || stored;
  const toggle = () => { if (!key || forceOpen) return; const next = !stored; setStored(next); store.set(key, next ? 'open' : 'closed'); };
  return (
    <section className={`rounded-2xl border border-white/[0.06] bg-gradient-to-b from-slate-900/80 to-slate-950/60 p-4 shadow-[0_8px_30px_-12px_rgba(0,0,0,0.6)] ${className}`}>
      {(title || right) && (
        <div className={`flex items-center justify-between gap-2 ${open ? 'mb-3' : ''}`}>
          {key ? (
            <button type="button" onClick={toggle} aria-expanded={open} disabled={forceOpen}
              className="group flex min-w-0 items-center gap-2 text-left">
              <span aria-hidden className={`inline-block text-[10px] text-slate-500 transition-transform group-hover:text-slate-300 ${open ? 'rotate-90' : ''}`}>▶</span>
              <h2 className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-400 group-hover:text-slate-200">{title}</h2>
              {!open && summary && <span className="truncate text-[11.5px] font-medium normal-case tracking-normal text-slate-300">· {summary}</span>}
            </button>
          ) : (
            <h2 className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-400">{title}</h2>
          )}
          {open && right}
        </div>
      )}
      {open && children}
    </section>
  );
};

const Pill: React.FC<{ ok: boolean | null; children: React.ReactNode; title?: string }> = ({ ok, children, title }) => (
  <span title={title} className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-medium ${ok === null ? 'bg-slate-800/80 text-slate-400' : ok ? 'bg-emerald-500/10 text-emerald-300' : 'bg-amber-500/10 text-amber-300'}`}>
    <span className={`h-1.5 w-1.5 rounded-full ${ok === null ? 'bg-slate-500' : ok ? 'bg-emerald-400' : 'bg-amber-400'}`} />{children}
  </span>
);

/** Per-strike OI around price, like the Sensibull glance, with floor/ceiling and price marked. */
const HATCH_PUT = 'repeating-linear-gradient(135deg, rgba(16,185,129,0.85) 0 3px, rgba(16,185,129,0.35) 3px 6px)';
const HATCH_CALL = 'repeating-linear-gradient(135deg, rgba(244,63,94,0.85) 0 3px, rgba(244,63,94,0.35) 3px 6px)';
const lakh = (x: number) => `${(x / 1e5).toFixed(Math.abs(x) < 1e6 ? 1 : 0)}L`;
const signedLakh = (x: number) => `${x > 0 ? '+' : x < 0 ? '−' : '±'}${lakh(Math.abs(x))}`;

/**
 * One side's bar, drawn from the strike column outward like Sensibull's OI change:
 * solid = OI held through the window, hatched = added, hollow outline = removed.
 */
const OiBar: React.FC<{ now: number; then: number | null; max: number; side: 'put' | 'call' }> = ({ now, then, max, side }) => {
  const pct = (x: number) => `${(x / max) * 100}%`;
  const solid = then === null ? now : Math.min(now, then);
  const added = then !== null && now > then ? now - then : 0;
  const removed = then !== null && then > now ? then - now : 0;
  const anchor = side === 'put' ? 'right' : 'left';
  const solidCls = side === 'put' ? 'bg-emerald-500/75' : 'bg-rose-500/75';
  const ring = side === 'put' ? 'border-emerald-400/80' : 'border-rose-400/80';
  return (
    <div className={`relative h-3.5 w-full overflow-hidden ${side === 'put' ? 'rounded-l' : 'rounded-r'} bg-slate-800/40`}>
      <div className={`absolute h-full ${solidCls}`} style={{ [anchor]: 0, width: pct(solid) }} />
      {added > 0 && <div className="absolute h-full" style={{ [anchor]: pct(solid), width: pct(added), background: side === 'put' ? HATCH_PUT : HATCH_CALL }} />}
      {removed > 0 && <div className={`absolute h-full border ${ring}`} style={{ [anchor]: pct(now), width: pct(removed) }} />}
    </div>
  );
};

const WallMap: React.FC<{ ticks: LiveTick[] | null; now: number; spot: number | null; walls: WallsAt | null }> = ({ ticks, now, spot, walls }) => {
  const [win, setWin] = useState<OiWindow>(() => (store.get('manual_oi_window') as OiWindow) || '5m');
  const pick = (x: OiWindow) => { setWin(x); store.set('manual_oi_window', x); };
  const change = useMemo(() => oiChange(ticks ?? [], win, now), [ticks, win, now]);
  const rows = useMemo(() => (spot === null ? [] : change.rows.filter(r => Math.abs(r.strike - spot) <= 250).sort((a, b) => b.strike - a.strike)), [change, spot]);
  if (!rows.length) {
    return <div className="flex h-56 items-center justify-center rounded-xl border border-dashed border-slate-800 text-[12px] text-slate-500">No OI ladder yet. The map appears with live data from 09:00.</div>;
  }
  const max = Math.max(...rows.map(r => Math.max(r.putOI, r.callOI, r.putThen ?? 0, r.callThen ?? 0)), 1);
  const priceIdx = rows.findIndex(r => r.strike < (spot ?? 0));
  const has = change.thenT !== null;
  const sum = (f: (r: OiChangeRow) => number | null) => rows.reduce((a, r) => a + (f(r) ?? 0), 0);
  const dPut = has ? sum(r => r.putThen === null ? null : r.putOI - r.putThen) : 0;
  const dCall = has ? sum(r => r.callThen === null ? null : r.callOI - r.callThen) : 0;
  const ageSec = change.nowT !== null ? Math.max(0, Math.round((now - change.nowT) / 1000)) : null;
  return (
    <div className="font-mono text-[10.5px]">
      <div className="mb-2 flex flex-wrap items-center gap-1.5 font-sans">
        <span className="text-[10px] text-slate-500">change over</span>
        {OI_WINDOWS.map(o => (
          <button key={o.id} onClick={() => pick(o.id)}
            className={`rounded-md px-2 py-0.5 text-[10.5px] font-semibold transition ${win === o.id ? 'bg-sky-500/20 text-sky-200 ring-1 ring-sky-500/50' : 'bg-slate-900 text-slate-400 hover:text-slate-200'}`}>{o.label}</button>
        ))}
        <span className="ml-auto text-[10px] text-slate-500" title="The ladder is a new snapshot about once a minute">
          {has ? `${hhmm(change.thenT!)} → ${hhmm(change.nowT!)}` : 'no ladder that old yet'}{ageSec !== null ? ` · ${ageSec}s ago` : ''}
        </span>
      </div>
      <div className="mb-1 grid grid-cols-[1fr_64px_1fr] text-[9.5px] uppercase tracking-wider text-slate-500">
        <span className="pr-2 text-right">put OI · floor</span><span className="text-center">strike</span><span className="pl-2">call OI · ceiling</span>
      </div>
      <div className="space-y-[3px]">
        {rows.map((r, i) => {
          const isFloor = walls?.floor === r.strike, isCeil = walls?.ceiling === r.strike;
          const dp = has && r.putThen !== null ? r.putOI - r.putThen : null;
          const dc = has && r.callThen !== null ? r.callOI - r.callThen : null;
          const tip = (name: string, v: number, then: number | null, d: number | null) =>
            `${r.strike} ${name} ${lakh(v)}${d !== null ? ` · ${signedLakh(d)} since ${hhmm(change.thenT!)} (was ${lakh(then!)})` : ''}`;
          return (
            <React.Fragment key={r.strike}>
              {i === priceIdx && (
                <div className="relative my-1 flex items-center">
                  <div className="h-px flex-1 bg-gradient-to-r from-transparent via-white/70 to-transparent" />
                  <span className="absolute left-1/2 -translate-x-1/2 rounded-full bg-white px-2 py-0.5 text-[10px] font-black text-slate-950 shadow">NIFTY {fmt(spot)}</span>
                </div>
              )}
              <div className={`grid grid-cols-[1fr_64px_1fr] items-center rounded-md ${isFloor ? 'bg-emerald-500/[0.07] ring-1 ring-emerald-500/40' : isCeil ? 'bg-rose-500/[0.07] ring-1 ring-rose-500/40' : ''}`}>
                <div className="flex items-center gap-1.5 pr-2" title={tip('put', r.putOI, r.putThen, dp)}>
                  <span className="w-[86px] shrink-0 text-right text-[9.5px]">
                    <span className="text-slate-400">{lakh(r.putOI)}</span>
                    {dp !== null && Math.abs(dp) >= 5e3 && <span className={dp > 0 ? 'text-emerald-300' : 'text-amber-300'}> {signedLakh(dp)}</span>}
                  </span>
                  <OiBar now={r.putOI} then={has ? r.putThen : null} max={max} side="put" />
                </div>
                <div className={`text-center font-bold ${isFloor ? 'text-emerald-300' : isCeil ? 'text-rose-300' : 'text-slate-300'}`}>
                  {r.strike}
                  {isFloor && <div className="text-[8.5px] font-semibold tracking-wider">FLOOR {walls?.floorOIChangePct !== null && walls?.floorOIChangePct !== undefined ? `${walls.floorOIChangePct > 0 ? '+' : ''}${walls.floorOIChangePct}%` : ''}</div>}
                  {isCeil && <div className="text-[8.5px] font-semibold tracking-wider">CEILING {walls?.ceilingOIChangePct !== null && walls?.ceilingOIChangePct !== undefined ? `${walls.ceilingOIChangePct > 0 ? '+' : ''}${walls.ceilingOIChangePct}%` : ''}</div>}
                </div>
                <div className="flex items-center gap-1.5 pl-2" title={tip('call', r.callOI, r.callThen, dc)}>
                  <OiBar now={r.callOI} then={has ? r.callThen : null} max={max} side="call" />
                  <span className="w-[86px] shrink-0 text-[9.5px]">
                    <span className="text-slate-400">{lakh(r.callOI)}</span>
                    {dc !== null && Math.abs(dc) >= 5e3 && <span className={dc > 0 ? 'text-rose-300' : 'text-amber-300'}> {signedLakh(dc)}</span>}
                  </span>
                </div>
              </div>
            </React.Fragment>
          );
        })}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 font-sans text-[10px] text-slate-500">
        <span className="flex items-center gap-1"><i className="inline-block h-2.5 w-3 rounded-sm bg-emerald-500/75" />put OI</span>
        <span className="flex items-center gap-1"><i className="inline-block h-2.5 w-3 rounded-sm bg-rose-500/75" />call OI</span>
        <span className="flex items-center gap-1"><i className="inline-block h-2.5 w-3 rounded-sm" style={{ background: HATCH_PUT }} /><i className="inline-block h-2.5 w-3 rounded-sm" style={{ background: HATCH_CALL }} />added</span>
        <span className="flex items-center gap-1"><i className="inline-block h-2.5 w-3 rounded-sm border border-slate-400" />removed</span>
        {has && <span className="ml-auto font-mono">shown strikes: puts <b className={dPut >= 0 ? 'text-emerald-300' : 'text-amber-300'}>{signedLakh(dPut)}</b> · calls <b className={dCall >= 0 ? 'text-rose-300' : 'text-amber-300'}>{signedLakh(dCall)}</b></span>}
      </div>
    </div>
  );
};

/** stop ← entry → target, with the next wall marked, so the bet is visible before you click buy. */
const RRBar: React.FC<{ side: Side; entry: number | null; stop: number | null; target: number | null; wall: number | null }> = ({ side, entry, stop, target, wall }) => {
  if (entry === null || stop === null || target === null) {
    return <div className="rounded-lg border border-dashed border-slate-800 p-3 text-center text-[11px] text-slate-500">Enter entry, stop and target to see the bet.</div>;
  }
  const lo = Math.min(stop, target, entry, wall ?? entry) - 5, hi = Math.max(stop, target, entry, wall ?? entry) + 5;
  const pos = (x: number) => `${((x - lo) / (hi - lo)) * 100}%`;
  const left = Math.min(stop, entry), right = Math.max(stop, entry);
  const tl = Math.min(target, entry), tr = Math.max(target, entry);
  return (
    <div className="relative h-14">
      <div className="absolute top-6 h-2 w-full rounded-full bg-slate-800" />
      <div className="absolute top-6 h-2 rounded-full bg-rose-500/70" style={{ left: pos(left), width: `calc(${pos(right)} - ${pos(left)})` }} />
      <div className="absolute top-6 h-2 rounded-full bg-emerald-500/70" style={{ left: pos(tl), width: `calc(${pos(tr)} - ${pos(tl)})` }} />
      {[['stop', stop, 'text-rose-300'], ['entry', entry, 'text-white'], ['target', target, 'text-emerald-300']].map(([l, v, c]) => (
        <div key={l as string} className="absolute top-0 -translate-x-1/2 text-center" style={{ left: pos(v as number) }}>
          <div className={`font-mono text-[10px] font-bold ${c}`}>{fmt(v as number)}</div>
          <div className="mx-auto mt-[3px] h-5 w-px bg-white/40" />
          <div className="text-[9px] uppercase tracking-wider text-slate-500">{l as string}</div>
        </div>
      ))}
      {wall !== null && (
        <div className="absolute top-4 -translate-x-1/2" style={{ left: pos(wall) }} title={`Next wall ${wall}`}>
          <div className="h-6 w-[3px] rounded bg-amber-400/80" />
        </div>
      )}
      <span className="absolute -bottom-0.5 right-0 text-[9px] text-amber-300/80">▌ next wall</span>
      <span className="sr-only">{side}</span>
    </div>
  );
};

// ---------------------------------------------------------------------------
// screen
// ---------------------------------------------------------------------------
export const ManualTrading: React.FC<{ historyLog: MarketSnapshot[]; liveTicks?: LiveTick[]; niftyLtp: number | null }> = ({ historyLog, liveTicks, niftyLtp }) => {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 5_000); return () => clearInterval(id); }, []);
  const phase = marketPhase(istMin(now), istWeekday(now));
  const latest = historyLog[0];
  const liveToday = latest?.timestamp && istDay(latest.timestamp) === istDay(now);
  const spot = phase === 'CLOSED' ? null : (niftyLtp ?? latest?.niftyLtp ?? null);
  const setup = useMemo(() => runSetup(historyLog, liveTicks), [historyLog, liveTicks]);

  // data quality + Momentum context
  const [ops, setOps] = useState<any>(null);
  useEffect(() => {
    let stop = false;
    const tick = () => fetchOpsState().then(r => { if (!stop) setOps(r); }).catch(() => {});
    tick();
    const id = setInterval(tick, 15_000);
    return () => { stop = true; clearInterval(id); };
  }, []);
  const ageSec = latest?.timestamp ? Math.round((now - latest.timestamp) / 1000) : null;
  const gaps = historyLog.slice(0, 7).map((s, i, a) => (i && s.timestamp && a[i - 1].timestamp ? (a[i - 1].timestamp! - s.timestamp) / 1000 : null)).filter((g): g is number => g !== null).sort((a, b) => a - b);
  // History rows are one per minute, so their gaps say ~60 s whatever the feed does; use the live ticks.
  const cadence = tickCadenceSec(setup.ticks) ?? (gaps.length ? Math.round(gaps[Math.floor(gaps.length / 2)]) : null);
  const momentum = ops?.snapshot?.engines?.momentum;

  // your record
  const [record, setRecord] = useState<RecordTrade[] | null>(null);
  useEffect(() => {
    let stop = false;
    const load = () => fetch('/api/ops/manual-record', { cache: 'no-store' }).then(r => (r.ok ? r.json() : null)).then(j => { if (!stop && j) setRecord(j.trades); }).catch(() => {});
    load();
    const id = setInterval(load, 60_000);
    return () => { stop = true; clearInterval(id); };
  }, []);
  const track = useMemo(() => onTrack(record ?? []), [record]);

  // alerts on fresh events (market hours only)
  const announced = useRef<Set<string>>(new Set());
  const [alertsOn, setAlertsOn] = useState(() => store.get('manual_alerts') === 'on');
  useEffect(() => {
    if (phase === 'CLOSED') return;
    const fresh = setup.events.filter(e => Date.now() - e.t < 3 * 60_000 && ['TURNING', 'CONFIRMED', 'FAILED'].includes(e.stage));
    for (const e of fresh) {
      const key = `${e.t}-${e.side}-${e.stage}`;
      if (announced.current.has(key)) continue;
      announced.current.add(key);
      logJournal('manual', { event: 'SETUP', side: e.side, stage: e.stage, wall: e.wall, spot: e.spot, note: e.note, plan: e.plan ?? null, barAt: e.t });
      if (!alertsOn) continue;
      beep(e.stage === 'CONFIRMED' ? 880 : e.stage === 'FAILED' ? 220 : 550);
      notify(`${e.side} ${e.stage} · ${e.wall}`, e.note);
    }
  }, [setup.events, alertsOn, phase]);
  const toggleAlerts = async () => {
    const next = !alertsOn;
    setAlertsOn(next);
    store.set('manual_alerts', next ? 'on' : 'off');
    if (next && typeof Notification !== 'undefined' && Notification.permission === 'default') { try { await Notification.requestPermission(); } catch { /* ignore */ } }
    if (next) beep(660);
  };

  // ticket
  const lastConfirmed = [...setup.events].reverse().find(e => e.stage === 'CONFIRMED');
  const [side, setSide] = useState<Side>('LONG');
  const [product, setProduct] = useState<Product>('MIS');
  const [entry, setEntry] = useState('');
  const [stop, setStop] = useState('');
  const [target, setTarget] = useState('');
  const [premium, setPremium] = useState('');
  const [ppp, setPpp] = useState(() => store.get('manual_ppp') || '0.5');
  const [qty, setQty] = useState('65');
  const dayKey = `manual_trades_${istDay()}`;
  const [tradesToday, setTradesToday] = useState(() => Number(store.get(dayKey) || 0));
  // the trade you logged is watched until you say you are out; kept per day so a refresh does not drop the stop alert
  const watchKey = `manual_watch_${istDay()}`;
  const [loggedTrade, setLoggedTradeState] = useState<WatchedTrade | null>(() => { try { return JSON.parse(store.get(watchKey) || 'null'); } catch { return null; } });
  const setLoggedTrade = (t: WatchedTrade | null) => { setLoggedTradeState(t); store.set(watchKey, JSON.stringify(t)); };
  const stopHitKey = `manual_stophit_${istDay()}`;
  const [stopHitToday, setStopHitToday] = useState(() => store.get(stopHitKey) === '1');
  const lastClosedBar = setup.bars.length ? setup.bars[setup.bars.length - 1] : null;
  const guardLive = stopGuard(phase === 'CLOSED' ? null : loggedTrade, lastClosedBar, spot, now);
  // once hit, the stop stays hit for this trade, even if price comes back
  const guard = stopHitToday && loggedTrade && phase !== 'CLOSED' && guardLive.state !== 'STOP_HIT'
    ? { state: 'STOP_HIT' as const, message: 'Your stop was hit. Exit now; price coming back does not undo it.' }
    : guardLive;
  useEffect(() => { if (guard.state === 'STOP_TOUCHED') beep(440); }, [guard.state]);
  const lock = dayLock(istDay(), record, stopHitToday);
  // trades today = your own count or the journal's, whichever is higher (a trade saved without a ticket still counts)
  const tradesEff = Math.max(tradesToday, lock.tradesToday);
  useEffect(() => {
    if (guard.state !== 'STOP_HIT' || stopHitToday) return;
    setStopHitToday(true); store.set(stopHitKey, '1');
    logJournal('manual', { event: 'STOP_HIT', trade: loggedTrade, bar: lastClosedBar, spot });
    beep(330); setTimeout(() => beep(330), 600);
    try { if (typeof Notification !== 'undefined' && Notification.permission === 'granted') new Notification('STOP HIT · exit now', { body: guard.message }); } catch { /* ignore */ }
  }, [guard.state]);
  const markOut = () => { logJournal('manual', { event: 'EXIT_MARK', trade: loggedTrade, spot }); setLoggedTrade(null); };
  const num = (s: string) => (s.trim() === '' || !Number.isFinite(Number(s)) ? null : Number(s));
  const w = setup.walls;
  const nextWall = side === 'LONG' ? w?.ceiling ?? null : w?.floor ?? null;
  // one tap: the plan for the side YOU picked. It never flips the side (12-03: the ticket went in as SHORT on a CE buy).
  const fillFromPlan = () => {
    const p = lastConfirmed?.plan;
    if (p && p.side === side && lastConfirmed && now - lastConfirmed.t <= 15 * 60_000) {
      setEntry(String(spot ?? p.entry)); setStop(String(p.stop)); setTarget(String(p.target));
      return;
    }
    const q = quickPlan(side, spot, setup.bars, nextWall);
    if (q) { setEntry(String(q.entry)); setStop(String(q.stop)); setTarget(String(q.target)); }
    else if (spot) setEntry(String(spot));
  };
  // the wall you lean on is the strike between your stop and your entry (12-03: 25750, not the 25700 the app tracks)
  const lean = leanWall(side, num(entry) ?? spot, num(stop));
  const supportWall = lean ?? (side === 'LONG' ? w?.floor ?? null : w?.ceiling ?? null);
  const ticket = checkTicket({
    side, product, entry: num(entry) ?? spot ?? 0, stop: num(stop), target: num(target), nextWall,
    supportWall,
    supportWallOIChangePct: side === 'LONG' ? w?.floorOIChangePct ?? null : w?.ceilingOIChangePct ?? null,
    qty: num(qty) ?? 65, premiumPerPoint: num(ppp), premium: num(premium), charges: DEFAULT_CHARGES,
    tradesToday: tradesEff, maxTradesPerDay: 1, plannedPts: 30
  });
  // the market around the plan: five questions answered from today's data (judgement aids, not a proven filter)
  const context = useMemo(() => {
    const dayOpen = resolveDayOpen(niftyOpenToday(now), setup.ticks);
    const currentMinute = Math.floor(now / 60_000) * 60_000;
    const pulse = ops?.snapshot?.market?.pulse;
    return entryContext({
      side, now, spot, dayOpen,
      fiveMinBars: toFiveMinuteBars(setup.bars).filter(b => b.t + 300_000 <= currentMinute),
      ladderTicks: setup.ticks,
      supportWall,
      events: setup.events,
      adv: typeof pulse?.adv === 'number' ? pulse.adv : null,
      dec: typeof pulse?.dec === 'number' ? pulse.dec : null
    });
  }, [side, now, spot, setup, supportWall, ops]);
  // the gate: reasons to pause before a quick scalp; REASON items need one typed line
  const gate = useMemo(() => {
    const lad = setup.ticks.filter(t => t.oiLadder && t.t <= now);
    const ladNow = lad[lad.length - 1] ?? null;
    const ladAgo = ladNow ? [...lad].reverse().find(t => t.t <= ladNow.t - 5 * 60_000) ?? null : null;
    return entryGate({
      side, now, entry: num(entry) ?? spot, stop: num(stop), target: num(target), context,
      ladderNow: ladNow?.oiLadder ?? null, ladderAgo: ladAgo?.oiLadder ?? null, events: setup.events
    });
  }, [side, now, spot, entry, stop, target, context, setup]);
  // one live read per side for the wall-confirmation panel (same five context questions, asked for each side)
  const decisions = useMemo(() => {
    if (!liveToday) return null;
    const dayOpen = resolveDayOpen(niftyOpenToday(now), setup.ticks);
    const currentMinute = Math.floor(now / 60_000) * 60_000;
    const fiveMinBars = toFiveMinuteBars(setup.bars).filter(b => b.t + 300_000 <= currentMinute);
    const pulse = ops?.snapshot?.market?.pulse;
    const read = (sd: Side) => sideDecision({
      side: sd, now, spot, state: setup.state, events: setup.events, walls: w, ladderNow: setup.lastLadder,
      day: {
        open: dayOpen,
        adv: typeof pulse?.adv === 'number' ? pulse.adv : null,
        dec: typeof pulse?.dec === 'number' ? pulse.dec : null,
        fiveMinCloses: fiveMinBars.slice(-3).map(b => b.c)
      },
      context: entryContext({
        side: sd, now, spot, dayOpen, fiveMinBars, ladderTicks: setup.ticks,
        supportWall: sd === 'LONG' ? w?.floor ?? null : w?.ceiling ?? null,
        events: setup.events,
        adv: typeof pulse?.adv === 'number' ? pulse.adv : null,
        dec: typeof pulse?.dec === 'number' ? pulse.dec : null
      })
    });
    return { long: read('LONG'), short: read('SHORT') };
  }, [liveToday, now, spot, setup, w, ops]);
  const [reason, setReason] = useState('');
  const reasonOk = !gate.needsReason || reason.trim().length >= 8;
  const logEntry = () => {
    const n = tradesToday + 1;
    setTradesToday(n); store.set(dayKey, String(n)); store.set('manual_ppp', ppp);
    const e = num(entry) ?? spot;
    setLoggedTrade({ side, entry: e, stop: num(stop), target: num(target), at: Date.now() });
    logJournal('manual', { event: 'TICKET', side, product, entry: e, stop: num(stop), target: num(target), premium: num(premium), premiumPerPoint: num(ppp), qty: num(qty), checks: ticket.checks, context: context.checks.map(c => ({ id: c.id, lean: c.lean, detail: c.detail })), contextAgainst: context.against, leanWall: lean, gate: gate.items, overrideReason: gate.needsReason ? reason.trim() : null, spot });
    setReason('');
  };

  // trail
  const [trailOn, setTrailOn] = useState(false);
  const trailRef = useRef<number | null>(null);
  const trail = trailOn ? trailLevel(side, setup.bars, trailRef.current) : null;
  useEffect(() => { trailRef.current = trailOn ? trail : null; }, [trail, trailOn]);
  const trailHit = trail !== null && spot !== null && (side === 'LONG' ? spot <= trail : spot >= trail);

  // journal: one form, every question a review asks, kept as a per-day draft so a refresh loses nothing
  const draftKey = `manual_journal_draft_${istDay()}`;
  const draft0 = (() => { try { return JSON.parse(store.get(draftKey) || '{}'); } catch { return {}; } })();
  const [paste, setPaste] = useState<string>(draft0.paste ?? '');
  const [charges, setCharges] = useState<string>(draft0.charges ?? '');
  const [feel, setFeel] = useState<Feelings>(draft0.feel ?? { before: null, worst: null, after: null, words: '' });
  const [stopUsed, setStopUsed] = useState<string>(draft0.stopUsed ?? '');
  const [setupType, setSetupType] = useState<string>(draft0.setupType ?? '');
  const [setupNote, setSetupNote] = useState<string>(draft0.setupNote ?? '');
  const [confirmed, setConfirmed] = useState<boolean | null>(draft0.confirmed ?? null);
  const [exitDriver, setExitDriver] = useState<string>(draft0.exitDriver ?? '');
  const [exitNote, setExitNote] = useState<string>(draft0.exitNote ?? '');
  const [lesson, setLesson] = useState<string>(draft0.lesson ?? '');
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    store.set(draftKey, JSON.stringify({ paste, charges, feel, stopUsed, setupType, setupNote, confirmed, exitDriver, exitNote, lesson }));
    setSaved(false);
  }, [draftKey, paste, charges, feel, stopUsed, setupType, setupNote, confirmed, exitDriver, exitNote, lesson]);
  // the stop you logged with "I took this trade" is the stop you used, unless you say otherwise
  useEffect(() => { if (!stopUsed && loggedTrade?.stop) setStopUsed(String(loggedTrade.stop)); }, [loggedTrade, stopUsed]);
  const trips = useMemo(() => pairRoundTrips(parseExecutedOrders(paste)), [paste]);
  const setupLabel = SETUP_TYPES.find(s => s.id === setupType)?.label ?? '';
  const setupText = [setupLabel, setupNote.trim()].filter(Boolean).join(': ');
  const exitText = exitDriver ? `${exitDriver}${exitNote.trim() ? `: ${exitNote.trim()}` : ''}` : '';
  const rows = trips.map((t, i) => {
    const ex = measureExcursion(t, istDay(), setup.ticks);
    const rules = scoreRules(t, i + 1, num(stopUsed), ex.spotIn, confirmed);
    const stopWarn = stopProblem(t.view, ex.spotIn, num(stopUsed));
    return { t, ex, rules, stopWarn, row: journalRow(istDay(), i + 1, t, ex, { charges: num(charges), setup: setupText, stop: num(stopUsed), exitDriver: exitText, rulesKept: rulesText(rules), lesson: lesson.trim(), feelings: feel }) };
  });
  const missing = missingFields({ stop: num(stopUsed), setupType, exitDriver, before: feel.before, worst: feel.worst, after: feel.after, lesson, charges: num(charges) });
  const saveJournal = () => {
    rows.forEach(r => logJournal('manual', {
      event: 'TRADE', ...r.t, excursion: r.ex, charges: num(charges), stop: num(stopUsed), feelings: feel,
      setupType: setupType || null, setup: setupText || null, confirmed, exitDriver: exitDriver || null, exitNote: exitNote.trim() || null,
      rules: r.rules, lesson: lesson.trim() || null, row: r.row
    }));
    const net = rows.reduce((a, r) => a + r.t.gross, 0) - (num(charges) ?? 0);
    store.set('manual_last_day', JSON.stringify({ day: istDay(), net: Math.round(net), trades: rows.length }));
    setSaved(true);
    setLoggedTrade(null);
  };
  const copyRows = () => { try { navigator.clipboard.writeText(rows.map(r => r.row).join('\n')); } catch { /* ignore */ } };

  // the decision
  const lastOf = (s: 'LONG' | 'SHORT') => [...setup.events].reverse().find(e => e.side === s) ?? null;
  const longLast = lastOf('LONG'), shortLast = lastOf('SHORT');
  const decision = deriveManualDecision({
    phase, spot, walls: liveToday ? w : null,
    long: { stage: setup.state.long.stage, last: longLast },
    short: { stage: setup.state.short.stage, last: shortLast },
    ageMs: { long: longLast ? now - longLast.t - 60_000 : Infinity, short: shortLast ? now - shortLast.t - 60_000 : Infinity },
    tradesToday: tradesEff, maxTrades: 1, watched: loggedTrade, nextOpenLabel: nextOpenLabel(now), guard, lock
  });
  const T = TONE[decision.tone];
  const countdown = (() => {
    const m = istMin(now);
    const left = (to: number) => { const d = to - m; return d >= 60 ? `${Math.floor(d / 60)}h ${d % 60}m` : `${d}m`; };
    if (phase === 'CLOSED') return nextOpenLabel(now);
    if (phase === 'PRE_OPEN') return `Open in ${left(9 * 60 + 15)}`;
    if (phase === 'OPENING') return `Your window in ${left(9 * 60 + 30)}`;
    if (phase === 'WINDOW') return `Window closes in ${left(14 * 60 + 45)}`;
    return `Close in ${left(15 * 60 + 30)}`;
  })();

  const lastDay = (() => { try { return JSON.parse(store.get('manual_last_day') || 'null'); } catch { return null; } })();
  const showReminder = lastDay && lastDay.day !== istDay() && Math.abs(lastDay.net) >= 1500 && phase !== 'CLOSED';
  const input = 'w-full rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 py-2 text-sm text-white outline-none transition focus:border-sky-500/60 focus:ring-2 focus:ring-sky-500/20';
  const sev = (s: string) => (s === 'BLOCK' ? 'border-rose-500/30 bg-rose-500/10 text-rose-200' : s === 'WARN' ? 'border-amber-500/30 bg-amber-500/10 text-amber-200' : 'border-emerald-500/25 bg-emerald-500/[0.07] text-emerald-200');

  return (
    <div className="flex-1 overflow-y-auto custom-scrollbar">
      <div className="mx-auto max-w-7xl space-y-4 px-4 pb-8 pt-1">
        {showReminder && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-sm text-amber-200">
            Last session ({lastDay.day}): {rupees(lastDay.net)} on {lastDay.trades} trade(s). Same size, same rules, one trade.
          </div>
        )}

        {/* 1 · the decision */}
        <section className={`relative overflow-hidden rounded-3xl border ${T.ring} bg-slate-950 p-5 sm:p-6`}>
          <div className={`pointer-events-none absolute inset-0 bg-gradient-to-br ${T.glow} via-transparent to-transparent`} />
          <div className="relative grid gap-5 lg:grid-cols-[1fr_auto]">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.14em] ${T.chip}`}>{countdown}</span>
                <span className="text-[11px] text-slate-500">your system · one trade · ~30 pts · stop as a number</span>
              </div>
              <div className="mt-3 flex items-center gap-3">
                <span className={`relative flex h-3 w-3`}>
                  {phase !== 'CLOSED' && <span className={`absolute inline-flex h-full w-full animate-ping rounded-full ${T.dot} opacity-50`} />}
                  <span className={`relative inline-flex h-3 w-3 rounded-full ${T.dot}`} />
                </span>
                <h1 className={`text-3xl font-black tracking-tight sm:text-4xl ${T.text}`}>{decision.word}</h1>
              </div>
              <p className="mt-2 max-w-3xl text-[14px] leading-relaxed text-slate-200">{decision.line}</p>
              <p className="mt-2 text-[10.5px] text-slate-500">What your rules see — not advice. The mechanical setup showed no edge on its own; your judgement decides.</p>
            </div>
            <div className="flex flex-col items-start gap-3 lg:items-end">
              <div className="text-right">
                <div className="text-[10px] uppercase tracking-[0.14em] text-slate-500">Nifty</div>
                <div className="font-mono text-3xl font-black text-white">{phase === 'CLOSED' ? '—' : fmt(spot, 1)}</div>
                <div className="text-[10.5px] text-slate-500">{phase === 'CLOSED' ? 'market closed' : ageSec !== null ? `${ageSec}s ago · 5m ${setup.trend}` : 'no tick'}</div>
              </div>
              <div className="flex flex-wrap gap-1.5 lg:justify-end">
                <Pill ok={phase === 'CLOSED' ? null : ageSec !== null && ageSec <= 60}>price {phase === 'CLOSED' ? 'closed' : `${ageSec ?? '?'}s`}</Pill>
                <Pill ok={phase === 'CLOSED' ? null : cadence !== null && cadence <= 45}>refresh {phase === 'CLOSED' ? '—' : `${cadence ?? '?'}s`}</Pill>
                <Pill ok={phase === 'CLOSED' ? null : setup.hasLadder}>OI {phase === 'CLOSED' ? '—' : setup.hasLadder ? 'live' : 'missing'}</Pill>
                <Pill ok={null} title="Context only; its entries came late in each tested session">Momentum {momentum?.state ?? '?'}</Pill>
                <button onClick={toggleAlerts} className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-bold ${alertsOn ? 'bg-emerald-500 text-emerald-950' : 'bg-slate-800 text-slate-300'}`}>alerts {alertsOn ? 'on' : 'off'}</button>
              </div>
            </div>
          </div>
        </section>

        {/* 2 · map + steppers | on track */}
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
          <Card id="walls" title="OI walls around price" summary={liveToday && w ? `floor ${w.floor ?? '—'} · ceiling ${w.ceiling ?? '—'}` : 'no ladder yet'}
            right={<span className="text-[10px] text-slate-500">OI per strike · hatched added, hollow removed</span>}>
            <WallMap ticks={liveToday ? setup.ticks : null} now={now} spot={spot} walls={liveToday ? w : null} />
          </Card>

          <Card id="track" title="Am I on track?" summary={record?.length ? `${track.winRate ?? '—'}% wins · ${rupees(track.net)} · ${track.trades} trades` : undefined}
            right={<span className="text-[10px] text-slate-500">from your journal</span>}>
            {record === null ? (
              <div className="text-[12px] text-slate-500">Loading your record… (needs the restarted server)</div>
            ) : (
              <div className="space-y-4">
                <div className={`rounded-xl border ${TONE[track.tone].ring} bg-slate-950/50 p-3 text-[12.5px] leading-relaxed ${TONE[track.tone].text}`}>{track.verdict}</div>
                <div className="grid grid-cols-3 gap-2 text-center">
                  {[
                    ['win rate', track.winRate === null ? '—' : `${track.winRate}%`, 'goal 75%'],
                    ['net', track.trades ? rupees(track.net) : '—', track.netComplete ? 'after charges' : 'some gross'],
                    ['rules kept', track.rulesPct === null ? '—' : `${track.rulesPct}%`, 'goal 80%+']
                  ].map(([l, v, s]) => (
                    <div key={l} className="rounded-xl border border-white/[0.06] bg-slate-950/40 p-2.5">
                      <div className="text-[9.5px] uppercase tracking-wider text-slate-500">{l}</div>
                      <div className="mt-0.5 font-mono text-lg font-black text-white">{v}</div>
                      <div className="text-[9.5px] text-slate-500">{s}</div>
                    </div>
                  ))}
                </div>
                <div>
                  <div className="mb-1 flex justify-between text-[10px] text-slate-500"><span>sample: {track.trades} of {track.sampleGoal} trades</span><span>avg captured {track.avgPts ?? '—'} pts</span></div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-slate-800"><div className="h-full rounded-full bg-gradient-to-r from-sky-500 to-emerald-400" style={{ width: `${Math.min(100, (track.trades / track.sampleGoal) * 100)}%` }} /></div>
                </div>
                {track.workOn.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="text-slate-500">Work on:</span>
                    {track.workOn.map(x => <span key={x} className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-amber-200">{x}</span>)}
                  </div>
                )}
                <div className="space-y-1.5">
                  {(record ?? []).slice(0, 5).map(t => {
                    const money = t.net ?? t.gross;
                    return (
                      <div key={`${t.date}${(t as any).entryTime}`} className="flex items-center gap-2 rounded-lg bg-slate-950/40 px-2.5 py-1.5 text-[11.5px]">
                        <span className="w-[72px] font-mono text-slate-500">{t.date.slice(5)}</span>
                        <span className={`w-12 font-bold ${t.side === 'LONG' ? 'text-emerald-300' : 'text-rose-300'}`}>{t.side ?? '?'}</span>
                        <span className="w-14 font-mono text-slate-300">{t.spotPts !== null ? `${t.spotPts > 0 ? '+' : ''}${t.spotPts}p` : '—'}</span>
                        <span className={`flex-1 font-mono font-bold ${money !== null && money >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>{money !== null ? rupees(money) : '?'}{t.net === null && money !== null ? ' g' : ''}</span>
                        <span className="flex gap-0.5">
                          {Array.from({ length: t.rulesKept }).map((_, i) => <span key={`k${i}`} className="h-1.5 w-1.5 rounded-full bg-emerald-400" />)}
                          {Array.from({ length: t.rulesBroken }).map((_, i) => <span key={`b${i}`} className="h-1.5 w-1.5 rounded-full bg-rose-400" />)}
                        </span>
                        {t.exitDriver && <span className={`rounded px-1.5 text-[9.5px] font-bold ${t.exitDriver === 'PLAN' ? 'bg-emerald-500/15 text-emerald-300' : 'bg-amber-500/15 text-amber-300'}`}>{t.exitDriver}</span>}
                      </div>
                    );
                  })}
                  {!record?.length && <div className="text-[12px] text-slate-500">No trades yet. Save one from the journal below.</div>}
                </div>
              </div>
            )}
          </Card>
        </div>

        {/* 2b · wall confirmations, live history */}
        <Card id="confirm" title="Wall confirmations · live"
          summary={decisions ? `LONG ${VERDICT_WORD[decisions.long.verdict]} · SHORT ${VERDICT_WORD[decisions.short.verdict]}` : undefined}
          right={<span className="text-[10px] text-slate-500">updates every minute close · hover the chart for any minute</span>}>
          {decisions && <div className="mb-4"><WallDecisionPanel long={decisions.long} short={decisions.short} closed={phase === 'CLOSED'} /></div>}
          <WallHistory rows={liveToday ? setup.rows : []} spot={spot} closed={phase === 'CLOSED'} decisions={decisions} />
        </Card>

        {/* 3 · plan the trade | trail + today */}
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
          <Card id="plan" title="Plan the trade" summary={`${side}${num(stop) !== null ? ` · stop ${num(stop)}` : ''}${num(target) !== null ? ` · target ${num(target)}` : ''}`} right={<button onClick={fillFromPlan} title="Stop beyond the last 3 one-min bars, target 10 before the next wall (or the app's confirmed plan for this side)" className="rounded-lg border border-white/10 px-2.5 py-1 text-[11px] text-slate-200 transition hover:bg-white/5">quick plan · {side}</button>}>
            <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
              <div className="grid grid-cols-2 gap-2.5 text-[10.5px] text-slate-400">
                <label className="col-span-2 flex gap-1.5">
                  {(['LONG', 'SHORT'] as Side[]).map(sd => (
                    <button key={sd} type="button" onClick={() => setSide(sd)}
                      className={`flex-1 rounded-lg py-2 text-sm font-bold transition ${side === sd ? (sd === 'LONG' ? 'bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-500/50' : 'bg-rose-500/20 text-rose-200 ring-1 ring-rose-500/50') : 'bg-slate-900 text-slate-400'}`}>{sd} <span className="text-[10px] font-normal opacity-70">· buy {sd === 'LONG' ? 'CE' : 'PE'}</span></button>
                  ))}
                  {(['MIS', 'NRML'] as Product[]).map(pr => (
                    <button key={pr} type="button" onClick={() => setProduct(pr)}
                      className={`w-16 rounded-lg py-2 text-[11px] font-bold transition ${product === pr ? (pr === 'MIS' ? 'bg-sky-500/20 text-sky-200 ring-1 ring-sky-500/50' : 'bg-amber-500/20 text-amber-200 ring-1 ring-amber-500/50') : 'bg-slate-900 text-slate-500'}`}>{pr}</button>
                  ))}
                </label>
                <label>Entry (Nifty)<input className={input} value={entry} placeholder={spot ? String(spot) : ''} onChange={e => setEntry(e.target.value)} /></label>
                <label>Qty<input className={input} value={qty} onChange={e => setQty(e.target.value)} /></label>
                <label>Stop (Nifty)<input className={`${input} ${num(stop) === null ? 'border-rose-500/40' : ''}`} value={stop} onChange={e => setStop(e.target.value)} /></label>
                <label>Target (Nifty)<input className={`${input} ${num(target) === null ? 'border-rose-500/40' : ''}`} value={target} onChange={e => setTarget(e.target.value)} /></label>
                <label>Premium now<input className={input} value={premium} onChange={e => setPremium(e.target.value)} /></label>
                <label title="How far the premium moves per Nifty point for this strike; measure it, it changes day to day">₹ per Nifty pt<input className={input} value={ppp} onChange={e => setPpp(e.target.value)} /></label>
              </div>
              <div className="space-y-3">
                <RRBar side={side} entry={num(entry) ?? spot} stop={num(stop)} target={num(target)} wall={nextWall} />
                <div className="grid grid-cols-3 gap-2 text-center">
                  {[
                    ['risk', ticket.risk !== null ? `${ticket.risk} pts` : '—'],
                    ['reward', ticket.reward !== null ? `${ticket.reward} pts` : '—'],
                    ['R:R', ticket.rr ?? '—']
                  ].map(([l, v]) => (
                    <div key={l as string} className="rounded-lg bg-slate-950/50 p-2"><div className="text-[9px] uppercase tracking-wider text-slate-500">{l}</div><div className="font-mono text-sm font-bold text-white">{v}</div></div>
                  ))}
                </div>
                {ticket.netIfTarget !== null && (
                  <div className="rounded-lg bg-slate-950/50 p-2.5 text-[11px] text-slate-300">
                    After ~₹{DEFAULT_CHARGES} charges: <b className="text-emerald-300">{rupees(ticket.netIfTarget)}</b> at target · <b className="text-rose-300">{rupees(ticket.netIfStop!)}</b> at stop
                    {ticket.breakEvenWinRate !== null && <> · break-even win rate <b>{ticket.breakEvenWinRate}%</b></>}
                    {ticket.premiumStop !== null && <div className="mt-0.5 text-slate-500">premium stop ≈ {ticket.premiumStop} · target ≈ {ticket.premiumTarget}</div>}
                  </div>
                )}
              </div>
            </div>
            <div className="mt-4 flex flex-wrap gap-1.5">
              {ticket.checks.map(c => (
                <span key={c.id + c.message} className={`rounded-lg border px-2 py-1 text-[11px] ${sev(c.severity)}`}>{c.severity === 'OK' ? '✓' : c.severity === 'WARN' ? '!' : '✕'} {c.message}</span>
              ))}
            </div>
            <details className="group mt-4 rounded-xl border border-white/[0.06] bg-slate-950/40 p-3">
              <summary className="flex cursor-pointer list-none flex-wrap items-baseline justify-between gap-2 [&::-webkit-details-marker]:hidden">
                <span className="text-[12px] font-bold text-slate-200"><span aria-hidden className="mr-1.5 inline-block text-[10px] text-slate-500 transition-transform group-open:rotate-90">▶</span>Is the market with you? <span className="font-normal text-slate-500">({side} · same checks as the panel above)</span></span>
                <span className={`text-[11px] font-semibold ${context.against >= 3 ? 'text-rose-300' : context.against === 2 ? 'text-amber-300' : context.forCount >= 3 ? 'text-emerald-300' : 'text-slate-400'}`}>{context.summary}</span>
              </summary>
              <div className="mt-2 space-y-1">
                {context.checks.map(c => (
                  <div key={c.id} className="flex gap-2 text-[11.5px]">
                    <span className={`w-[68px] shrink-0 rounded px-1.5 py-0.5 text-center text-[10px] font-bold ${c.lean === 'FOR' ? 'bg-emerald-500/15 text-emerald-300' : c.lean === 'AGAINST' ? 'bg-rose-500/15 text-rose-300' : c.lean === 'NEUTRAL' ? 'bg-slate-700/50 text-slate-300' : 'bg-slate-800/60 text-slate-500'}`}>{c.lean === 'FOR' ? 'with you' : c.lean === 'AGAINST' ? 'against' : c.lean === 'NEUTRAL' ? 'neutral' : 'no data'}</span>
                    <span className="min-w-0"><span className="text-slate-200">{c.question}</span> <span className="text-slate-500">{c.detail}</span></span>
                  </div>
                ))}
              </div>
              <div className="mt-2 text-[10px] text-slate-500">Judgement aids, not a proven filter: they are saved with each trade so they can be tested over time.</div>
            </details>
            {gate.items.length > 0 && (
              <div className={`mt-4 rounded-xl border p-3 ${gate.needsReason ? 'border-rose-500/30 bg-rose-500/[0.07]' : 'border-amber-500/25 bg-amber-500/[0.06]'}`}>
                <div className={`mb-1.5 text-[12px] font-bold ${gate.needsReason ? 'text-rose-200' : 'text-amber-200'}`}>{gate.needsReason ? 'Pause: this looks like your losing trade type' : 'Before you click'}</div>
                <ul className="space-y-1 text-[11.5px]">
                  {gate.items.map(g => <li key={g.id} className={g.severity === 'REASON' ? 'text-rose-200/90' : 'text-amber-200/90'}>{g.severity === 'REASON' ? '✕' : '!'} {g.message}</li>)}
                </ul>
                {gate.needsReason && (
                  <label className="mt-2 block text-[10.5px] text-slate-400">Why take it anyway? (one line, saved with the trade)
                    <input className={input} value={reason} onChange={e => setReason(e.target.value)} placeholder="If you can't write it, skip the trade" />
                  </label>
                )}
              </div>
            )}
            <div className="mt-4 flex items-center gap-3">
              <button disabled={!ticket.ok || !reasonOk || phase === 'CLOSED' || lock.locked} onClick={logEntry}
                className={`rounded-xl px-4 py-2.5 text-sm font-bold transition ${ticket.ok && reasonOk && phase !== 'CLOSED' && !lock.locked ? 'bg-gradient-to-r from-emerald-500 to-teal-500 text-emerald-950 shadow-[0_8px_24px_-8px_rgba(16,185,129,0.7)] hover:brightness-110' : 'cursor-not-allowed bg-slate-800 text-slate-500'}`}>
                {phase === 'CLOSED' ? 'Market closed' : lock.locked ? 'Day closed · see you tomorrow' : !ticket.ok ? 'Fix the ✕ items first' : !reasonOk ? 'Write why, or skip' : `I took this trade · ${side} (bought ${side === 'LONG' ? 'CE' : 'PE'})`}
              </button>
              <span className="text-[11px] text-slate-500">trades today {tradesEff}/1 · you place the order in Kite</span>
            </div>
          </Card>

          <div className="space-y-4">
            {loggedTrade && (
              <Card title="Your trade" right={<button onClick={markOut} className="rounded-lg border border-white/10 px-2.5 py-1 text-[11px] font-bold text-slate-200 transition hover:bg-white/5" title="Click after the Kite sell is filled: until then the stop alarm keeps watching">I'm out · sold in Kite</button>}>
                <div className="font-mono text-[12px] text-slate-300">
                  {loggedTrade.side} from {loggedTrade.entry ?? '?'} · stop <b className="text-rose-300">{loggedTrade.stop ?? 'none'}</b> · target <b className="text-emerald-300">{loggedTrade.target ?? 'none'}</b>
                </div>
                {guard.state === 'STOP_HIT' && <div className="mt-2 rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-[12.5px] font-bold text-rose-200">STOP HIT · {guard.message}</div>}
                {guard.state === 'STOP_TOUCHED' && <div className="mt-2 rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-2 text-[12px] font-semibold text-amber-200">{guard.message}</div>}
                {guard.state === 'TIME_CHECK' && <div className="mt-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[12px] text-amber-200">{guard.message}</div>}
                {guard.state === 'OK' && <div className="mt-1.5 text-[10.5px] text-slate-500">Watching: warning when spot touches your stop, alarm when a 1-min bar closes through it or spot is 8+ pts through; a check at 15 min if it isn't working.</div>}
              </Card>
            )}
            <Card id="trail" title="Trail" defaultOpen={false} forceOpen={trailOn} summary={trail !== null ? `trail ${fmt(trail)}` : 'start it once the target is hit'}>
              <div className="flex flex-wrap items-center gap-3 text-[12px] text-slate-300">
                <button onClick={() => setTrailOn(!trailOn)} disabled={phase === 'CLOSED'} className={`rounded-lg px-3 py-1.5 text-[11px] font-bold transition ${trailOn ? 'bg-sky-500 text-sky-950' : 'bg-slate-800 text-slate-300 disabled:opacity-50'}`}>{trailOn ? 'trailing' : 'target hit → start trail'}</button>
                {trail !== null ? (
                  <span className="font-mono">trail <b className="text-white">{fmt(trail)}</b> <span className="text-slate-500">(last 1-min {side === 'LONG' ? 'low − 5' : 'high + 5'})</span>{trailHit && <b className="ml-2 text-rose-300">TRAIL HIT · exit</b>}</span>
                ) : <span className="text-slate-500">Moves only one way; exit when price closes through it.</span>}
              </div>
            </Card>
          </div>
        </div>

        {/* 4 · journal: one form, five short steps */}
        <Card id="journal" title="Log today's trade" defaultOpen={false}
          summary={rows.length ? (missing.length ? `still blank: ${missing.join(', ')}` : 'complete ✓') : 'paste your orders after the trade'}
          right={<span className="text-[10px] text-slate-500">{rows.length ? (missing.length ? `still blank: ${missing.join(', ')}` : 'complete ✓') : 'paste your orders to start'}</span>}>
          <div className="space-y-4">
            <Step n={1} title="Paste the orders" sub="Kite → Orders → Executed: copy the rows (the header line is fine)">
              <textarea className={`${input} h-20 font-mono text-[11px]`} value={paste} onChange={e => setPaste(e.target.value)} placeholder={'09:30:18  SELL  NIFTY 1st w DEC 25750 CE NFO  NRML  65 / 65  318.50  COMPLETE\n09:27:20  BUY   NIFTY 1st w DEC 25750 CE NFO  NRML  65 / 65  271.90  COMPLETE'} />
              {rows.map((r, i) => (
                <div key={i} className="mt-2 rounded-lg bg-slate-950/50 p-2.5 font-mono text-[11.5px] text-slate-300">
                  <b className={r.t.view === 'LONG' ? 'text-emerald-300' : 'text-rose-300'}>{r.t.view}</b> {r.t.strike} {r.t.optionType} · {r.t.entryTime}→{r.t.exitTime} · {r.t.entryPrice}→{r.t.exitPrice} × {r.t.qty} = <b className={r.t.gross >= 0 ? 'text-emerald-300' : 'text-rose-300'}>₹{r.t.gross}</b> gross
                  {' '}· Nifty {r.ex.spotIn ?? '?'}→{r.ex.spotOut ?? '?'} · best {r.ex.mfe ?? '?'} / worst {r.ex.mae ?? '?'} pts
                  {r.t.product !== 'MIS' && <span className="text-amber-300"> · {r.t.product}</span>}
                </div>
              ))}
              {paste.trim() && !rows.length && <div className="mt-2 text-[11px] text-amber-300">No BUY + SELL pair found yet. Paste both rows, each ending in COMPLETE.</div>}
            </Step>

            <Step n={2} title="Your plan" sub="what you saw and where you would have got out">
              <div className="flex flex-wrap gap-1.5">
                {SETUP_TYPES.map(s => <Chip key={s.id} on={setupType === s.id} onClick={() => setSetupType(setupType === s.id ? '' : s.id)} title={s.hint}>{s.label}</Chip>)}
              </div>
              <div className="mt-2 grid gap-2 text-[10.5px] text-slate-400 md:grid-cols-[minmax(0,1fr)_160px]">
                <label>Why this trade (walls, confirmation, context)<input className={input} value={setupNote} onChange={e => setSetupNote(e.target.value)} placeholder="25950 floor held, broke 26000, Sensibull buyers more" /></label>
                <label>Stop (Nifty spot)<input className={`${input} ${rows.some(r => r.stopWarn) ? 'border-rose-500/60' : ''}`} value={stopUsed} onChange={e => setStopUsed(e.target.value)} placeholder="25950" /></label>
              </div>
              {rows.map((r, i) => r.stopWarn && <div key={i} className="mt-1 text-[11px] text-rose-300">✕ {r.stopWarn}</div>)}
              <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
                Waited for confirmation before entering?
                <Chip on={confirmed === true} onClick={() => setConfirmed(confirmed === true ? null : true)}>yes</Chip>
                <Chip on={confirmed === false} onClick={() => setConfirmed(confirmed === false ? null : false)}>no, jumped in</Chip>
              </div>
            </Step>

            <Step n={3} title="Why you exited" sub="be honest: this is the column that teaches the most">
              <div className="flex flex-wrap gap-1.5">
                {EXIT_DRIVERS.map(d => <Chip key={d.id} on={exitDriver === d.id} tone={d.id === 'FEAR' || d.id === 'GREED' ? 'amber' : 'emerald'} onClick={() => setExitDriver(exitDriver === d.id ? '' : d.id)} title={d.hint}>{d.label}</Chip>)}
              </div>
              <input className={`${input} mt-2`} value={exitNote} onChange={e => setExitNote(e.target.value)} placeholder="target reached, trend strong, exited on the first dip" />
            </Step>

            <Step n={4} title="How you felt" sub="1 very calm · 2 calm · 3 tense · 4 anxious · 5 panicky">
              <div className="grid gap-2 sm:grid-cols-3">
                {(['before', 'worst', 'after'] as const).map(k => (
                  <div key={k} className="text-[10.5px] text-slate-400">{k === 'worst' ? 'at the worst point' : k === 'before' ? 'before entry' : 'after exit'}
                    <div className="mt-1 flex gap-1">
                      {[1, 2, 3, 4, 5].map(n => (
                        <button key={n} type="button" onClick={() => setFeel({ ...feel, [k]: feel[k] === n ? null : n })}
                          className={`h-8 flex-1 rounded-lg text-xs font-bold transition ${feel[k] === n ? (n <= 2 ? 'bg-emerald-500/25 text-emerald-200 ring-1 ring-emerald-500/50' : n === 3 ? 'bg-amber-500/25 text-amber-200 ring-1 ring-amber-500/50' : 'bg-rose-500/25 text-rose-200 ring-1 ring-rose-500/50') : 'bg-slate-900 text-slate-500 hover:text-slate-300'}`}>{n}</button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
              <input className={`${input} mt-2`} placeholder="a word or two (calm, confident, hope, FOMO, relief…)" value={feel.words} onChange={e => setFeel({ ...feel, words: e.target.value })} />
            </Step>

            <Step n={5} title="Lesson and charges" sub="one line you want to remember tomorrow">
              <div className="grid gap-2 text-[10.5px] text-slate-400 md:grid-cols-[minmax(0,1fr)_160px]">
                <label>Lesson<input className={input} value={lesson} onChange={e => setLesson(e.target.value)} placeholder="a confirmed setup can come right after 09:25; don't wait for 09:30 by habit" /></label>
                <label>Charges ₹ (contract note)<input className={input} value={charges} onChange={e => setCharges(e.target.value)} placeholder="95.39" /></label>
              </div>
            </Step>

            {rows.length > 0 && (
              <div className="space-y-2 border-t border-white/[0.06] pt-3">
                {rows.map((r, i) => (
                  <div key={i} className="flex flex-wrap gap-1.5 text-[11px]">
                    {r.rules.map(x => (
                      <span key={x.rule} className={`rounded-lg border px-2 py-0.5 ${x.ok === true ? sev('OK') : x.ok === false ? sev('BLOCK') : sev('WARN')}`}>
                        {x.ok === true ? '✓' : x.ok === false ? '✕' : '!'} {x.rule}{x.note ? ` · ${x.note}` : ''}
                      </span>
                    ))}
                  </div>
                ))}
                <div className="flex flex-wrap items-center gap-2">
                  <button onClick={saveJournal} className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-emerald-950">{saved ? 'saved ✓' : 'save to journal'}</button>
                  <button onClick={copyRows} className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-bold text-slate-200">copy markdown row</button>
                  <span className="text-[10.5px] text-slate-500">{missing.length ? `You can save now and fill ${missing.join(', ')} later. Saving again updates the trade.` : 'Everything filled in. Saving again updates the trade.'}</span>
                </div>
              </div>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
};

export default ManualTrading;
