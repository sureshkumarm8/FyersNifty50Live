/**
 * The two side reads above the wall chart: LONG off the floor | SHORT off the ceiling.
 * Each answers, at a glance: where is the setup, what exact close confirms it, what is
 * the plan, and what is for / against it. Built from services/wallDecision.ts.
 *
 * Verdict tones use the status palette with an icon AND a word, never colour alone:
 *   ✓ CONFIRMED (good) · ◎ TRIGGER SET (warning) · ◌ AT THE WALL (neutral)
 *   ✕ SKIP (critical) · – NO SETUP (muted)
 */
import React from 'react';
import type { SideDecision, Verdict } from '../../services/wallDecision';
import type { Stage } from '../../services/wallSetup';

const SIDE = { LONG: '#3b82f6', SHORT: '#d9700a' };
const TONE: Record<Verdict, { icon: string; word: string; fg: string; bg: string; ring: string; glow?: string }> = {
  GO: { icon: '✓', word: 'Confirmed', fg: '#4ade80', bg: 'rgba(12,163,12,0.16)', ring: 'rgba(12,163,12,0.55)', glow: '0 0 0 1px rgba(12,163,12,0.45), 0 12px 40px -12px rgba(12,163,12,0.55)' },
  READY: { icon: '◎', word: 'Trigger set', fg: '#fab219', bg: 'rgba(250,178,25,0.14)', ring: 'rgba(250,178,25,0.5)', glow: '0 0 0 1px rgba(250,178,25,0.35), 0 12px 36px -14px rgba(250,178,25,0.45)' },
  WATCH: { icon: '◌', word: 'At the wall', fg: '#cbd5e1', bg: 'rgba(148,163,184,0.12)', ring: 'rgba(148,163,184,0.35)' },
  AVOID: { icon: '✕', word: 'Skip', fg: '#f87171', bg: 'rgba(208,59,59,0.16)', ring: 'rgba(208,59,59,0.5)' },
  NONE: { icon: '–', word: 'No setup', fg: '#94a3b8', bg: 'rgba(100,116,139,0.10)', ring: 'rgba(100,116,139,0.25)' }
};
const STEPS: Stage[] = ['AT_WALL', 'STALLING', 'TURNING', 'CONFIRMED'];
const STEP_LABEL: Record<string, string> = { AT_WALL: 'at wall', STALLING: 'stalling', TURNING: 'turning', CONFIRMED: 'confirmed' };
const fmt = (n: number | null | undefined, d = 0) => (n === null || n === undefined || !Number.isFinite(n) ? '—' : n.toLocaleString('en-IN', { maximumFractionDigits: d, minimumFractionDigits: d }));
const signed = (n: number | null) => (n === null ? '—' : `${n > 0 ? '+' : ''}${fmt(n, 0)}`);

