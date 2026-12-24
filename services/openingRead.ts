/**
 * OPENING READ (2026-12-22): what do the first 10 minutes say about the rest of the day?
 *
 * Shared by scripts/openingModel.ts (history, training, scoring) and opening/OpeningPage.tsx
 * (today, live). Features are measured from the day's first row (09:15) to 09:25 so history
 * CSVs and live Redis snapshots mean the same thing, whatever "initial" snapshot the app used.
 * Nothing here trades or feeds the live engines.
 */

export interface OpenRow {
  t: number; // epoch ms
  price: number;
  adv: number;
  dec: number;
  stockSent?: number | null; // day strength of stock bids vs offers (relative to the day's first row)
  callsBuy: number;
  callsSell: number;
  putsBuy: number;
  putsSell: number;
  callsOI: number;
  putsOI: number;
}

export interface OpenFeatures {
  day: string;
  p0: number; // first price (09:15–09:17)
  p25: number; // price at 09:25
  prevClose: number | null;
  gap: number | null; // p0 − previous close (pts)
  ret10: number; // p25 − p0 (pts)
  range10: number; // high − low 09:15–09:25 (pts)
  breadth25: number; // adv − dec at 09:25
  callSent10: number; // call bids vs offers growth since 09:15 (pct pts)
  putSent10: number;
  optSent10: number; // callSent10 − putSent10 (bullish > 0)
  stockSent10: number | null;
  pcr25: number | null;
  dPcr10: number | null;
}

export interface OpenOutcome {
  close: number;
  rest: number; // close − p25
  up: boolean;
  restHigh: number;
  restLow: number;
  restRange: number; // high − low after 09:25
}

export const IST_DAY = (t: number) => new Date(t).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
export const IST_HM = (t: number) => new Date(t).toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' });

const pct = (now: number, base: number) => (base > 0 ? ((now - base) / base) * 100 : 0);
/** Same definition as services/marketStrength.ts dayStrength: bid growth minus offer growth. */
export const sideStrength = (buyNow: number, buy0: number, sellNow: number, sell0: number) => pct(buyNow, buy0) - pct(sellNow, sell0);

/** Rows of one day, market hours only, sorted. */
export function marketRows(rows: OpenRow[]): OpenRow[] {
  return rows.filter(r => r.price > 0 && IST_HM(r.t) >= '09:15' && IST_HM(r.t) <= '15:30').sort((a, b) => a.t - b.t);
}

/** Opening features at 09:25, or a reason they can't be trusted (feed started late, no 09:25 row…). */
export function openingFeatures(dayRows: OpenRow[], prevClose: number | null): { ok: true; f: OpenFeatures } | { ok: false; reason: string } {
  const rows = marketRows(dayRows);
  if (!rows.length) return { ok: false, reason: 'no market rows' };
  const first = rows[0];
  if (IST_HM(first.t) > '09:17') return { ok: false, reason: `feed started ${IST_HM(first.t)}` };
  const win = rows.filter(r => IST_HM(r.t) <= '09:25');
  const at25 = win.at(-1)!;
  if (IST_HM(at25.t) < '09:24') return { ok: false, reason: `no row near 09:25 (last ${IST_HM(at25.t)})` };
  if (win.length < 5) return { ok: false, reason: `only ${win.length} rows by 09:25` };
  const prices = win.map(r => r.price);
  // base = first row from 09:16 with real quantities: pre-open rows carry zeros or ~100x smaller books;
  // capped at ±100 so one odd row can't dominate a 20-day model
  const qb = win.find(r => IST_HM(r.t) >= '09:16' && r.callsBuy > 0 && r.callsSell > 0 && r.putsBuy > 0 && r.putsSell > 0) || first;
  const cap = (v: number) => Math.max(-100, Math.min(100, v));
  const callSent10 = cap(sideStrength(at25.callsBuy, qb.callsBuy, at25.callsSell, qb.callsSell));
  const putSent10 = cap(sideStrength(at25.putsBuy, qb.putsBuy, at25.putsSell, qb.putsSell));
  const pcr = (r: OpenRow) => (r.callsOI > 0 ? r.putsOI / r.callsOI : null);
  const pcr25 = pcr(at25), pcr0 = pcr(qb);
  const ss = (r: OpenRow) => (typeof r.stockSent === 'number' && Number.isFinite(r.stockSent) ? r.stockSent : null);
  const s25 = ss(at25), s0 = ss(qb);
  return {
    ok: true,
    f: {
      day: IST_DAY(first.t),
      p0: first.price,
      p25: at25.price,
      prevClose,
      gap: prevClose ? round(first.price - prevClose) : null,
      ret10: round(at25.price - first.price),
      range10: round(Math.max(...prices) - Math.min(...prices)),
      breadth25: at25.adv - at25.dec,
      callSent10: round(callSent10),
      putSent10: round(putSent10),
      optSent10: round(callSent10 - putSent10),
      stockSent10: s25 !== null && s0 !== null ? round(cap(s25 - s0)) : null,
      pcr25: pcr25 !== null ? round(pcr25, 3) : null,
      dPcr10: pcr25 !== null && pcr0 !== null ? round(pcr25 - pcr0, 3) : null,
    },
  };
}

