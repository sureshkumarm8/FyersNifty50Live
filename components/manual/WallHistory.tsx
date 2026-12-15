/**
 * WALL CONFIRMATIONS - live history chart for the Manual tab.
 *
 * Top: 1-minute bars (neutral), the floor and ceiling in force each minute (dashed step
 * lines), and the setup's decisive moments: ▲ LONG confirmed off the floor, ▼ SHORT
 * confirmed off the ceiling, ✕ a wall failed. A confirmation the panel blocked (AVOID) is
 * drawn hollow and grey and labelled "blocked", so the chart never reads as a GO the panel
 * refused (2026-12-14: two LONGs against a falling day looked like buy signals). Below, on the same time axis: two lanes
 * showing how far each side's setup had got every minute (at wall → stalling → turning →
 * confirmed). Hover any minute for its numbers. A table view lists the same events.
 *
 * Colours: blue = floor / LONG, orange = ceiling / SHORT (validated on the dark surface:
 * CVD ΔE 30, both inside the lightness band). Shapes and labels carry the same meaning,
 * so nothing depends on colour alone.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { Stage } from '../../services/wallSetup';
import type { SideDecision } from '../../services/wallDecision';
import { WallHistoryRow, windowRows, yDomain } from '../../services/wallHistory';

const C = {
  surface: '#0b1222',
  long: '#3b82f6',     // floor / LONG
  short: '#d9700a',    // ceiling / SHORT
  failed: '#d03b3b',   // status: critical (✕ wall failed lane cells, stop line, writers pulling out)
  good: '#0ca30c',     // status: good (target line)
  warn: '#fab219',     // status: warning (trigger line)
  barUp: '#94a3b8',
  barDown: '#475569',
  wick: '#64748b',
  grid: 'rgba(148,163,184,0.10)',
  axis: '#64748b',
  text: '#cbd5e1',
  muted: '#64748b'
};
/** Lane intensity per stage (sequential: one hue per side, light → full). */
const STAGE_ALPHA: Partial<Record<Stage, number>> = { AT_WALL: 0.25, STALLING: 0.45, TURNING: 0.7, CONFIRMED: 1 };
const STAGE_LABEL: Record<Stage, string> = { IDLE: 'idle', AT_WALL: 'at wall', STALLING: 'stalling', TURNING: 'turning', CONFIRMED: 'confirmed', FAILED: 'failed' };

const hhmm = (t: number) => new Date(t).toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' });
const fmt = (x: number | null | undefined, d = 0) => (x === null || x === undefined || !Number.isFinite(x) ? '—' : x.toLocaleString('en-IN', { maximumFractionDigits: d, minimumFractionDigits: d }));
const pct = (x: number | null) => (x === null ? '' : ` (${x > 0 ? '+' : ''}${x}% OI)`);

const memo = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } }
};

const WINDOWS: { label: string; minutes: number | null }[] = [
  { label: 'Day', minutes: null },
  { label: '1h', minutes: 60 },
  { label: '30m', minutes: 30 }
];

const PLOT_H = 230;
const LANE_H = 12;
const LANE_GAP = 6;
const WRITER_H = 16;
/** Writers' 5-min OI change is drawn to this many % at full height. */
const WRITER_CAP = 15;
const M = { top: 14, right: 72, bottom: 22, left: 72 };
/** Text halo so labels stay readable over bars and lines. */
const HALO = { stroke: '#0b1222', strokeWidth: 3, paintOrder: 'stroke' as const, strokeLinejoin: 'round' as const };

/**
 * The wall as horizontal runs: one segment per stretch of minutes at the same strike.
 * No vertical joins - a wall that moves to another strike starts a new run, so a busy
 * morning does not turn into a ladder of dashed verticals.
 */
