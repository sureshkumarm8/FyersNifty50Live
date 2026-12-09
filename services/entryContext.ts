/**
 * ENTRY CONTEXT - "is the market with me?", asked before the buy, answered from data.
 *
 * The ticket (tradeTicket.ts) checks the trader's own plan: stop, target, room.
 * These five questions check the market around the plan. They came out of the
 * 2026-12-02 review: a valid LONG trigger off 25650 that lost, where every one
 * of them pointed the other way:
 *
 *   1. With the day?      5-min closes 25,698 -> 25,686 -> 25,661, spot 140 below the open
 *   2. Writers with me?   last 5 min within 100 pts: +17.4 L calls above vs +4.5 L puts below
 *   3. Strongest wall?    25650 had 29.8 L puts vs 41.2 L at 25600
 *   4. Fresh side?        two floors (25800, 25700) had already failed that morning
 *   5. Breadth?           (here it was neutral, 23 up / 25 down)
 *
 * Replay at the entry: 4 of 5 against on 2026-12-02 (the loss); 1 against,
 * 2 for on 2026-12-01 (the +₹2,934 breakout).
 *
 * These are judgement aids, NOT a proven filter: the wall-setup backtest found
 * no mechanical edge (2026-11-27), and one losing trade proves nothing. The
 * answers are logged with each ticket so they can be tested later.
 *
 * Pure module: no React, no I/O.
 */
import { parseOiLadder } from './oiWalls';

export type Lean = 'FOR' | 'AGAINST' | 'NEUTRAL' | 'UNKNOWN';

export interface ContextCheck {
  id: 'trend' | 'flow' | 'wall' | 'fresh' | 'breadth';
  question: string;
  lean: Lean;
  detail: string;
}

export interface ContextInput {
  side: 'LONG' | 'SHORT';
  now: number;
  spot: number | null;
  dayOpen: number | null;
  /** Completed 5-minute bars, oldest first. */
  fiveMinBars: { t: number; o: number; h: number; l: number; c: number }[];
  /** Today's ticks with the OI ladder ("strike:putL/callL;..."), oldest first. */
  ladderTicks: { t: number; oiLadder: string | null }[];
  /** The wall the trade leans on: floor for LONG, ceiling for SHORT. */
  supportWall: number | null;
  /** Today's setup events (only side, stage, wall and t are read). */
  events: { t: number; side: 'LONG' | 'SHORT'; stage: string; wall: number }[];
  adv: number | null;
  dec: number | null;
}

export interface ContextResult {
  checks: ContextCheck[];
  against: number;
  forCount: number;
  summary: string;
}

const r1 = (n: number) => Math.round(n * 10) / 10;
/** parseOiLadder returns contracts; the ladder string and the trader think in lakh. */
const L = 1e5;

/** Total OI change (lakh) over the window for strikes within `band` pts on one side of spot. */
function flowNear(ticks: ContextInput['ladderTicks'], now: number, spot: number, windowMs: number, band: number) {
  const recent = ticks.filter(t => t.oiLadder && t.t <= now);
  const last = recent[recent.length - 1];
  const first = [...recent].reverse().find(t => t.t <= now - windowMs) ?? null;
  if (!last || !first || first === last) return null;
  const a = new Map(parseOiLadder(first.oiLadder).map(r => [r.strike, r]));
  let putsBelow = 0, callsAbove = 0;
  for (const r of parseOiLadder(last.oiLadder)) {
    const p = a.get(r.strike);
    if (!p) continue;
    if (r.strike <= spot && r.strike >= spot - band) putsBelow += (r.putOI - p.putOI) / L;
    if (r.strike >= spot && r.strike <= spot + band) callsAbove += (r.callOI - p.callOI) / L;
  }
  return { putsBelow: r1(putsBelow), callsAbove: r1(callsAbove), minutes: Math.round((last.t - first.t) / 60_000) };
}

