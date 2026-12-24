/**
 * OPENING READ page (/opening.html) — what the first 10 minutes said, against history.
 * Standalone: reads data/openingModel/model.json (from scripts/openingModel.ts) and today's
 * snapshots from /api/get-history. It never writes anything and is not part of the main terminal.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { IST_DAY, IST_HM, openingFeatures, predictRange, predictUp, rowFromSnapshot, type LogitModel, type OpenFeatures, type RangeModel } from '../services/openingRead';

type Call = 'UP' | 'DOWN' | null;
interface ScoreRow { method: string; calls: number; right: number; hitPct: number | null; pts: number; }
interface DayRow {
  day: string; f: OpenFeatures; pUp: number;
  o: { close: number; rest: number; up: boolean; restRange: number };
  calls: Record<string, Call>; range: { model: number; median: number };
}
interface ModelFile {
  generatedAt: string; usableDays: number; daysSeen: number; skipped: { day: string; reason: string }[];
  scoreboard: { direction: ScoreRow[]; modelConfident: { calls: number; right: number }; range: { modelMAE: number; medianMAE: number } };
  days: DayRow[]; model: LogitModel | null; rangeModel: RangeModel | null; medianRestRange: number | null; upShare: number | null;
}

const LABEL: Record<string, string> = { model: 'Model', continuation: 'First 10 min continues', gap: 'Gap continues', majority: 'History majority' };
const POLL_MS = 30_000;

const signed = (v: number | null | undefined, d = 0) => (v === null || v === undefined || !Number.isFinite(v) ? '—' : `${v > 0 ? '+' : ''}${v.toFixed(d)}`);
const tone = (v: number | null | undefined) => (!v ? 'text-slate-300' : v > 0 ? 'text-emerald-400' : 'text-rose-400');
const callTone = (c: Call) => (c === 'UP' ? 'text-emerald-400' : c === 'DOWN' ? 'text-rose-400' : 'text-slate-500');

function Card({ title, children, right }: { title: string; children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-white/10 bg-slate-900/60 p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-400">{title}</h2>
        {right}
      </div>
      {children}
    </section>
  );
}

function Tile({ label, value, sub, cls }: { label: string; value: string; sub?: string; cls?: string }) {
  return (
    <div className="rounded-lg bg-slate-800/60 px-3 py-2">
      <div className="text-[11px] uppercase tracking-wide text-slate-500">{label}</div>
      <div className={`num font-mono text-lg font-semibold ${cls || 'text-slate-100'}`}>{value}</div>
      {sub && <div className="text-[11px] text-slate-500">{sub}</div>}
    </div>
  );
}

export default function OpeningPage() {
  const [model, setModel] = useState<ModelFile | null>(null);
  const [modelErr, setModelErr] = useState<string | null>(null);
  const [snaps, setSnaps] = useState<any[] | null>(null);
  const [liveErr, setLiveErr] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    fetch(`/data/openingModel/model.json?ts=${Date.now()}`)
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(`model.json ${r.status}`))))
      .then(setModel)
      .catch(e => setModelErr(`${e.message}. Run: npx tsx scripts/openingModel.ts`));
  }, []);

  useEffect(() => {
    let stop = false;
    const load = () =>
      fetch('/api/get-history?limit=1000')
        .then(r => r.json())
        .then(j => { if (!stop) { setSnaps(Array.isArray(j.data) ? j.data : []); setLiveErr(j.success === false ? j.error || 'no data' : null); } })
        .catch(e => !stop && setLiveErr(`live history unavailable (${e.message}) — is server.js running on :5001?`));
    load();
    const a = setInterval(load, POLL_MS), b = setInterval(() => setNow(Date.now()), 1000);
    return () => { stop = true; clearInterval(a); clearInterval(b); };
  }, []);

  const today = IST_DAY(now);
  const hm = IST_HM(now);

  const live = useMemo(() => {
    if (!snaps) return null;
    const sorted = [...snaps].sort((a, b) => a.timestamp - b.timestamp);
    const day = sorted.filter(s => IST_DAY(s.timestamp) === today && IST_HM(s.timestamp) >= '09:15' && IST_HM(s.timestamp) <= '15:30');
    const prev = sorted.filter(s => IST_DAY(s.timestamp) < today && IST_HM(s.timestamp) <= '15:30').at(-1);
    const prevClose = prev && IST_HM(prev.timestamp) >= '15:15' ? prev.niftyLTP : null;
    const rows = day.map(s => rowFromSnapshot(s, day[0]));
    const last = rows.at(-1);
    const res = rows.length ? openingFeatures(rows, prevClose) : null;
    const after = res?.ok ? rows.filter(r => IST_HM(r.t) > '09:25') : [];
    const hi = after.length && res?.ok ? Math.max(res.f.p25, ...after.map(r => r.price)) : null;
    const lo = after.length && res?.ok ? Math.min(res.f.p25, ...after.map(r => r.price)) : null;
    return { rows, last, res, prevClose, hi, lo, firstAt: rows[0] ? IST_HM(rows[0].t) : null };
  }, [snaps, today]);

  const f = live?.res?.ok ? live.res.f : null;
  const pUp = f && model?.model ? predictUp(model.model, f) : null;
  const expRange = f && model?.rangeModel ? Math.round(predictRange(model.rangeModel, f)) : null;
  const hit = (k: string) => model?.scoreboard.direction.find(s => s.method === k);
  const todayCalls: Record<string, Call> = f
    ? {
        model: pUp === null ? null : pUp >= 0.5 ? 'UP' : 'DOWN',
        continuation: f.ret10 > 0 ? 'UP' : f.ret10 < 0 ? 'DOWN' : null,
        gap: f.gap ? (f.gap > 0 ? 'UP' : 'DOWN') : null,
        majority: model?.upShare === null || model?.upShare === undefined ? null : model.upShare >= 50 ? 'UP' : 'DOWN',
      }
    : {};
  const phase = hm < '09:15' ? 'pre' : hm < '09:25' ? 'watch' : hm <= '15:30' ? 'session' : 'closed';
  const minsLeft = phase === 'watch' ? (() => { const [h, m] = hm.split(':').map(Number); return 9 * 60 + 25 - (h * 60 + m); })() : 0;
  const best = model?.scoreboard.direction.reduce((a, b) => ((b.hitPct ?? 0) > (a.hitPct ?? 0) ? b : a));
  const modelBeatsMajority = (hit('model')?.hitPct ?? 0) > (hit('majority')?.hitPct ?? 0);

  return (
    <div className="mx-auto max-w-6xl px-4 py-5">
      <header className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-100">Opening read</h1>
          <p className="text-sm text-slate-400">What 09:15–09:25 said about the rest of the day, checked against every clean day we recorded.</p>
        </div>
        <div className="flex items-center gap-3 text-sm">
          <span className="num font-mono text-slate-300">{today} · {hm} IST</span>
          <a href="/" className="rounded-md border border-white/10 px-3 py-1.5 text-slate-300 hover:bg-white/5">← Terminal</a>
        </div>
      </header>

      {model && (
        <div className={`mb-4 rounded-lg border px-4 py-3 text-sm ${modelBeatsMajority ? 'border-amber-500/30 bg-amber-500/10 text-amber-200' : 'border-rose-500/30 bg-rose-500/10 text-rose-200'}`}>
          <b>Experimental — reading aid, not a signal.</b> Tested leave-one-day-out on {model.usableDays} clean days.{' '}
          {modelBeatsMajority
            ? `The model edged "history majority" (${hit('model')?.hitPct}% vs ${hit('majority')?.hitPct}%) — too few days to trust.`
            : `The model does not beat simply calling "${(model.upShare ?? 0) >= 50 ? 'UP' : 'DOWN'}" every day (${hit('model')?.hitPct}% vs ${hit('majority')?.hitPct}%). The order-book numbers have shown no edge yet.`}
        </div>
      )}
      {modelErr && <div className="mb-4 rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">{modelErr}</div>}

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Card
            title="Today"
            right={
              <span className="text-xs text-slate-500">
                {phase === 'pre' && 'market opens 09:15'}
                {phase === 'watch' && <span className="text-amber-300">watching the open · {minsLeft} min to 09:25</span>}
                {phase === 'session' && 'read locked at 09:25 · refreshes every 30 s'}
                {phase === 'closed' && 'session closed'}
              </span>
            }
          >
            {liveErr && <p className="mb-2 text-sm text-rose-300">{liveErr}</p>}
            {!live && !liveErr && <p className="text-sm text-slate-400">Loading today's snapshots…</p>}
            {live && !live.rows.length && <p className="text-sm text-slate-400">No snapshots for today yet{phase === 'pre' ? ' — the read starts at 09:15.' : '. Is the terminal tab open with a fresh token?'}</p>}
            {live?.res && !live.res.ok && live.rows.length > 0 && (
              <p className="text-sm text-amber-300">
                {phase === 'watch' ? `Collecting… (${live.rows.length} rows since ${live.firstAt})` : `Can't read today honestly: ${'reason' in live.res ? live.res.reason : 'unknown'}.`}
              </p>
            )}
            {f && (
              <>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <Tile label="Gap vs prev close" value={signed(f.gap)} sub={f.prevClose ? `prev ${f.prevClose}` : 'prev close unknown'} cls={tone(f.gap)} />
                  <Tile label="First 10 min" value={signed(f.ret10)} sub={`${f.p0} → ${f.p25}`} cls={tone(f.ret10)} />
                  <Tile label="First 10 range" value={f.range10.toFixed(0)} sub="pts high−low" />
                  <Tile label="Breadth 09:25" value={signed(f.breadth25)} sub="adv − dec" cls={tone(f.breadth25)} />
                  <Tile label="Options flow" value={signed(f.optSent10)} sub={`calls ${signed(f.callSent10)} · puts ${signed(f.putSent10)}`} cls={tone(f.optSent10)} />
                  <Tile label="Stock flow" value={signed(f.stockSent10)} sub="bids vs offers since 09:16" cls={tone(f.stockSent10)} />
                  <Tile label="PCR 09:25" value={f.pcr25 === null ? '—' : f.pcr25.toFixed(2)} sub={`change ${signed(f.dPcr10, 3)}`} />
                  <Tile label="Now vs 09:25" value={live?.last ? signed(live.last.price - f.p25) : '—'} sub={live?.last ? `${live.last.price} at ${IST_HM(live.last.t)}` : ''} cls={tone(live?.last ? live.last.price - f.p25 : 0)} />
                </div>

                <h3 className="mb-2 mt-4 text-xs font-semibold uppercase tracking-wide text-slate-500">Close vs 09:25 — what each method says (and how often it was right)</h3>
                <div className="grid gap-2 sm:grid-cols-2">
                  {(['model', 'continuation', 'gap', 'majority'] as const).map(k => (
                    <div key={k} className="flex items-center justify-between rounded-lg bg-slate-800/60 px-3 py-2">
                      <div>
                        <div className="text-sm text-slate-200">{LABEL[k]}</div>
                        <div className="text-[11px] text-slate-500">
                          {hit(k) ? `right ${hit(k)!.right}/${hit(k)!.calls} (${hit(k)!.hitPct}%) in history` : ''}
                          {k === 'model' && pUp !== null ? ` · p(up) ${(pUp * 100).toFixed(0)}%` : ''}
                          {k === 'majority' && model?.upShare !== null ? ` · up on ${model?.upShare}% of days` : ''}
                        </div>
                      </div>
                      <div className={`font-mono text-lg font-bold ${callTone(todayCalls[k] ?? null)}`}>{todayCalls[k] ?? '—'}</div>
                    </div>
                  ))}
                </div>

                <h3 className="mb-2 mt-4 text-xs font-semibold uppercase tracking-wide text-slate-500">Rest-of-day range after 09:25</h3>
                <RangeBar expected={expRange} median={model?.medianRestRange ?? null} hi={live?.hi ?? null} lo={live?.lo ?? null} p25={f.p25} />
              </>
            )}
          </Card>
        </div>

        <Card title="Scoreboard" right={<span className="text-xs text-slate-500">{model ? `${model.usableDays} days` : ''}</span>}>
          {model ? (
            <>
              <table className="w-full text-sm">
                <thead className="text-left text-[11px] uppercase text-slate-500">
                  <tr><th className="pb-1">Method</th><th className="pb-1 text-right">Right</th><th className="pb-1 text-right">Follow to close</th></tr>
                </thead>
                <tbody className="num font-mono">
                  {model.scoreboard.direction.map(s => (
                    <tr key={s.method} className={`border-t border-white/5 ${best?.method === s.method ? 'text-slate-100' : 'text-slate-400'}`}>
                      <td className="py-1.5 font-sans">{LABEL[s.method] || s.method}</td>
                      <td className="py-1.5 text-right">{s.hitPct ?? '—'}% <span className="text-slate-600">({s.right}/{s.calls})</span></td>
                      <td className={`py-1.5 text-right ${tone(s.pts)}`}>{signed(s.pts)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-3 text-xs text-slate-400">
                Range error: model {model.scoreboard.range.modelMAE} pts vs median {model.scoreboard.range.medianMAE} pts.
                {' '}"Follow to close" = spot points from 09:25 to the close, no costs.
              </p>
              <p className="mt-2 text-xs text-slate-500">
                Only {model.usableDays} of {model.daysSeen} recorded days had the feed running from 09:15. Every clean open adds one test day.
              </p>
            </>
          ) : (
            <p className="text-sm text-slate-400">{modelErr ? 'No model file.' : 'Loading…'}</p>
          )}
        </Card>
      </div>

      {model && (
        <div className="mt-4">
          <Card title="Every clean day (each scored by a model that never saw it)">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-sm">
                <thead className="text-left text-[11px] uppercase text-slate-500">
                  <tr>
                    <th className="pb-2">Day</th><th className="pb-2 text-right">Gap</th><th className="pb-2 text-right">First 10</th><th className="pb-2 text-right">Breadth</th>
                    <th className="pb-2 text-right">Options</th><th className="pb-2 text-right">Stocks</th><th className="pb-2 text-right">p(up)</th>
                    <th className="pb-2 text-right">Close vs 09:25</th><th className="pb-2 text-right">Range (pred)</th><th className="pb-2 text-center">Model</th>
                  </tr>
                </thead>
                <tbody className="num font-mono">
                  {[...model.days].reverse().map(d => {
                    const right = d.calls.model === (d.o.up ? 'UP' : 'DOWN');
                    return (
                      <tr key={d.day} className="border-t border-white/5 text-slate-300">
                        <td className="py-1.5 font-sans">{d.day}</td>
                        <td className={`py-1.5 text-right ${tone(d.f.gap)}`}>{signed(d.f.gap)}</td>
                        <td className={`py-1.5 text-right ${tone(d.f.ret10)}`}>{signed(d.f.ret10)}</td>
                        <td className={`py-1.5 text-right ${tone(d.f.breadth25)}`}>{signed(d.f.breadth25)}</td>
                        <td className={`py-1.5 text-right ${tone(d.f.optSent10)}`}>{signed(d.f.optSent10)}</td>
                        <td className={`py-1.5 text-right ${tone(d.f.stockSent10)}`}>{signed(d.f.stockSent10)}</td>
                        <td className="py-1.5 text-right">{(d.pUp * 100).toFixed(0)}%</td>
                        <td className={`py-1.5 text-right ${tone(d.o.rest)}`}>{signed(d.o.rest)}</td>
                        <td className="py-1.5 text-right">{d.o.restRange.toFixed(0)} <span className="text-slate-600">({d.range.model})</span></td>
                        <td className={`py-1.5 text-center ${right ? 'text-emerald-400' : 'text-rose-400'}`}>{right ? '✓' : '✗'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-xs text-slate-500">
              Skipped ({model.skipped.length}): {model.skipped.slice(-8).map(s => `${s.day} — ${s.reason}`).join(' · ')}{model.skipped.length > 8 ? ' …' : ''}
            </p>
            <p className="mt-1 text-xs text-slate-500">Model file {new Date(model.generatedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}. Refresh after a session: <code className="text-slate-400">npx tsx scripts/openingModel.ts</code></p>
          </Card>
        </div>
      )}
    </div>
  );
}

function RangeBar({ expected, median, hi, lo, p25 }: { expected: number | null; median: number | null; hi: number | null; lo: number | null; p25: number }) {
  const used = hi !== null && lo !== null ? Math.round(hi - lo) : null;
  const target = expected ?? median;
  const pctUsed = used !== null && target ? Math.min(100, Math.round((100 * used) / target)) : 0;
  return (
    <div className="rounded-lg bg-slate-800/60 px-3 py-3">
      <div className="mb-2 flex flex-wrap justify-between gap-2 text-sm">
        <span className="text-slate-300">So far <b className="num font-mono text-slate-100">{used ?? '—'}</b> pts{hi !== null && lo !== null ? <span className="text-slate-500"> ({lo} – {hi}, 09:25 at {p25})</span> : null}</span>
        <span className="text-slate-400">typical <b className="num font-mono text-slate-200">{target ?? '—'}</b> pts{median !== null && expected !== null ? <span className="text-slate-500"> (model {expected} · median {median})</span> : null}</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-slate-700">
        <div className={`h-full ${pctUsed >= 100 ? 'bg-amber-400' : 'bg-sky-500'}`} style={{ width: `${pctUsed}%` }} />
      </div>
      <p className="mt-2 text-[11px] text-slate-500">{pctUsed >= 100 ? 'Already at or past a typical rest-of-day range.' : 'Share of a typical rest-of-day range already used.'} The range model is no better than the median so far.</p>
    </div>
  );
}