function wallRuns(rows: WallHistoryRow[], key: 'floor' | 'ceiling', x: (i: number) => number, step: number, y: (v: number) => number): string {
  let d = '';
  let prev: number | null = null;
  rows.forEach((r, i) => {
    const v = r[key];
    const x0 = x(i) - step / 2, x1 = x(i) + step / 2;
    if (v === null) { prev = null; return; }
    d += v === prev ? ` H${x1.toFixed(1)}` : ` M${x0.toFixed(1)} ${y(v).toFixed(1)} H${x1.toFixed(1)}`;
    prev = v;
  });
  return d.trim();
}

/** Solid = a confirmation the panel allowed (GO); hollow grey = one it blocked (AVOID). */
const Triangle: React.FC<{ x: number; y: number; up: boolean; color: string; blocked?: boolean }> = ({ x, y, up, color, blocked }) => {
  const s = 6;
  const pts = up ? `${x},${y - s} ${x - s},${y + s * 0.8} ${x + s},${y + s * 0.8}` : `${x},${y + s} ${x - s},${y - s * 0.8} ${x + s},${y - s * 0.8}`;
  return blocked
    ? <polygon points={pts} fill={C.surface} stroke={C.muted} strokeWidth={1.6} strokeLinejoin="round" />
    : <polygon points={pts} fill={color} stroke={C.surface} strokeWidth={2} strokeLinejoin="round" />;
};
/** True when the panel blocked this confirmation (unknown verdict = not blocked, drawn as before). */
const isBlocked = (r: WallHistoryRow, side: 'LONG' | 'SHORT') => r.verdicts?.[side]?.allowed === false;

const Cross: React.FC<{ x: number; y: number; color: string }> = ({ x, y, color }) => (
  <g strokeLinecap="round">
    <path d={`M${x - 5} ${y - 5} L${x + 5} ${y + 5} M${x + 5} ${y - 5} L${x - 5} ${y + 5}`} stroke={C.surface} strokeWidth={5} />
    <path d={`M${x - 5} ${y - 5} L${x + 5} ${y + 5} M${x + 5} ${y - 5} L${x - 5} ${y + 5}`} stroke={color} strokeWidth={2.2} />
  </g>
);