export function entryContext(x: ContextInput): ContextResult {
  const long = x.side === 'LONG';
  const checks: ContextCheck[] = [];

  // 1 · trend: the last three completed 5-min closes and where price sits against the open
  {
    const q = long ? 'Am I buying with the day, not against it?' : 'Am I selling with the day, not against it?';
    const closes = x.fiveMinBars.slice(-3).map(b => b.c);
    if (x.spot === null || x.dayOpen === null) {
      checks.push({ id: 'trend', question: q, lean: 'UNKNOWN', detail: 'No price yet.' });
    } else if (closes.length < 3) {
      // before ~09:30 there are not three 5-min bars yet: judge by the open only
      const vsOpen = r1(x.spot - x.dayOpen);
      const lean: Lean = Math.abs(vsOpen) < 50 ? 'NEUTRAL' : (vsOpen > 0) === long ? 'FOR' : 'AGAINST';
      checks.push({ id: 'trend', question: q, lean, detail: `Early: spot ${vsOpen >= 0 ? '+' : ''}${Math.round(vsOpen)} vs the open (5-min trend from ~09:30).` });
    } else {
      const falling = closes[2] < closes[1] && closes[1] < closes[0];
      const rising = closes[2] > closes[1] && closes[1] > closes[0];
      const vsOpen = r1(x.spot - x.dayOpen);
      const dayDown = falling || vsOpen <= -50, dayUp = rising || vsOpen >= 50;
      const lean: Lean = dayDown === dayUp ? 'NEUTRAL' : (long ? dayUp : dayDown) ? 'FOR' : 'AGAINST';
      checks.push({
        id: 'trend', question: q, lean,
        detail: `5-min closes ${closes.map(c => Math.round(c)).join(' → ')} (${falling ? 'falling' : rising ? 'rising' : 'mixed'}); spot ${vsOpen >= 0 ? '+' : ''}${Math.round(vsOpen)} vs the open.`
      });
    }
  }

  // 2 · flow: who wrote more in the last ~5 min, put writers below or call writers above
  {
    const q = 'Are the writers on my side right now?';
    const f = x.spot === null ? null : flowNear(x.ladderTicks, x.now, x.spot, 5 * 60_000, 100);
    if (!f) {
      checks.push({ id: 'flow', question: q, lean: 'UNKNOWN', detail: 'Needs ~5 min of OI ladder.' });
    } else {
      const mine = long ? f.putsBelow : f.callsAbove, theirs = long ? f.callsAbove : f.putsBelow;
      const lean: Lean = Math.abs(mine - theirs) < 3 ? 'NEUTRAL' : mine > theirs ? 'FOR' : 'AGAINST';
      checks.push({
        id: 'flow', question: q, lean,
        detail: `Last ${f.minutes} min, within 100 pts: puts below ${f.putsBelow >= 0 ? '+' : ''}${f.putsBelow} L · calls above ${f.callsAbove >= 0 ? '+' : ''}${f.callsAbove} L.`
      });
    }
  }

  // 3 · wall strength: is the wall I lean on the biggest of its kind nearby?
  {
    const q = `Is my wall the strongest ${long ? 'floor' : 'ceiling'} nearby?`;
    const last = [...x.ladderTicks].reverse().find(t => t.oiLadder && t.t <= x.now);
    const rows = last ? parseOiLadder(last.oiLadder) : [];
    const mineRow = rows.find(r => r.strike === x.supportWall);
    if (!mineRow || x.supportWall === null) {
      checks.push({ id: 'wall', question: q, lean: 'UNKNOWN', detail: 'No wall or no OI ladder.' });
    } else {
      const oi = (r: { putOI: number; callOI: number }) => (long ? r.putOI : r.callOI) / L;
      // the same kind of wall within 100 pts on the far side (the next floor down / ceiling up)
      const peers = rows.filter(r => r.strike !== x.supportWall && (long ? r.strike < x.supportWall! && r.strike >= x.supportWall! - 100 : r.strike > x.supportWall! && r.strike <= x.supportWall! + 100));
      const big = peers.reduce<{ strike: number; putOI: number; callOI: number } | null>((m, r) => (!m || oi(r) > oi(m) ? r : m), null);
      const ratio = big && oi(big) > 0 ? oi(mineRow) / oi(big) : null;
      const lean: Lean = ratio === null ? 'NEUTRAL' : ratio >= 1 ? 'FOR' : ratio < 0.8 ? 'AGAINST' : 'NEUTRAL';
      checks.push({
        id: 'wall', question: q, lean,
        detail: `${x.supportWall}: ${r1(oi(mineRow))} L ${long ? 'puts' : 'calls'}${big ? ` vs ${big.strike}: ${r1(oi(big))} L${ratio !== null && ratio < 1 ? ` (price may be drawn to ${big.strike})` : ''}` : ''}.`
      });
    }
  }

  // 4 · fresh side: have walls on my side already failed in the last 30 min?
  {
    const q = long ? 'Is this a fresh floor, not one in a falling series?' : 'Is this a fresh ceiling, not one in a rising series?';
    const failed = x.events.filter(e => e.side === x.side && e.stage === 'FAILED' && e.t >= x.now - 30 * 60_000 && e.t <= x.now);
    const walls = [...new Set(failed.map(e => e.wall))];
    checks.push({
      id: 'fresh', question: q,
      lean: walls.length >= 2 ? 'AGAINST' : walls.length === 1 ? 'NEUTRAL' : 'FOR',
      detail: walls.length ? `${walls.length} ${long ? 'floor' : 'ceiling'}${walls.length > 1 ? 's' : ''} failed in the last 30 min (${walls.join(', ')}).` : `No ${long ? 'floor' : 'ceiling'} failed in the last 30 min.`
    });
  }

  // 5 · breadth: are the Nifty stocks moving my way?
  {
    const q = 'Are most Nifty stocks moving my way?';
    if (x.adv === null || x.dec === null || x.adv + x.dec === 0) {
      checks.push({ id: 'breadth', question: q, lean: 'UNKNOWN', detail: 'No breadth data.' });
    } else {
      const share = (long ? x.adv : x.dec) / (x.adv + x.dec);
      checks.push({
        id: 'breadth', question: q,
        lean: share >= 0.6 ? 'FOR' : share <= 0.35 ? 'AGAINST' : 'NEUTRAL',
        detail: `${x.adv} up / ${x.dec} down.`
      });
    }
  }

  const against = checks.filter(c => c.lean === 'AGAINST').length;
  const forCount = checks.filter(c => c.lean === 'FOR').length;
  const summary = against >= 3
    ? `${against} of 5 point the other way. This is a counter-move trade: wait for a second test, or skip.`
    : against === 2
      ? `2 of 5 point the other way. Take it only if the trigger is clean, and keep the stop exactly where it is.`
      : forCount >= 3
        ? `${forCount} of 5 are with you.`
        : 'Mixed. Your trigger and stop decide.';
  return { checks, against, forCount, summary };
}