/** What the rest of the day did after 09:25; null until the session has (nearly) closed. */
export function openingOutcome(dayRows: OpenRow[], p25: number): OpenOutcome | null {
  const rows = marketRows(dayRows).filter(r => IST_HM(r.t) > '09:25');
  if (!rows.length || IST_HM(rows.at(-1)!.t) < '15:15') return null;
  const ps = rows.map(r => r.price);
  const close = ps.at(-1)!;
  const restHigh = Math.max(p25, ...ps), restLow = Math.min(p25, ...ps);
  return { close, rest: round(close - p25), up: close > p25, restHigh, restLow, restRange: round(restHigh - restLow) };
}

// ---------------------------------------------------------------- models (small on purpose: ~20 days)

/** Inputs for the direction model, all signed so that positive = bullish. */
export const DIRECTION_INPUTS: [string, (f: OpenFeatures) => number][] = [
  ['ret10', f => f.ret10],
  ['gap', f => f.gap ?? 0],
  ['breadth25', f => f.breadth25],
  ['optSent10', f => f.optSent10],
  ['stockSent10', f => f.stockSent10 ?? 0],
  ['dPcr10', f => f.dPcr10 ?? 0],
];

export interface LogitModel { inputs: string[]; mu: number[]; sd: number[]; w: number[]; b: number; }

export function fitLogit(fs: OpenFeatures[], ys: number[], l2 = 3, iters = 3000, lr = 0.1): LogitModel {
  const xs = fs.map(f => DIRECTION_INPUTS.map(([, g]) => g(f)));
  const k = DIRECTION_INPUTS.length, n = xs.length;
  const mu = Array.from({ length: k }, (_, j) => xs.reduce((s, x) => s + x[j], 0) / n);
  const sd = Array.from({ length: k }, (_, j) => Math.sqrt(xs.reduce((s, x) => s + (x[j] - mu[j]) ** 2, 0) / n) || 1);
  const z = xs.map(x => x.map((v, j) => (v - mu[j]) / sd[j]));
  const w = new Array(k).fill(0); let b = 0;
  for (let it = 0; it < iters; it++) {
    const gw = new Array(k).fill(0); let gb = 0;
    for (let i = 0; i < n; i++) {
      const p = 1 / (1 + Math.exp(-(b + z[i].reduce((s, v, j) => s + v * w[j], 0))));
      gb += p - ys[i]; for (let j = 0; j < k; j++) gw[j] += (p - ys[i]) * z[i][j];
    }
    b -= (lr * gb) / n; for (let j = 0; j < k; j++) w[j] -= lr * (gw[j] / n + (l2 * w[j]) / n);
  }
  return { inputs: DIRECTION_INPUTS.map(([n]) => n), mu, sd, w, b };
}

