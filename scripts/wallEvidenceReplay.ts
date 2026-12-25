/**
 * WALL CONFIRMATION EVIDENCE REPLAY (2026-12-08).
 * Replays every wall-setup confirmation on all recorded 30 s data with OI ladders
 * (~/Downloads market_history_log_*.csv exports + ~/TradingJournal/<date>/ticks.jsonl),
 * records the evidence at that moment and the outcome (target before stop, 60 min),
 * then checks the day-alignment rule used by services/wallDecision.ts:
 * chosen on the first half of the days, measured on the second half.
 *
 *   npx tsx scripts/wallEvidenceReplay.ts
 */
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
function loadDays(): Record<string, any[]> {
const HOME = os.homedir();
const ist = (t: number) => new Date(t).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const byDay = new Map<string, Map<number, any>>();
const add = (r: any) => { if (!(r.spot > 0) || !Number.isFinite(r.t)) return; const d = ist(r.t); if (!byDay.has(d)) byDay.set(d, new Map()); const m = byDay.get(d); const prev = m.get(r.t); m.set(r.t, { ...prev, ...r, oiLadder: r.oiLadder || prev?.oiLadder || null }); };
function walk(dir: string) { for (const f of fs.readdirSync(dir)) { const p = path.join(dir, f); const st = fs.statSync(p); if (st.isDirectory()) { if (dir.split('/').length < 9) walk(p); } else if (/^market_history_log.*\.csv$/.test(f) && st.mtimeMs > Date.UTC(2026, 10, 16)) loadCsv(p); } }
function loadCsv(p: string) {
  const lines = fs.readFileSync(p, 'utf8').split('\n').filter(Boolean);
  const unq = (s: string) => s.replace(/^"|"$/g, '');
  const head = lines[0].split(',').map(unq);
  const ix = (k: string) => head.indexOf(k);
  if (ix('oiLadder') < 0) return;
  for (const l of lines.slice(1)) {
    const c = l.split(',').map(unq);
    add({ t: Number(c[ix('timestamp')]), spot: Number(c[ix('niftyLtp')]), oiLadder: c[ix('oiLadder')] || null, adv: Number(c[ix('adv')]), dec: Number(c[ix('dec')]) });
  }
}
walk(path.join(HOME, 'Downloads'));
const J = path.join(HOME, 'TradingJournal');
for (const d of fs.readdirSync(J)) { const f = path.join(J, d, 'ticks.jsonl'); if (fs.existsSync(f)) for (const l of fs.readFileSync(f, 'utf8').split('\n')) { try { const r = JSON.parse(l); add({ t: r.t, spot: r.spot, oiLadder: r.oiLadder, adv: r.adv, dec: r.dec }); } catch {} } }
const out: Record<string, any[]> = {};
for (const [d, m] of [...byDay].sort()) {
  const ticks = [...m.values()].sort((a, b) => a.t - b.t).filter(r => { const hm = new Date(r.t).toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata' }); return hm >= '09:15' && hm <= '15:30'; });
  if (ticks.length < 100) continue;
  out[d] = ticks;
}
  return out;
}

import { wallContext, parseOiLadder } from '../services/oiWalls.ts';
import { initialSetupState, stepWallSetup, toMinuteBars, toFiveMinuteBars, scorePlan, type SetupEvent } from '../services/wallSetup.ts';

/** Pure: analyze wall confirmations and return evidence rows + first-GO stats. */
export function analyzeReplay(days: Record<string, any[]>) {
  const hm = (t: number) => new Date(t).toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' });
  const L = 1e5;
  const rows: any[] = [];
  for (const [day, ticks] of Object.entries(days)) {
    const bars = toMinuteBars(ticks);
    const lad = ticks.filter((t: any) => t.oiLadder);
    const ladAt = (t: number, back = 0) => { for (let i = lad.length - 1; i >= 0; i--) if (lad[i].t <= t - back) return lad[i]; return null; };
    const st = initialSetupState();
    const evs: SetupEvent[] = [];
    const open = ticks[0].spot;
    bars.forEach((b, bi) => {
      const t = b.t + 59_999;
      const hist: any[] = [];
      for (let i = lad.length - 1; i >= 0 && hist.length < 40; i--) if (lad[i].t <= t) hist.push({ timestamp: lad[i].t, oiLadder: lad[i].oiLadder });
      if (!hist.length) return;
      const w0 = wallContext(hist, b.c, 5);
      const w = { floor: w0.floor, floorOIChangePct: w0.floorOIChangePct, ceiling: w0.ceiling, ceilingOIChangePct: w0.ceilingOIChangePct };
      const ev = stepWallSetup(st, b, w);
      for (const e of ev) {
        evs.push(e);
        if (e.stage !== 'CONFIRMED' || !e.plan) continue;
        const m = hm(e.t); if (m < '09:20' || m > '14:45') continue;
        const long = e.side === 'LONG', sign = long ? 1 : -1, wall = e.wall;
        const now = parseOiLadder(ladAt(t)?.oiLadder), ago = parseOiLadder(ladAt(t, 5 * 60_000)?.oiLadder);
        const oi = (rs: any[], k: number, put: boolean) => { const r = rs.find(x => x.strike === k); return r ? (put ? r.putOI : r.callOI) : null; };
        const wallOI = oi(now, wall, long) ?? 0;
        const beyond = now.filter(r => long ? r.strike < wall && r.strike >= wall - 100 : r.strike > wall && r.strike <= wall + 100).map(r => long ? r.putOI : r.callOI);
        const dominance = beyond.length ? wallOI / Math.max(...beyond, 1) : 9;
        let forL = 0, againstL = 0;
        for (const r of now) {
          const a = ago.find(x => x.strike === r.strike); if (!a) continue;
          const near = Math.abs(r.strike - b.c) <= 100; if (!near) continue;
          const dPut = (r.putOI - a.putOI) / L, dCall = (r.callOI - a.callOI) / L;
          if (long) { forL += dPut; againstL += dCall; } else { forL += dCall; againstL += dPut; }
        }
        const flow = forL - againstL;
        const fives = toFiveMinuteBars(bars.slice(0, bi + 1)).filter(f => f.t + 300_000 <= b.t + 60_000).slice(-3).map(f => f.c);
        const trend = fives.length < 3 ? 0 : (fives[2] > fives[1] && fives[1] > fives[0] ? 1 : fives[2] < fives[1] && fives[1] < fives[0] ? -1 : 0);
        const recentFail = evs.some(x => x.side === e.side && x.stage === 'FAILED' && e.t - x.t <= 15 * 60_000);
        const atWall = [...evs].reverse().find(x => x.side === e.side && x.stage === 'AT_WALL' && x.t <= e.t);
        const seg = bars.filter(x => atWall && x.t >= atWall.t && x.t <= e.t);
        const extreme = long ? Math.min(...seg.map(x => x.l)) : Math.max(...seg.map(x => x.h));
        const probe = sign * (extreme - wall);
        const tk = ticks.filter((x: any) => x.t <= t).at(-1);
        const breadth = tk && Number.isFinite(tk.adv) ? (long ? tk.adv - tk.dec : tk.dec - tk.adv) : null;
        let gapNear = 0;
        for (let i = ticks.length - 1; i > 0 && ticks[i - 1].t >= e.t - 10 * 60_000; i--) if (ticks[i].t <= t + 10 * 60_000) gapNear = Math.max(gapNear, (ticks[i].t - ticks[i - 1].t) / 60_000);
        const out = scorePlan(e.plan, e.t, bars, 60);
        const next15 = bars.filter(x => x.t > e.t && x.t <= e.t + 15 * 60_000);
        const held15 = !next15.some(x => sign * (x.c - wall) < -5);
        rows.push({ day, time: m, side: e.side, wall, entry: e.plan.entry, defended: (long ? w.floorOIChangePct : w.ceilingOIChangePct) ?? null, dominance: Math.round(dominance * 100) / 100, flow: Math.round(flow * 10) / 10, trend: trend * sign, vsOpen: Math.round(sign * (b.c - open)), recentFail, probe: Math.round(probe), atWallMin: atWall ? Math.round((e.t - atWall.t) / 60000) : null, breadth, roomOk: e.plan.roomOk, room: e.plan.room, risk: e.plan.risk, distance: Math.round(sign * (e.plan.entry - wall) * 10) / 10, minute: Number(m.slice(0, 2)) * 60 + Number(m.slice(3, 5)), gapNear: Math.round(gapNear * 10) / 10, result: out.result, pts: out.points, held15 });
      }
    });
  }
  return rows;
}

/** Compute first-GO-of-day stats from replay rows. */
export function firstGoStats(rows: any[]) {
  const aligned = (r: any) => r.vsOpen > 0 && (r.breadth === null || r.breadth >= -5) && (r.time < '11:30' ? r.trend >= 0 : r.trend > 0) && (r.defended === null || r.defended >= 0);
  const dayList = [...new Set(rows.map(r => r.day))].sort();
  let n = 0, wins = 0, pts = 0;
  for (const d of dayList) {
    const f = rows.filter(r => r.day === d && aligned(r)).sort((a, b) => (a.time < b.time ? -1 : 1))[0];
    if (!f) continue;
    n++;
    if (f.result === 'TARGET') wins++;
    pts += f.pts;
  }
  return { n, wins, pts };
}

// --- CLI output (byte-identical to before) ---
const days = loadDays();
const rows = analyzeReplay(days);
const R = rows;
const stat = (rs: any[]) => { const n = rs.length; if (!n) return 'n=0'; const w = rs.filter(r => r.result === 'TARGET').length; const pts = rs.reduce((s, r) => s + r.pts, 0); return `n=${n} target ${Math.round(100 * w / n)}% pts ${Math.round(pts)} avg ${(pts / n).toFixed(1)}`; };
const aligned = (r: any) => r.vsOpen > 0 && (r.breadth === null || r.breadth >= -5) && (r.time < '11:30' ? r.trend >= 0 : r.trend > 0) && (r.defended === null || r.defended >= 0);
const dayList = [...new Set(R.map(r => r.day))].sort();
if (process.env.WALL_EXPORT) { fs.writeFileSync(process.env.WALL_EXPORT, JSON.stringify(R.map(r => ({ ...r, ruleGo: aligned(r) })), null, 1)); console.log(`exported ${R.length} confirmations to ${process.env.WALL_EXPORT}`); }
const half = Math.ceil(dayList.length / 2);
const first = new Set(dayList.slice(0, half)), second = new Set(dayList.slice(half));
console.log(`days: ${dayList.join(' ')}`);
console.log('all confirmations      ', stat(R));
console.log('with the day (rule)    ', stat(R.filter(aligned)));
console.log('not with the day       ', stat(R.filter(r => !aligned(r))));
console.log('rule, first half days  ', stat(R.filter(r => first.has(r.day) && aligned(r))));
console.log('rule, second half days ', stat(R.filter(r => second.has(r.day) && aligned(r))));
let w = 0, n = 0, pts = 0;
for (const d of dayList) { const f = R.filter(r => r.day === d && aligned(r)).sort((a, b) => (a.time < b.time ? -1 : 1))[0]; if (!f) { console.log(`  ${d} no qualifying signal`); continue; } n++; if (f.result === 'TARGET') w++; pts += f.pts; console.log(`  ${d} ${f.time} ${f.side} @${f.wall} ${f.result} ${f.pts}`); }
console.log(`one trade a day (first qualifying): ${w}/${n} wins, ${Math.round(pts)} pts`);
