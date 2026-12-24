/**
 * WALL CONFIRMATION MODEL (2026-12-22) — does a learned score beat the hand-written "with the day" rule?
 *
 *   WALL_EXPORT=data/wallModel/confirmations.json npx tsx scripts/wallEvidenceReplay.ts
 *   npx tsx scripts/wallModel.ts [data/wallModel/confirmations.json]
 *
 * Walk-forward by day: for every test day, models are trained ONLY on earlier days and the
 * take/skip threshold is chosen on those earlier days too. The rule is scored on the same test days.
 * Confirmations with a feed gap > 3 min near the signal are dropped (their bars/outcomes are unreliable).
 * Writes data/wallModel/results.json; the report lives in ~/TradingJournal/wall-model-<date>.md.
 */
import fs from 'node:fs';

type Row = Record<string, any>;
const file = process.argv[2] || 'data/wallModel/confirmations.json';
const all: Row[] = JSON.parse(fs.readFileSync(file, 'utf8'));
const rows = all.filter(r => !(r.gapNear > 3));
const days = [...new Set(rows.map(r => r.day))].sort();
const MIN_TRAIN_DAYS = 6;

const clip = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const num = (v: any) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
// Every input is "for the trade" signed already by the replay (vsOpen, trend, breadth, flow, probe, distance).
const FEATURES: [string, (r: Row) => number][] = [
  ['long', r => (r.side === 'LONG' ? 1 : 0)],
  ['vsOpen', r => clip(num(r.vsOpen), -150, 150)],
  ['breadth', r => clip(num(r.breadth), -40, 40)],
  ['breadthMissing', r => (r.breadth === null || r.breadth === undefined ? 1 : 0)],
  ['trend5m', r => num(r.trend)],
  ['defended', r => clip(num(r.defended), -30, 30)],
  ['dominance', r => clip(num(r.dominance), 0, 5)],
  ['flow', r => clip(num(r.flow), -40, 40)],
  ['recentFail', r => (r.recentFail ? 1 : 0)],
  ['probe', r => clip(num(r.probe), -30, 30)],
  ['atWallMin', r => clip(num(r.atWallMin), 0, 60)],
  ['distance', r => clip(num(r.distance), 0, 60)],
  ['room', r => clip(num(r.room), 0, 80)],
  ['minute', r => num(r.minute) - 555],
  ['afterNoon', r => (num(r.minute) >= 720 ? 1 : 0)],
];
const X = (r: Row) => FEATURES.map(([, f]) => f(r));
const y = (r: Row) => (r.result === 'TARGET' ? 1 : 0);

// ---- logistic regression (standardised inputs, L2, full-batch gradient descent)
function fitLogit(train: Row[], l2 = 1.0, iters = 1500, lr = 0.1) {
  const xs = train.map(X), ys = train.map(y), k = FEATURES.length, n = xs.length;
  const mu = Array.from({ length: k }, (_, j) => xs.reduce((s, x) => s + x[j], 0) / n);
  const sd = Array.from({ length: k }, (_, j) => Math.sqrt(xs.reduce((s, x) => s + (x[j] - mu[j]) ** 2, 0) / n) || 1);
  const z = xs.map(x => x.map((v, j) => (v - mu[j]) / sd[j]));
  const w = new Array(k).fill(0); let b = 0;
  for (let it = 0; it < iters; it++) {
    const gw = new Array(k).fill(0); let gb = 0;
    for (let i = 0; i < n; i++) {
      const p = 1 / (1 + Math.exp(-(b + z[i].reduce((s, v, j) => s + v * w[j], 0))));
      const e = p - ys[i]; gb += e; for (let j = 0; j < k; j++) gw[j] += e * z[i][j];
    }
    b -= lr * gb / n; for (let j = 0; j < k; j++) w[j] -= lr * (gw[j] / n + (l2 * w[j]) / n);
  }
  return { w, b, mu, sd, predict: (r: Row) => 1 / (1 + Math.exp(-(b + X(r).reduce((s, v, j) => s + ((v - mu[j]) / sd[j]) * w[j], 0)))) };
}

