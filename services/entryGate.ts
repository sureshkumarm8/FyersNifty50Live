/**
 * ENTRY GATE - the moment before "I took this trade", when a quick scalp is decided.
 *
 * The trader's own description (2026-12-03): "When I enter I don't have a plan. I watch
 * the Sensibull bars and the direction of Nifty, and catch it before it reaches the wall."
 * That is a momentum-to-wall scalp. Its three losses in a row (12-02 #1, 12-02 #2, 12-03)
 * were all LONG CE bounces against the day, two of them off the weakest wall nearby.
 *
 * So the gate does two things:
 *   quickPlan   one tap turns "catch it before the wall" into numbers: stop beyond the
 *               last 3 one-minute bars, target 10 pts before the next wall.
 *               (12-03 replay: stop 25,721, target 25,790. The trader's own plan was 25,725 / 25,790.)
 *   entryGate   reasons to pause. Items marked REASON make the trader type why before logging;
 *               it never blocks the order (the trader places it in Kite).
 *     counter   3+ of the 5 "Is the market with you?" checks against
 *     weakWall  the wall you lean on is under 0.8x a bigger wall within 100 pts beyond it
 *               (12-03: 25750 had 22.2 L puts vs 71.7 L at 25700; price went to 25700)
 *     liveSetup the app's latest confirmed setup (last 15 min) is the other side
 *               (12-03: SHORT off 25800 confirmed 09:20; the CE was bought at 09:26)
 *     targetWall WARN: target within 20 pts short of an opposite wall whose writers are adding
 *               (12-03: target 25,790 under 25800, calls 65.8 -> 70.6 L; best was 25,779)
 *
 * Judgement aids from a handful of trades, not a proven filter. Pure module: no React, no I/O.
 */
import { parseOiLadder } from './oiWalls';
import type { ContextResult } from './entryContext';

export type Side = 'LONG' | 'SHORT';
const L = 1e5;
const r1 = (n: number) => Math.round(n * 10) / 10;

export interface GateItem {
  id: 'counter' | 'weakWall' | 'liveSetup' | 'targetWall';
  severity: 'REASON' | 'WARN';
  message: string;
}

export interface GateResult { items: GateItem[]; needsReason: boolean }

/** The strike the trade leans on: the 50-pt strike between the stop and the entry, closest to entry. */
export function leanWall(side: Side, entry: number | null, stop: number | null): number | null {
  if (entry === null || stop === null) return null;
  const sign = side === 'LONG' ? 1 : -1;
  if (sign * (entry - stop) <= 0) return null;
  const s = side === 'LONG' ? Math.floor(entry / 50) * 50 : Math.ceil(entry / 50) * 50;
  return sign * (s - stop) > 0 ? s : null;
}

export interface GateInput {
  side: Side;
  now: number;
  entry: number | null;
  stop: number | null;
  target: number | null;
  context: ContextResult;
  /** OI ladder now and ~5 min ago ("strike:putL/callL;..."). */
  ladderNow: string | null;
  ladderAgo: string | null;
  /** Today's setup events from the app (side, stage, wall, t). */
  events: { t: number; side: Side; stage: string; wall: number }[];
}

const hhmm = (t: number) => new Date(t + 5.5 * 3600e3).toISOString().slice(11, 16);

export function entryGate(x: GateInput): GateResult {
  const items: GateItem[] = [];
  const sign = x.side === 'LONG' ? 1 : -1;

  if (x.context.against >= 3) {
    items.push({ id: 'counter', severity: 'REASON', message: `${x.context.against} of 5 checks are against a ${x.side}. Counter-move trade: your three losses in a row were this kind.` });
  }

  const wall = x.context.checks.find(c => c.id === 'wall');
  if (wall?.lean === 'AGAINST') {
    items.push({ id: 'weakWall', severity: 'REASON', message: `Weak wall. ${wall.detail} Price tends to be pulled to the bigger wall${x.stop !== null ? `, and your ${x.stop} stop sits before it` : ''}.` });
  }

  const recent = x.events.filter(e => e.stage === 'CONFIRMED' && e.t <= x.now && e.t >= x.now - 15 * 60_000);
  const last = recent[recent.length - 1];
  if (last && last.side !== x.side) {
    items.push({ id: 'liveSetup', severity: 'REASON', message: `The app's live setup is ${last.side} off ${last.wall} (confirmed ${hhmm(last.t)}, ${Math.round((x.now - last.t) / 60_000)} min ago). You are going the other way.` });
  }

  if (x.entry !== null && x.target !== null && x.ladderNow && sign * (x.target - x.entry) > 0) {
    const now = parseOiLadder(x.ladderNow);
    const ago = new Map(parseOiLadder(x.ladderAgo).map(r => [r.strike, r]));
    const oi = (r: { putOI: number; callOI: number }) => (x.side === 'LONG' ? r.callOI : r.putOI) / L;
    // the opposite wall the target runs into: biggest opposite OI between entry and 20 pts past the target
    const inPath = now.filter(r => sign * (r.strike - x.entry!) > 0 && sign * (r.strike - x.target!) <= 20);
    const big = inPath.reduce<typeof now[number] | null>((m, r) => (!m || oi(r) > oi(m) ? r : m), null);
    const before = big ? ago.get(big.strike) : undefined;
    const short = big ? sign * (big.strike - x.target) : null;
    if (big && before && short !== null && short >= 0 && short <= 20 && oi(big) > oi(before)) {
      const tp = r1(big.strike - sign * 20);
      items.push({
        id: 'targetWall', severity: 'WARN',
        message: `Target ${x.target} is ${r1(short)} pts short of the ${big.strike} ${x.side === 'LONG' ? 'ceiling' : 'floor'}, and its writers are adding (${r1(oi(before))} → ${r1(oi(big))} L). Price often stalls before a growing wall: take profit near ${tp}, or trail.`
      });
    }
  }

  return { items, needsReason: items.some(i => i.severity === 'REASON') };
}

export interface QuickPlan { entry: number; stop: number; target: number; note: string }

/**
 * "Catch it before the wall" as numbers. Stop: 5 beyond the extreme of the last 3 closed
 * 1-min bars. Target: 10 before the next wall in the path, or +30 if that is closer / unknown.
 */
export function quickPlan(side: Side, spot: number | null, bars: { h: number; l: number }[], nextWall: number | null): QuickPlan | null {
  if (spot === null || bars.length === 0) return null;
  const sign = side === 'LONG' ? 1 : -1;
  const last3 = bars.slice(-3);
  const stop = r1(side === 'LONG' ? Math.min(...last3.map(b => b.l)) - 5 : Math.max(...last3.map(b => b.h)) + 5);
  if (sign * (spot - stop) <= 0) return null;
  const beforeWall = nextWall !== null && sign * (nextWall - spot) > 10 ? r1(nextWall - sign * 10) : null;
  const target = beforeWall ?? r1(spot + sign * 30);
  return {
    entry: spot, stop, target,
    note: `stop ${sign > 0 ? 'under' : 'over'} the last 3 one-min bars, target ${beforeWall !== null ? `10 before the ${nextWall} wall` : '+30 pts'}`
  };
}
