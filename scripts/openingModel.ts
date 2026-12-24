/**
 * OPENING MODEL (2026-12-22) — can the first 10 minutes (09:15–09:25) predict the rest of the day?
 *
 *   npx tsx scripts/openingModel.ts
 *
 * Reads every market_history_log_*.csv under ~/Downloads. Each day is taken from ONE file (the one with
 * the most market rows): exports cover different option strike lists, so mixing files mixes quantity scales.
 * builds 09:25 features per day (services/openingRead.ts), and scores, leave-one-day-out:
 *   direction (close vs 09:25): model vs "first 10 min continues", "gap continues", "majority"
 *   rest-of-day range: model vs "median of the other days"
 * Writes data/openingModel/model.json, read by opening.html (served at /opening.html).
 */
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
import { IST_DAY, IST_HM, openingFeatures, openingOutcome, fitLogit, predictUp, fitRange, predictRange, marketRows, type OpenRow, type OpenFeatures, type OpenOutcome } from '../services/openingRead.ts';

// ---- load
const perFileDay = new Map<string, Map<string, OpenRow[]>>(); // day -> file -> rows
const files: string[] = [];
(function walk(dir: string, depth = 0) {
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f);
    let st; try { st = fs.statSync(p); } catch { continue; }
    if (st.isDirectory()) { if (depth < 3 && !f.startsWith('.')) walk(p, depth + 1); }
    else if (/^market_history_log.*\.csv$/.test(f)) files.push(p);
  }
})(path.join(os.homedir(), 'Downloads'));
for (const p of files) {
  const lines = fs.readFileSync(p, 'utf8').split('\n').filter(Boolean);
  const unq = (s: string) => s.replace(/^"|"$/g, '');
  const head = lines[0].split(',').map(unq);
  const ix = (k: string) => head.indexOf(k);
  if (ix('callsBuyQty') < 0 || ix('timestamp') < 0) continue;
  const oi = ix('oiLadder'); // last column; may contain commas
  for (const l of lines.slice(1)) {
    const c = l.split(',').map(unq);
    const n = (k: string) => Number(c[ix(k)]);
    const t = n('timestamp');
    if (!Number.isFinite(t) || !(n('niftyLtp') > 0)) continue;
    const r: OpenRow = { t, price: n('niftyLtp'), adv: n('adv'), dec: n('dec'), stockSent: Number.isFinite(n('stockSent')) ? n('stockSent') : null, callsBuy: n('callsBuyQty'), callsSell: n('callsSellQty'), putsBuy: n('putsBuyQty'), putsSell: n('putsSellQty'), callsOI: n('callsOI'), putsOI: n('putsOI') };
    void oi;
    const d = IST_DAY(t);
    if (!perFileDay.has(d)) perFileDay.set(d, new Map());
    const m = perFileDay.get(d)!;
    if (!m.has(p)) m.set(p, []);
    m.get(p)!.push(r);
  }
}
const byDay = new Map<string, Map<number, OpenRow>>();
for (const [d, m] of perFileDay) {
  const best = [...m.values()].sort((a, b) => marketRows(b).length - marketRows(a).length)[0];
  byDay.set(d, new Map(best.map(r => [r.t, r])));
}

// ---- per-day features and outcomes
const allDays = [...byDay.keys()].sort();
const isPrevTradingDay = (prev: string, day: string) => {
  const a = new Date(prev + 'T00:00:00Z'), b = new Date(day + 'T00:00:00Z');
  const gap = (b.getTime() - a.getTime()) / 864e5;
  return gap === 1 || (b.getUTCDay() === 1 && gap === 3); // yesterday, or Friday before a Monday
};
interface Day { day: string; f: OpenFeatures; o: OpenOutcome | null; }
const usable: Day[] = [];
const skipped: { day: string; reason: string }[] = [];
for (let i = 0; i < allDays.length; i++) {
  const d = allDays[i];
  const rows = marketRows([...byDay.get(d)!.values()]);
  if (rows.length < 100) { skipped.push({ day: d, reason: `${rows.length} market rows` }); continue; }
  const prev = i > 0 && isPrevTradingDay(allDays[i - 1], d) ? marketRows([...byDay.get(allDays[i - 1])!.values()]) : [];
  const prevClose = prev.length && IST_HM(prev.at(-1)!.t) >= '15:15' ? prev.at(-1)!.price : null;
  const res = openingFeatures(rows, prevClose);
  if (!res.ok) { skipped.push({ day: d, reason: res.reason }); continue; }
  const o = openingOutcome(rows, res.f.p25);
  if (!o) { skipped.push({ day: d, reason: `session ends ${IST_HM(rows.at(-1)!.t)}` }); continue; }
  usable.push({ day: d, f: res.f, o });
}