export function predictUp(m: LogitModel, f: OpenFeatures): number {
  const x = DIRECTION_INPUTS.map(([, g]) => g(f));
  return 1 / (1 + Math.exp(-(m.b + x.reduce((s, v, j) => s + ((v - m.mu[j]) / m.sd[j]) * m.w[j], 0))));
}

/** Rest-of-day range ≈ a + b·range10 + c·|gap| (ridge least squares, 3 coefficients). */
export interface RangeModel { a: number; b: number; c: number; }
export function fitRange(fs: OpenFeatures[], ranges: number[], l2 = 1): RangeModel {
  const X = fs.map(f => [1, f.range10, Math.abs(f.gap ?? 0)]);
  // normal equations (XᵀX + λI′)β = Xᵀy, intercept not penalised
  const A = [0, 1, 2].map(i => [0, 1, 2].map(j => X.reduce((s, x) => s + x[i] * x[j], 0) + (i === j && i > 0 ? l2 : 0)));
  const v = [0, 1, 2].map(i => X.reduce((s, x, r) => s + x[i] * ranges[r], 0));
  const [a, b, c] = solve3(A, v);
  return { a, b, c };
}
export const predictRange = (m: RangeModel, f: OpenFeatures) => Math.max(20, m.a + m.b * f.range10 + m.c * Math.abs(f.gap ?? 0));

function solve3(A: number[][], v: number[]): number[] {
  const M = A.map((r, i) => [...r, v[i]]);
  for (let c = 0; c < 3; c++) {
    let p = c; for (let r = c + 1; r < 3; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    if (Math.abs(M[c][c]) < 1e-12) return [v.reduce((s, x) => s + x, 0) / Math.max(1, v.length), 0, 0];
    for (let r = 0; r < 3; r++) if (r !== c) { const k = M[r][c] / M[c][c]; for (let j = c; j < 4; j++) M[r][j] -= k * M[c][j]; }
  }
  return [0, 1, 2].map(i => M[i][3] / M[i][i]);
}

function round(v: number, d = 1) { const k = 10 ** d; return Math.round(v * k) / k; }

// ---------------------------------------------------------------- live snapshots (Redis /api/get-history)

/** Raw snapshot → OpenRow. `first` is the day's first snapshot, the base for stock strength. */
export function rowFromSnapshot(snap: any, first: any): OpenRow {
  const stocks: any[] = snap.stocks || [], options: any[] = snap.options || [];
  const tot = (xs: any[], k: string) => xs.reduce((s, x) => s + (x[k] || 0), 0);
  const side = (xs: any[], tag: string) => xs.filter(o => String(o.symbol || '').includes(tag));
  const fStocks: any[] = first?.stocks || [];
  return {
    t: snap.timestamp,
    price: snap.niftyLTP || 0,
    // quotes carry the day change as `chp`; `change_percent` is the older name
    adv: stocks.filter(s => (s.chp ?? s.change_percent ?? 0) > 0).length,
    dec: stocks.filter(s => (s.chp ?? s.change_percent ?? 0) < 0).length,
    stockSent: fStocks.length ? sideStrength(tot(stocks, 'total_buy_qty'), tot(fStocks, 'total_buy_qty'), tot(stocks, 'total_sell_qty'), tot(fStocks, 'total_sell_qty')) : null,
    callsBuy: tot(side(options, 'CE'), 'total_buy_qty'),
    callsSell: tot(side(options, 'CE'), 'total_sell_qty'),
    putsBuy: tot(side(options, 'PE'), 'total_buy_qty'),
    putsSell: tot(side(options, 'PE'), 'total_sell_qty'),
    callsOI: tot(side(options, 'CE'), 'oi'),
    putsOI: tot(side(options, 'PE'), 'oi'),
  };
}