const Side: React.FC<{ d: SideDecision; closed: boolean }> = ({ d, closed }) => {
  const t = TONE[closed ? 'NONE' : d.verdict];
  const color = SIDE[d.side];
  const long = d.side === 'LONG';
  const stageIdx = d.verdict === 'GO' ? 3 : STEPS.indexOf(d.stage);
  const rr = d.plan && d.plan.risk > 0 ? Math.round((d.plan.reward / d.plan.risk) * 10) / 10 : null;

  return (
    <div className="relative overflow-hidden rounded-2xl border bg-slate-950/70 p-4 transition-shadow"
      style={{ borderColor: t.ring, boxShadow: t.glow }}>
      {/* side colour rail */}
      <div className="absolute inset-y-0 left-0 w-1" style={{ background: color }} />

      {/* top row: side, wall, verdict */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-[0.14em] text-slate-400">
            <span style={{ color }}>{long ? '▲' : '▼'}</span>{d.side} · off the {long ? 'floor' : 'ceiling'}
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-[28px] font-black leading-none tracking-tight text-white">{d.wall ?? '—'}</span>
            {d.distToWall !== null && !closed && (
              <span className="font-mono text-[12px] font-semibold text-slate-400" title={`Price is ${Math.abs(d.distToWall)} pts ${d.distToWall >= 0 ? (long ? 'above the floor' : 'below the ceiling') : (long ? 'below the floor' : 'above the ceiling')}`}>
                {signed(d.distToWall)} pts
              </span>
            )}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            {d.wallOILakh !== null ? <><b className="text-slate-200">{d.wallOILakh} L</b> {long ? 'puts' : 'calls'}</> : 'OI —'}
            {d.wallOIChangePct !== null && (
              <span className={d.wallOIChangePct > 0 ? 'text-slate-300' : 'text-[#f87171]'}>
                {' · '}{d.wallOIChangePct > 0 ? '▲ adding' : '▼ pulling out'} {d.wallOIChangePct > 0 ? '+' : ''}{d.wallOIChangePct}%
              </span>
            )}
          </div>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-black uppercase tracking-wider"
          style={{ background: t.bg, color: t.fg, boxShadow: `inset 0 0 0 1px ${t.ring}` }}>
          <span aria-hidden>{t.icon}</span>{t.word}
        </span>
      </div>

      {/* the read */}
      <div className="mt-3">
        <div className="text-[15px] font-bold leading-snug text-white">{closed ? 'Market closed' : d.headline}</div>
        <div className="mt-0.5 text-[12px] leading-snug text-slate-400">{closed ? 'Reads resume at 09:15.' : d.sub}</div>
      </div>

      {/* stage track */}
      <div className="mt-3">
        <div className="flex items-center gap-1">
          {STEPS.map((s, i) => {
            const on = !closed && i <= stageIdx;
            return (
              <React.Fragment key={s}>
                <div className="h-2 flex-1 rounded-full transition-colors"
                  style={{ background: on ? color : 'rgba(148,163,184,0.14)', opacity: on ? 0.35 + 0.65 * ((i + 1) / STEPS.length) : 1 }} />
              </React.Fragment>
            );
          })}
        </div>
        <div className="mt-1 grid grid-cols-4 text-[9.5px] uppercase tracking-wider text-slate-500">
          {STEPS.map((s, i) => <span key={s} className={!closed && i === stageIdx ? 'font-bold text-slate-200' : ''}>{STEP_LABEL[s]}</span>)}
        </div>
      </div>

      {/* plan */}
      {d.plan && !closed && (
        <div className="mt-3 grid grid-cols-4 gap-1.5 text-center">
          {[
            ['entry', fmt(d.plan.entry), 'text-white'],
            ['stop', fmt(d.plan.stop), 'text-[#f87171]'],
            ['target', fmt(d.plan.target), 'text-[#4ade80]'],
            ['R : R', rr === null ? '—' : `${rr}`, rr !== null && rr >= 1.5 ? 'text-white' : 'text-[#fab219]']
          ].map(([l, v, c]) => (
            <div key={l} className="rounded-lg border border-white/[0.06] bg-slate-900/70 px-1 py-1.5">
              <div className="text-[9px] uppercase tracking-wider text-slate-500">{l}</div>
              <div className={`font-mono text-[13px] font-black ${c}`}>{v}</div>
            </div>
          ))}
          <div className="col-span-4 -mt-0.5 text-left text-[10px] text-slate-500">
            risk {fmt(d.plan.risk, 1)} · reward {fmt(d.plan.reward, 1)} pts{d.plan.targetCapped ? ' · target capped 5 pts before the next wall' : ''}
            {d.plan.stopCapped ? <span title="The entry is far from the wall, so wall - 5 would risk more than 30 pts. The stop is 30 pts from the entry instead (13-day backtest: same profit, worst loss -30 instead of -56)."> · <b className="text-[#fab219]">stop capped at 30</b> (wall − 5 = {fmt(d.plan.wall - (d.plan.side === 'LONG' ? 5 : -5))})</span> : null}
            {' · '}<span className="text-slate-400" title="If neither target nor stop is hit within 60 min of the confirmation, exit at market. This is the exit the replay was measured with.">
              {d.timeExitAt ? <>time exit <b className="text-slate-200">{new Date(d.timeExitAt).toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' })}</b></> : 'time exit 60 min after the confirm'}
            </span>
          </div>
        </div>
      )}

      {/* with the day? — the three checks the replay found decisive */}
      {(() => {
        const ALIGN = ['open', 'breadth', 'trend'];
        const align = d.checks.filter(c => ALIGN.includes(c.id));
        const rest = d.checks.filter(c => !ALIGN.includes(c.id));
        const chip = (c: typeof d.checks[number]) => (
          <span key={c.id} title={c.detail}
            className={`inline-flex cursor-help items-center gap-1 rounded-md px-1.5 py-0.5 text-[10.5px] ${c.ok === true ? 'bg-[rgba(12,163,12,0.12)] text-[#86efac]' : c.ok === false ? 'bg-[rgba(208,59,59,0.14)] text-[#fca5a5]' : 'bg-slate-800/70 text-slate-400'}`}>
            <span aria-hidden className="font-bold">{c.ok === true ? '✓' : c.ok === false ? '✕' : '?'}</span>{c.label}
          </span>
        );
        return (
          <>
            <div className={`mt-3 rounded-xl border p-2 ${closed ? 'border-white/[0.06]' : d.dayAligned ? 'border-[rgba(12,163,12,0.35)] bg-[rgba(12,163,12,0.06)]' : 'border-[rgba(208,59,59,0.35)] bg-[rgba(208,59,59,0.06)]'}`}>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-slate-300">With the day?</span>
                {!closed && (
                  <span className={`text-[11px] font-black ${d.dayAligned ? 'text-[#4ade80]' : 'text-[#f87171]'}`}
                    title="A confirmation only counts when all three hold (after 11:30 the 5-min closes must step with the trade). Replay over 12 sessions: 75% target, +647 pts, vs 48% for every confirmation. Small sample: a strong filter, not a guarantee.">
                    {d.dayAligned ? '✓ yes · counts' : '✕ no · does not count'}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-1">{align.map(chip)}</div>
            </div>
            <div className="mt-2 flex flex-wrap gap-1">{rest.map(chip)}</div>
            <div className="mt-1.5 text-[10px] text-slate-500">
              {d.forCount} for · {d.againstCount} against{d.blockers.length ? <> · <span className="cursor-help text-[#fca5a5]" title="Not confirmed when: not with the day, writers pulling out of this wall, 3+ market checks against, or the confirming bar is outside 09:20–14:45 (the only window the replay tested).">blocked: {d.blockers.join(', ')}</span></> : null}
            </div>
            {!closed && d.warnings.length > 0 && (
              <div className="mt-1 text-[10.5px] text-[#fab219]" title="Cautions only: in the 10-day replay these removed more winners than losers, so they no longer block a confirmation.">
                ⚠ {d.warnings.join(' · ')}
              </div>
            )}
          </>
        );
      })()}
    </div>
  );
};

export const WallDecisionPanel: React.FC<{ long: SideDecision; short: SideDecision; closed: boolean }> = ({ long, short, closed }) => (
  <div>
    <div className="grid gap-3 md:grid-cols-2">
      <Side d={long} closed={closed} />
      <Side d={short} closed={closed} />
    </div>
  </div>
);

export default WallDecisionPanel;