// ---- shallow tree (depth 2, min 20 per leaf, Gini), leaves predict the (smoothed) target rate
function fitTree(train: Row[], depth = 2, minLeaf = 20) {
  const prior = train.reduce((s, r) => s + y(r), 0) / Math.max(1, train.length);
  const leaf = (rs: Row[]) => ({ p: (rs.reduce((s, r) => s + y(r), 0) + 2 * prior) / (rs.length + 2), n: rs.length });
  const gini = (rs: Row[]) => { const p = rs.reduce((s, r) => s + y(r), 0) / rs.length; return rs.length * p * (1 - p); };
  function grow(rs: Row[], d: number): any {
    if (d === 0 || rs.length < 2 * minLeaf) return leaf(rs);
    let best: any = null;
    FEATURES.forEach(([name, f], j) => {
      const vals = [...new Set(rs.map(f))].sort((a, b) => a - b);
      for (let i = 1; i < vals.length; i++) {
        const thr = (vals[i - 1] + vals[i]) / 2;
        const L = rs.filter(r => f(r) <= thr), R = rs.filter(r => f(r) > thr);
        if (L.length < minLeaf || R.length < minLeaf) continue;
        const g = gini(L) + gini(R);
        if (!best || g < best.g) best = { g, j, name, thr, L, R };
      }
    });
    if (!best || best.g >= gini(rs) - 1e-9) return leaf(rs);
    return { name: best.name, j: best.j, thr: best.thr, left: grow(best.L, d - 1), right: grow(best.R, d - 1) };
  }
  const root = grow(train, depth);
  const predict = (r: Row): number => { let n = root; while (n.thr !== undefined) n = FEATURES[n.j][1](r) <= n.thr ? n.left : n.right; return n.p; };
  return { root, predict };
}

// threshold chosen on TRAIN days only: the cut that maximises points while keeping >= 15 signals
function pickThreshold(train: Row[], p: (r: Row) => number) {
  let best = { thr: 0.6, pts: -Infinity };
  for (let thr = 0.4; thr <= 0.81; thr += 0.025) {
    const take = train.filter(r => p(r) >= thr);
    if (take.length < 15) continue;
    const pts = take.reduce((s, r) => s + r.pts, 0);
    if (pts > best.pts) best = { thr, pts };
  }
  return best.thr;
}

type Pick = Row & { p?: number };
const out: Record<string, Pick[]> = { rule: [], logit: [], tree: [], logitFixed60: [] };
const scored: { r: Row; pl: number; pt: number }[] = [];
for (let k = MIN_TRAIN_DAYS; k < days.length; k++) {
  const test = rows.filter(r => r.day === days[k]);
  const train = rows.filter(r => r.day < days[k]);
  const lg = fitLogit(train), tr = fitTree(train);
  const tl = pickThreshold(train, lg.predict), tt = pickThreshold(train, tr.predict);
  for (const r of test) {
    const pl = lg.predict(r), pt = tr.predict(r);
    scored.push({ r, pl, pt });
    if (r.ruleGo) out.rule.push(r);
    if (pl >= tl) out.logit.push({ ...r, p: pl });
    if (pl >= 0.6) out.logitFixed60.push({ ...r, p: pl });
    if (pt >= tt) out.tree.push({ ...r, p: pt });
  }
}

const testDays = days.slice(MIN_TRAIN_DAYS);
const summary = (name: string, rs: Row[]) => {
  const n = rs.length, w = rs.filter(r => r.result === 'TARGET').length, pts = rs.reduce((s, r) => s + r.pts, 0);
  const firsts = testDays.map(d => rs.filter(r => r.day === d).sort((a, b) => (a.time < b.time ? -1 : 1))[0]).filter(Boolean);
  const fw = firsts.filter(r => r.result === 'TARGET').length, fpts = firsts.reduce((s, r) => s + r.pts, 0);
  const perDay = testDays.map(d => Math.round(rs.filter(r => r.day === d).reduce((s, r) => s + r.pts, 0)));
  return { name, n, hit: n ? Math.round((100 * w) / n) : 0, pts: Math.round(pts), avg: n ? +(pts / n).toFixed(1) : 0, firstADay: `${fw}/${firsts.length}`, firstPts: Math.round(fpts), perDay, worstDay: Math.min(...perDay) };
};
const S = [summary('rule (with the day)', out.rule), summary('logistic, train-picked cut', out.logit), summary('logistic, p>=0.60', out.logitFixed60), summary('tree d2, train-picked cut', out.tree), summary('every confirmation', scored.map(s => s.r))];