export const WallHistory: React.FC<{
  rows: WallHistoryRow[];
  spot: number | null;
  closed: boolean;
  /** Live per-side reads: their trigger and plan levels are drawn on the chart. */
  decisions?: { long: SideDecision; short: SideDecision } | null;
}> = ({ rows, spot, closed, decisions }) => {
  const [win, setWin] = useState<number | null>(null); // whole day by default (user, 2026-12-08)
  const [view, setViewState] = useState<'chart' | 'table' | 'hidden'>(() => {
    const v = memo.get('manual_wall_view');
    return v === 'table' || v === 'hidden' ? v : 'chart';
  });
  const setView = (v: 'chart' | 'table' | 'hidden') => { setViewState(v); memo.set('manual_wall_view', v); };
  const [legendOpen, setLegendOpen] = useState(() => memo.get('manual_wall_legend') === 'open');
  const toggleLegend = () => { const n = !legendOpen; setLegendOpen(n); memo.set('manual_wall_legend', n ? 'open' : 'closed'); };
  const [hover, setHover] = useState<number | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(800);

  useEffect(() => {
    const el = boxRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(320, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const shown = useMemo(() => windowRows(rows, win), [rows, win]);
  // Levels that matter right now (trigger, plan), drawn only for live READY/GO reads.
  const active = useMemo(() => (closed ? [] : [decisions?.long, decisions?.short].filter((d): d is SideDecision => !!d && (d.verdict === 'GO' || d.verdict === 'READY'))), [decisions, closed]);
  const dom = useMemo(() => {
    const base = yDomain(shown);
    if (!base) return base;
    let [lo, hi] = base;
    for (const d of active) {
      for (const v of [d.trigger, d.plan?.entry, d.plan?.stop, d.plan?.target]) {
        if (typeof v !== 'number') continue;
        if (v < lo + 4 && lo - v <= 80) lo = v - 6;
        if (v > hi - 4 && v - hi <= 80) hi = v + 6;
      }
    }
    return [lo, hi] as [number, number];
  }, [shown, active]);
  const readings = shown.length ? Math.round(shown.reduce((s, r) => s + r.n, 0) / shown.length) : null;
  const keyEvents = useMemo(
    () => rows.flatMap(r => r.events.map(e => ({ ...e, verdict: e.stage === 'CONFIRMED' ? r.verdicts?.[e.side] : undefined }))).reverse(),
    [rows]
  );

  const header = (
    <div className="mb-3 flex flex-wrap items-center gap-2">
      <div className={`flex rounded-lg bg-slate-900 p-0.5 ${view === 'chart' ? '' : 'hidden'}`}>
        {WINDOWS.map(w => (
          <button key={w.label} type="button" onClick={() => setWin(w.minutes)}
            className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${win === w.minutes ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-slate-200'}`}>{w.label}</button>
        ))}
      </div>
      <div className="flex rounded-lg bg-slate-900 p-0.5">
        {(['chart', 'table', 'hidden'] as const).map(v => (
          <button key={v} type="button" onClick={() => setView(v)}
            className={`rounded-md px-2.5 py-1 text-[11px] font-semibold capitalize transition ${view === v ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-slate-200'}`}>{v === 'hidden' ? 'hide' : v}</button>
        ))}
      </div>
      <span className="ml-auto text-[10.5px] text-slate-500">
        {readings !== null ? `~${readings} reading${readings === 1 ? '' : 's'} per minute` : ''}
        {readings !== null && readings < 3 ? ' · highs/lows approximate' : ''}
      </span>
    </div>
  );

  const shell = (body: React.ReactNode) => <div ref={boxRef}>{header}{body}</div>;

  if (view === 'hidden') return shell(null);

  if (!rows.length || !dom) {
    return shell(
      <div>
        <div className="flex h-40 items-center justify-center rounded-xl border border-dashed border-slate-800 text-[12px] text-slate-500">
          {closed ? 'Market closed. The wall history fills in from 09:15 with live data.' : 'Waiting for the first completed minutes with an OI ladder…'}
        </div>
      </div>
    );
  }

  if (view === 'table') {
    return shell(
      <div>
        <div className="max-h-72 overflow-y-auto custom-scrollbar">
          <table className="w-full text-left text-[11.5px]">
            <thead className="sticky top-0 bg-slate-950 text-[9.5px] uppercase tracking-wider text-slate-500">
              <tr><th className="py-1.5 pr-3 font-semibold">time</th><th className="pr-3 font-semibold">setup</th><th className="pr-3 font-semibold">wall</th><th className="pr-3 font-semibold">Nifty</th><th className="font-semibold">what happened</th></tr>
            </thead>
            <tbody>
              {keyEvents.map((e, i) => (
                <tr key={i} className={`border-t border-white/[0.04] ${e.stage === 'CONFIRMED' || e.stage === 'FAILED' ? '' : 'opacity-60'}`}>
                  <td className="py-1.5 pr-3 font-mono text-slate-400">{hhmm(e.t)}</td>
                  <td className="pr-3 font-semibold text-slate-200">
                    <span aria-hidden style={{ color: e.side === 'LONG' ? C.long : C.short }}>{e.stage === 'FAILED' ? '✕' : e.side === 'LONG' ? '▲' : '▼'}</span>{' '}
                    {e.side} {e.stage === 'FAILED' ? `${e.side === 'LONG' ? 'floor' : 'ceiling'} failed` : STAGE_LABEL[e.stage]}
                    {e.verdict && <span className={`ml-1.5 text-[10px] font-bold ${e.verdict.allowed ? 'text-emerald-400' : 'text-slate-500'}`}>{e.verdict.allowed ? 'GO' : 'blocked'}</span>}
                  </td>
                  <td className="pr-3 font-mono text-slate-300">{e.wall}</td>
                  <td className="pr-3 font-mono text-slate-300">{fmt(e.spot, 1)}</td>
                  <td className="text-slate-400">{e.note}{e.verdict && !e.verdict.allowed && <span className="text-slate-500"> · {e.verdict.why}</span>}</td>
                </tr>
              ))}
              {!keyEvents.length && <tr><td colSpan={5} className="py-3 text-slate-500">No setup activity yet today.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // --- geometry
  const W = width;
  const plotW = W - M.left - M.right;
  const lanesTop = M.top + PLOT_H + M.bottom;
  const writersTop = lanesTop + LANE_H * 2 + LANE_GAP + 12;
  const H = writersTop + WRITER_H * 2 + LANE_GAP + 6;
  const n = shown.length;
  const step = plotW / Math.max(n, 1);
  const x = (i: number) => M.left + step * (i + 0.5);
  const [lo, hi] = dom;
  const y = (v: number) => M.top + ((hi - v) / (hi - lo)) * PLOT_H;
  const bodyW = Math.max(1.5, Math.min(9, step * 0.55));

  // gridlines at the 50-pt strikes (the walls live on them)
  const strikes: number[] = [];
  for (let s = Math.ceil(lo / 50) * 50; s <= hi; s += 50) strikes.push(s);
  if (strikes.length < 2) for (let s = Math.ceil(lo / 25) * 25; s <= hi; s += 25) if (!strikes.includes(s)) strikes.push(s);

  // time ticks
  const every = n <= 35 ? 5 : n <= 90 ? 15 : 30;
  const timeTicks = shown.map((r, i) => ({ r, i })).filter(({ r }) => Math.round(r.t / 60_000) % every === 0);

  const last = shown[n - 1];
  const lastLong = [...shown].reverse().find(r => r.events.some(e => e.side === 'LONG' && e.stage === 'CONFIRMED'));
  const lastShort = [...shown].reverse().find(r => r.events.some(e => e.side === 'SHORT' && e.stage === 'CONFIRMED'));
  const h = hover !== null ? shown[hover] : null;

  const onMove = (ev: React.MouseEvent<SVGRectElement>) => {
    const rect = (ev.currentTarget as SVGRectElement).getBoundingClientRect();
    const i = Math.floor(((ev.clientX - rect.left) / rect.width) * n);
    setHover(Math.max(0, Math.min(n - 1, i)));
  };

  const lane = (side: 'LONG' | 'SHORT', top: number) => (
    <g>
      <rect x={M.left} y={top} width={plotW} height={LANE_H} rx={3} fill="rgba(148,163,184,0.06)" />
      {shown.map((r, i) => {
        const st = side === 'LONG' ? r.long : r.short;
        if (st === 'IDLE') return null;
        const gap = step > 6 ? 1.5 : 0;
        const fill = st === 'FAILED' ? C.failed : side === 'LONG' ? C.long : C.short;
        return <rect key={i} x={x(i) - step / 2 + gap / 2} y={top} width={Math.max(0.8, step - gap)} height={LANE_H} rx={step > 6 ? 2 : 0} fill={fill} fillOpacity={st === 'FAILED' ? 1 : STAGE_ALPHA[st] ?? 0.2} />;
      })}
      <text x={M.left - 8} y={top + LANE_H - 2} textAnchor="end" fontSize={10} fill={C.text}>{side === 'LONG' ? '▲ LONG' : '▼ SHORT'}</text>
    </g>
  );

  /** Writers at the wall each minute: up = adding (wall defended), down = pulling out. */
  const writers = (side: 'LONG' | 'SHORT', top: number) => {
    const mid = top + WRITER_H / 2;
    return (
      <g>
        <line x1={M.left} x2={M.left + plotW} y1={mid} y2={mid} stroke="rgba(148,163,184,0.18)" />
        {shown.map((r, i) => {
          const v = side === 'LONG' ? r.floorOIChangePct : r.ceilingOIChangePct;
          if (v === null || v === 0) return null;
          const hgt = Math.max(1, (Math.min(Math.abs(v), WRITER_CAP) / WRITER_CAP) * (WRITER_H / 2 - 1));
          const w = Math.max(0.8, step - (step > 6 ? 1.5 : 0));
          return <rect key={i} x={x(i) - w / 2} y={v > 0 ? mid - hgt : mid} width={w} height={hgt} rx={step > 6 ? 1 : 0}
            fill={v > 0 ? (side === 'LONG' ? C.long : C.short) : C.failed} fillOpacity={v > 0 ? 0.75 : 0.9} />;
        })}
        <text x={M.left - 8} y={mid + 3} textAnchor="end" fontSize={9.5} fill={C.muted}>{side === 'LONG' ? 'floor OI' : 'ceiling OI'}</text>
      </g>
    );
  };

  /** Horizontal level from x0 to the right edge, labelled inside the plot. */
  const level = (v: number, x0: number, color: string, label: string, dash: string, key: string, labelDy = -4) => (
    <g key={key}>
      <line x1={x0} x2={M.left + plotW} y1={y(v)} y2={y(v)} stroke={color} strokeWidth={1.6} strokeDasharray={dash} strokeLinecap="round" />
      <text x={M.left + plotW - 4} y={y(v) + labelDy} textAnchor="end" fontSize={10} fontWeight={700} fill={C.text} {...HALO}>{label}</text>
    </g>
  );
  const fromX = (d: SideDecision) => {
    if (d.confirmedAt !== null) {
      const i = shown.findIndex(r => r.t === d.confirmedAt! - 60_000);
      if (i >= 0) return x(i);
    }
    // at least ~160 px long, so the levels read on the whole-day view too
    return Math.min(x(Math.max(0, n - 12)), M.left + plotW - 160);
  };
  const activeSide = (side: 'LONG' | 'SHORT') => active.some(d => d.side === side);

  return shell(
    <div>
      <div className="relative w-full select-none">
        <svg width={W} height={H} role="img" aria-label="Nifty 1-minute bars with floor and ceiling walls and setup confirmations">
          {/* strike grid + right axis */}
          {strikes.map(s => (
            <g key={s}>
              <line x1={M.left} x2={M.left + plotW} y1={y(s)} y2={y(s)} stroke={C.grid} />
              <text x={M.left + plotW + 6} y={y(s) + 3} fontSize={10} fill={C.axis} fontFamily="ui-monospace, monospace">{s}</text>
            </g>
          ))}
          {/* time axis */}
          {timeTicks.map(({ r, i }) => (
            <text key={r.t} x={x(i)} y={M.top + PLOT_H + 15} fontSize={10} fill={C.axis} textAnchor="middle" fontFamily="ui-monospace, monospace">{hhmm(r.t)}</text>
          ))}

          <defs>
            <clipPath id="wh-plot"><rect x={M.left} y={M.top - 8} width={plotW} height={PLOT_H + 16} /></clipPath>
          </defs>
          {/* walls */}
          <g clipPath="url(#wh-plot)">
            <path d={wallRuns(shown, 'floor', x, step, y)} fill="none" stroke={C.long} strokeWidth={2} strokeDasharray="5 4" strokeLinecap="round" />
            <path d={wallRuns(shown, 'ceiling', x, step, y)} fill="none" stroke={C.short} strokeWidth={2} strokeDasharray="5 4" strokeLinecap="round" />
            {/* the line in the sand: a close 5 pts beyond the current wall fails it */}
            {last.floor !== null && <rect x={M.left} width={plotW} y={y(last.floor)} height={Math.max(1, y(last.floor - 5) - y(last.floor))} fill={C.long} fillOpacity={0.12} />}
            {last.ceiling !== null && <rect x={M.left} width={plotW} y={y(last.ceiling + 5)} height={Math.max(1, y(last.ceiling) - y(last.ceiling + 5))} fill={C.short} fillOpacity={0.12} />}
          </g>

          {/* live trigger and plan levels */}
          <g clipPath="url(#wh-plot)">
            {active.map(d => {
              const x0 = fromX(d);
              const tag = d.side === 'LONG' ? '▲' : '▼';
              const out: React.ReactNode[] = [];
              if (d.verdict === 'READY' && d.trigger !== null) out.push(level(d.trigger, x0, C.warn, `${tag} trigger ${fmt(d.trigger)}`, '2 3', `${d.side}-trig`));
              if (d.plan) {
                const up = d.side === 'LONG';
                out.push(level(d.plan.target, x0, C.good, `${tag} target ${fmt(d.plan.target)}`, '6 4', `${d.side}-tgt`, up ? -4 : 12));
                out.push(level(d.plan.stop, x0, C.failed, `${tag} stop ${fmt(d.plan.stop)}`, '6 4', `${d.side}-stop`, up ? 12 : -4));
                if (d.verdict === 'GO') out.push(level(d.plan.entry, x0, '#f8fafc', `${tag} entry ${fmt(d.plan.entry)}`, '0', `${d.side}-entry`));
              }
              return <g key={d.side}>{out}</g>;
            })}
          </g>

          {/* bars */}
          {shown.map((r, i) => {
            const up = r.c >= r.o;
            const top = y(Math.max(r.o, r.c)), bot = y(Math.min(r.o, r.c));
            return (
              <g key={r.t} opacity={hover === null || hover === i ? 1 : 0.55}>
                <line x1={x(i)} x2={x(i)} y1={y(r.h)} y2={y(r.l)} stroke={C.wick} strokeWidth={1} />
                <rect x={x(i) - bodyW / 2} y={top} width={bodyW} height={Math.max(1.5, bot - top)} rx={1} fill={up ? C.barUp : C.barDown} />
              </g>
            );
          })}

          {/* decisive events */}
          {shown.map((r, i) => r.events.map((e, k) => {
            if (e.stage === 'CONFIRMED') {
              return e.side === 'LONG'
                ? <Triangle key={`${i}-${k}`} x={x(i)} y={y(r.l) + 12} up color={C.long} blocked={isBlocked(r, 'LONG')} />
                : <Triangle key={`${i}-${k}`} x={x(i)} y={y(r.h) - 12} up={false} color={C.short} blocked={isBlocked(r, 'SHORT')} />;
            }
            if (e.stage === 'FAILED') return <Cross key={`${i}-${k}`} x={x(i)} y={y(e.wall)} color={e.side === 'LONG' ? C.long : C.short} />;
            return null;
          }))}

          {/* direct labels: the latest confirmation per side, and the walls now */}
          {lastLong && !activeSide('LONG') && (() => {
            const i = shown.indexOf(lastLong);
            const tx = Math.min(x(i) + 9, M.left + plotW - 120);
            return <text x={tx} y={y(lastLong.l) + 24} fontSize={10.5} fill={C.text} fontWeight={600} {...HALO}>LONG {lastLong.events.find(e => e.side === 'LONG' && e.stage === 'CONFIRMED')!.wall} · {hhmm(lastLong.t)}{isBlocked(lastLong, 'LONG') && <tspan fill={C.muted}> · blocked</tspan>}</text>;
          })()}
          {lastShort && !activeSide('SHORT') && (() => {
            const i = shown.indexOf(lastShort);
            const tx = Math.min(x(i) + 9, M.left + plotW - 120);
            return <text x={tx} y={y(lastShort.h) - 20} fontSize={10.5} fill={C.text} fontWeight={600} {...HALO}>SHORT {lastShort.events.find(e => e.side === 'SHORT' && e.stage === 'CONFIRMED')!.wall} · {hhmm(lastShort.t)}{isBlocked(lastShort, 'SHORT') && <tspan fill={C.muted}> · blocked</tspan>}</text>;
          })()}
          {last.floor !== null && last.floor >= lo && last.floor <= hi && (
            <text x={M.left - 8} y={y(last.floor) + 3} textAnchor="end" fontSize={10} fill={C.text} {...HALO}>floor <tspan fontWeight={700}>{last.floor}</tspan></text>
          )}
          {last.ceiling !== null && last.ceiling >= lo && last.ceiling <= hi && (
            <text x={M.left - 8} y={y(last.ceiling) + 3} textAnchor="end" fontSize={10} fill={C.text} {...HALO}>ceiling <tspan fontWeight={700}>{last.ceiling}</tspan></text>
          )}
          {/* live price tag on the right axis */}
          {!closed && spot !== null && spot >= lo && spot <= hi && (
            <g>
              <line x1={M.left} x2={M.left + plotW} y1={y(spot)} y2={y(spot)} stroke="rgba(255,255,255,0.35)" strokeDasharray="2 3" />
              <rect x={M.left + plotW + 2} y={y(spot) - 8} width={M.right - 4} height={16} rx={4} fill="#f8fafc" />
              <text x={M.left + plotW + 2 + (M.right - 4) / 2} y={y(spot) + 3.5} fontSize={10} fontWeight={800} fill={C.surface} textAnchor="middle" fontFamily="ui-monospace, monospace">{Math.round(spot)}</text>
            </g>
          )}

          {/* stage lanes */}
          {lane('LONG', lanesTop)}
          {lane('SHORT', lanesTop + LANE_H + LANE_GAP)}
          {writers('LONG', writersTop)}
          {writers('SHORT', writersTop + WRITER_H + LANE_GAP)}

          {/* hover */}
          {hover !== null && (
            <line x1={x(hover)} x2={x(hover)} y1={M.top} y2={writersTop + WRITER_H * 2 + LANE_GAP} stroke="rgba(255,255,255,0.3)" />
          )}
          <rect x={M.left} y={M.top} width={plotW} height={H - M.top} fill="transparent"
            onMouseMove={onMove} onMouseLeave={() => setHover(null)} />
        </svg>

        {h && hover !== null && (
          <div className="pointer-events-none absolute z-10 w-60 rounded-xl border border-white/10 bg-slate-950/95 p-2.5 text-[11px] shadow-xl"
            style={{ left: Math.min(Math.max(8, x(hover) + 12), W - 248), top: M.top + 4 }}>
            <div className="mb-1 flex justify-between font-mono">
              <span className="font-bold text-white">{hhmm(h.t)}</span>
              <span className="text-slate-500">{h.n} reading{h.n === 1 ? '' : 's'}</span>
            </div>
            <div className="font-mono text-slate-300">O {fmt(h.o, 1)} · H {fmt(h.h, 1)}<br />L {fmt(h.l, 1)} · C {fmt(h.c, 1)}</div>
            <div className="mt-1.5 space-y-0.5 text-slate-300">
              <div><span style={{ color: C.long }}>▲</span> floor <b>{h.floor ?? '—'}</b><span className="text-slate-500">{pct(h.floorOIChangePct)}</span> · {STAGE_LABEL[h.long]}</div>
              <div><span style={{ color: C.short }}>▼</span> ceiling <b>{h.ceiling ?? '—'}</b><span className="text-slate-500">{pct(h.ceilingOIChangePct)}</span> · {STAGE_LABEL[h.short]}</div>
            </div>
            {h.events.length > 0 && (
              <div className="mt-1.5 space-y-0.5 border-t border-white/10 pt-1.5 text-slate-400">
                {h.events.map((e, i) => {
                  const v = e.stage === 'CONFIRMED' ? h.verdicts?.[e.side] : undefined;
                  return <div key={i}><b className="text-slate-200">{e.side} {STAGE_LABEL[e.stage]}</b> @{e.wall} · {e.note}
                    {v && <div className={v.allowed ? 'text-emerald-400' : 'text-slate-500'}>{v.allowed ? 'panel: GO' : `panel: blocked · ${v.why}`}</div>}</div>;
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* legend (collapsible) */}
      <button type="button" onClick={toggleLegend} aria-expanded={legendOpen} className="group mt-2 flex items-center gap-1.5 text-[10.5px] font-semibold text-slate-500 hover:text-slate-300">
        <span aria-hidden className={`inline-block text-[9px] transition-transform ${legendOpen ? 'rotate-90' : ''}`}>▶</span>How to read this chart
      </button>
      {legendOpen && <>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[10.5px] text-slate-400">
        <span className="inline-flex items-center gap-1.5"><svg width="18" height="6"><line x1="1" x2="17" y1="3" y2="3" stroke={C.long} strokeWidth="2" strokeDasharray="5 4" /></svg>floor (put wall)</span>
        <span className="inline-flex items-center gap-1.5"><svg width="18" height="6"><line x1="1" x2="17" y1="3" y2="3" stroke={C.short} strokeWidth="2" strokeDasharray="5 4" /></svg>ceiling (call wall)</span>
        <span className="inline-flex items-center gap-1.5"><svg width="14" height="14"><Triangle x={7} y={7} up color={C.long} /></svg>LONG confirmed</span>
        <span className="inline-flex items-center gap-1.5"><svg width="14" height="14"><Triangle x={7} y={7} up={false} color={C.short} /></svg>SHORT confirmed</span>
        <span className="inline-flex items-center gap-1.5"><svg width="14" height="14"><Triangle x={7} y={7} up color={C.long} blocked /></svg>confirmed but blocked by the panel (not a trade)</span>
        <span className="inline-flex items-center gap-1.5"><svg width="14" height="14"><Cross x={7} y={7} color={C.text} /></svg>wall failed</span>
        <span className="inline-flex items-center gap-1.5">
          lanes:
          {(['AT_WALL', 'STALLING', 'TURNING', 'CONFIRMED'] as Stage[]).map(s => (
            <span key={s} className="inline-flex items-center gap-1"><span className="inline-block h-2.5 w-3 rounded-sm" style={{ background: C.long, opacity: STAGE_ALPHA[s] }} />{STAGE_LABEL[s]}</span>
          ))}
          <span className="inline-flex items-center gap-1"><span className="inline-block h-2.5 w-3 rounded-sm" style={{ background: C.failed }} />failed</span>
        </span>
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[10.5px] text-slate-400">
        <span className="inline-flex items-center gap-1.5"><svg width="18" height="6"><line x1="1" x2="17" y1="3" y2="3" stroke={C.warn} strokeWidth="1.6" strokeDasharray="2 3" /></svg>trigger (the close that confirms)</span>
        <span className="inline-flex items-center gap-1.5"><svg width="18" height="6"><line x1="1" x2="17" y1="3" y2="3" stroke={C.good} strokeWidth="1.6" strokeDasharray="6 4" /></svg>target</span>
        <span className="inline-flex items-center gap-1.5"><svg width="18" height="6"><line x1="1" x2="17" y1="3" y2="3" stroke={C.failed} strokeWidth="1.6" strokeDasharray="6 4" /></svg>stop</span>
        <span className="inline-flex items-center gap-1.5"><span className="inline-block h-2.5 w-4 rounded-sm" style={{ background: C.long, opacity: 0.25 }} />5-pt fail zone at the wall</span>
        <span className="inline-flex items-center gap-1.5">
          OI strips:
          <span className="inline-flex items-center gap-1"><span className="inline-block h-2.5 w-2 rounded-sm" style={{ background: C.long, opacity: 0.75 }} />writers adding</span>
          <span className="inline-flex items-center gap-1"><span className="inline-block h-2.5 w-2 rounded-sm" style={{ background: C.failed }} />pulling out</span>
        </span>
      </div>
      </>}
    </div>
  );
};

export default WallHistory;