// ---- leave-one-day-out
const sign = (v: number) => (v > 0 ? 1 : v < 0 ? -1 : 0);
const rows = usable.map((u, i) => {
  const others = usable.filter((_, j) => j !== i);
  const m = fitLogit(others.map(x => x.f), others.map(x => (x.o!.up ? 1 : 0)));
  const pUp = predictUp(m, u.f);
  const rm = fitRange(others.map(x => x.f), others.map(x => x.o!.restRange));
  const upShare = others.filter(x => x.o!.up).length / others.length;
  const med = [...others.map(x => x.o!.restRange)].sort((a, b) => a - b)[Math.floor(others.length / 2)];
  return {
    day: u.day, f: u.f, o: u.o!,
    pUp: Math.round(pUp * 100) / 100,
    calls: {
      model: pUp >= 0.5 ? 'UP' : 'DOWN',
      continuation: sign(u.f.ret10) > 0 ? 'UP' : sign(u.f.ret10) < 0 ? 'DOWN' : null,
      gap: u.f.gap === null || u.f.gap === 0 ? null : u.f.gap > 0 ? 'UP' : 'DOWN',
      majority: upShare >= 0.5 ? 'UP' : 'DOWN',
    } as Record<string, 'UP' | 'DOWN' | null>,
    range: { model: Math.round(predictRange(rm, u.f)), median: Math.round(med) },
  };
});
const actual = (r: (typeof rows)[number]) => (r.o.up ? 'UP' : 'DOWN');
const score = (k: string) => {
  const made = rows.filter(r => r.calls[k] !== null);
  const right = made.filter(r => r.calls[k] === actual(r));
  // points if you had followed the call from 09:25 to the close (spot pts, no costs)
  const pts = made.reduce((s, r) => s + (r.calls[k] === 'UP' ? r.o.rest : -r.o.rest), 0);
  return { method: k, calls: made.length, right: right.length, hitPct: made.length ? Math.round((100 * right.length) / made.length) : null, pts: Math.round(pts) };
};
const confident = rows.filter(r => r.pUp >= 0.65 || r.pUp <= 0.35);
const scoreboard = {
  direction: ['model', 'continuation', 'gap', 'majority'].map(score),
  modelConfident: { calls: confident.length, right: confident.filter(r => r.calls.model === actual(r)).length },
  range: {
    modelMAE: Math.round(rows.reduce((s, r) => s + Math.abs(r.range.model - r.o.restRange), 0) / Math.max(1, rows.length)),
    medianMAE: Math.round(rows.reduce((s, r) => s + Math.abs(r.range.median - r.o.restRange), 0) / Math.max(1, rows.length)),
  },
};

// ---- final models on every usable day (what the page applies to today)
const final = usable.length >= 5 ? fitLogit(usable.map(u => u.f), usable.map(u => (u.o!.up ? 1 : 0))) : null;
const finalRange = usable.length >= 5 ? fitRange(usable.map(u => u.f), usable.map(u => u.o!.restRange)) : null;
const out = {
  generatedAt: new Date().toISOString(),
  files: files.length,
  daysSeen: allDays.length,
  usableDays: usable.length,
  skipped,
  scoreboard,
  days: rows,
  model: final,
  rangeModel: finalRange,
  medianRestRange: usable.length ? [...usable.map(u => u.o!.restRange)].sort((a, b) => a - b)[Math.floor(usable.length / 2)] : null,
  upShare: usable.length ? Math.round((100 * usable.filter(u => u.o!.up).length) / usable.length) : null,
  note: 'Leave-one-day-out on few days. A hint, not proof. Re-run after each clean session: npx tsx scripts/openingModel.ts',
};
fs.mkdirSync('data/openingModel', { recursive: true });
fs.writeFileSync('data/openingModel/model.json', JSON.stringify(out, null, 1));

console.log(`${files.length} files, ${allDays.length} days seen, ${usable.length} usable (first row ≤09:17, row at 09:25, close ≥15:15)`);
console.log('skipped:', skipped.map(s => `${s.day} (${s.reason})`).join(', '));
for (const s of scoreboard.direction) console.log(`direction ${s.method.padEnd(13)} ${s.right}/${s.calls} = ${s.hitPct}%  follow-to-close ${s.pts} pts`);
console.log(`model confident (p≥0.65 or ≤0.35): ${scoreboard.modelConfident.right}/${scoreboard.modelConfident.calls}`);
console.log(`rest-of-day range error: model ${scoreboard.range.modelMAE} pts vs median ${scoreboard.range.medianMAE} pts`);
if (final) console.log('weights:', final.inputs.map((n, j) => `${n} ${final.w[j].toFixed(2)}`).join(', '));
if (finalRange) console.log(`range ≈ ${finalRange.a.toFixed(0)} + ${finalRange.b.toFixed(2)}·range10 + ${finalRange.c.toFixed(2)}·|gap|`);
for (const r of rows) console.log(`${r.day} gap ${r.f.gap ?? '—'} ret10 ${r.f.ret10} br ${r.f.breadth25} opt ${r.f.optSent10} stk ${r.f.stockSent10 ?? '—'} → p↑ ${r.pUp} | actual ${r.o.rest > 0 ? '+' : ''}${r.o.rest} range ${r.o.restRange} (pred ${r.range.model})`);