// calibration of the logistic score on unseen days + Brier vs base rate
const buckets = [0, 0.4, 0.5, 0.6, 0.7, 1.01].slice(0, -1).map((lo, i, a) => { const hi = [0.4, 0.5, 0.6, 0.7, 1.01][i]; const bs = scored.filter(s => s.pl >= lo && s.pl < hi); return { range: `${lo.toFixed(1)}–${hi > 1 ? '1.0' : hi.toFixed(1)}`, n: bs.length, predicted: bs.length ? Math.round((100 * bs.reduce((s, b) => s + b.pl, 0)) / bs.length) : null, actual: bs.length ? Math.round((100 * bs.filter(b => y(b.r)).length) / bs.length) : null, pts: Math.round(bs.reduce((s, b) => s + b.r.pts, 0)) }; });
const brier = (f: (s: any) => number) => +(scored.reduce((s, b) => s + (f(b) - y(b.r)) ** 2, 0) / scored.length).toFixed(4);
const base = (() => { // base rate known before each day (no peeking)
  return (s: any) => { const tr = rows.filter(r => r.day < s.r.day); return tr.reduce((a, r) => a + y(r), 0) / tr.length; };
})();
const cal = { buckets, brierLogit: brier(s => s.pl), brierTree: brier(s => s.pt), brierBaseRate: brier(base) };

// final model on all days: which inputs carry weight (standardised coefficients)
const final = fitLogit(rows);
const weights = FEATURES.map(([n], j) => ({ input: n, weight: +final.w[j].toFixed(2) })).sort((a, b) => Math.abs(b.weight) - Math.abs(a.weight));
const finalTree = fitTree(rows);

const results = { generatedAt: new Date().toISOString(), file, confirmations: all.length, usedAfterGapFilter: rows.length, days, testDays, minTrainDays: MIN_TRAIN_DAYS, summary: S, calibration: cal, weights, tree: finalTree.root };
fs.mkdirSync('data/wallModel', { recursive: true });
fs.writeFileSync('data/wallModel/results.json', JSON.stringify(results, (k, v) => (k === 'L' || k === 'R' ? undefined : v), 1));

console.log(`confirmations ${all.length}, after gap filter ${rows.length}; train ≥${MIN_TRAIN_DAYS} days; test days ${testDays.length}: ${testDays.join(' ')}`);
for (const s of S) console.log(`${s.name.padEnd(28)} n=${String(s.n).padStart(3)} hit ${s.hit}% pts ${s.pts} avg ${s.avg} | first-a-day ${s.firstADay} ${s.firstPts} | worst day ${s.worstDay} | per day ${s.perDay.join(' ')}`);
console.log('calibration (logistic, unseen days):'); for (const b of buckets) console.log(`  p ${b.range}: n=${b.n} predicted ${b.predicted}% actual ${b.actual}% pts ${b.pts}`);
console.log(`Brier: logistic ${cal.brierLogit} tree ${cal.brierTree} base-rate ${cal.brierBaseRate} (lower is better)`);
console.log('weights (all days, standardised):', weights.map(w => `${w.input} ${w.weight}`).join(', '));
const showTree = (n: any, ind = ''): string => (n.thr === undefined ? `${ind}→ ${Math.round(100 * n.p)}% (n=${n.n})\n` : `${ind}${n.name} <= ${n.thr}\n${showTree(n.left, ind + '  ')}${ind}${n.name} > ${n.thr}\n${showTree(n.right, ind + '  ')}`);
console.log('tree (all days):\n' + showTree(finalTree.root));

// Daily tracking: one line per run (latest day in the data), so model-vs-rule can be watched until the ~60-day review.
// Nothing here changes the live panel; services/wallDecision.ts stays the only GO logic.
const REVIEW_AT_DAYS = 60;
const hist = 'data/wallModel/history.jsonl';
const lastDay = days.at(-1);
const prev = fs.existsSync(hist) ? fs.readFileSync(hist, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)) : [];
if (!prev.some(h => h.lastDay === lastDay)) fs.appendFileSync(hist, JSON.stringify({ runAt: new Date().toISOString(), lastDay, days: days.length, ...Object.fromEntries(S.map(s => [s.name, { n: s.n, hit: s.hit, pts: s.pts, worstDay: s.worstDay }])) }) + '\n');
console.log(`history: ${hist} (${days.length}/${REVIEW_AT_DAYS} days before the review; ${Math.max(0, REVIEW_AT_DAYS - days.length)} to go)`);
