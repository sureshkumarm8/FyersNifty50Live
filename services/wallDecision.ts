/**
 * WALL DECISION - one glanceable read per side for the Manual tab: where the setup is,
 * the exact price that would confirm it, the plan it would get, and the checks for and
 * against it.
 *
 * It only combines what the app already computes: the wall-setup tracker
 * (services/wallSetup.ts), its confirmation plan, the OI ladder, and the five context
 * questions (services/entryContext.ts).
 *
 * BLOCKERS (turn a confirmation into Skip):
 *   day      not with the day (below)
 *   writers  pulling out of the wall (OI falling over ~5 min)
 *   against  3+ of the 5 context checks against the trade
 * WARNINGS (shown, but do not block) - demoted 2026-12-08 after the variant replay
 * (281 confirmations, 10 days): the day rule alone hit target 75% (+549 pts); adding
 * "room >= 30" and "failed < 15 min" as blockers cut it to 56% (+85), the same drop in
 * both halves of the days. Each removed more winners than losers.
 *   room     under the 30-pt target to the next wall
 *   failed   this side's wall failed in the last 15 min
 *
 * DAY ALIGNMENT (2026-12-08 research, 251 confirmations over 10 sessions 11-18..12-08):
 * a confirmation only counts when it is with the day. All three must hold:
 *   open     price on the trade's side of the day's open
 *   breadth  advancers - decliners not against the trade by more than 5
 *   trend    the last three completed 5-min closes not stepping against it;
 *            from 11:30 on they must step WITH it (PM_TREND_FROM_MIN)
 * 2026-12-10: the old "before 11:30" cutoff is gone. With no cutoff at all the
 * afternoon confirmations lost (52% target, -27 pts, n=27, 12 days); requiring the
 * 5-min trend to step with the trade after 11:30 kept 7 of them (71%, +52) and took
 * the whole rule to 75% / +647 pts (n=61) vs 76% / +596 (n=54) with the cutoff,
 * holding on both halves of the days.
 * WINDOW (2026-12-15): a confirmation only counts when its bar starts 09:20-14:45
 * (GO_FROM_MIN..GO_UNTIL_MIN), the window the evidence replay scores - nothing outside
 * it was ever tested. On 12-15 the panel said GO at 09:17 (LONG off 26000, -30) while the
 * tested rule's first trade was 09:25 SHORT +30. Do not move the start later: the
 * 09:20-09:30 signals were 7 of 7 (15 days); starting at 09:30 cut one-a-day from
 * 12/14 +255 to 8/14 +86.
 * EXIT: target +30 (capped 5 short of the next wall), stop wall -/+5, and out after
 * TIME_EXIT_MS (60 min) if neither is hit - the replay's exit. 30/45/90/180 min,
 * targets 20/25/35, break-even, trailing and half-off exits all did worse.
 * Chosen on 11-18..11-27 (71-76% target, n=29-35) and checked untouched on 12-01..12-08
 * (76-80%, n=15-17); one trade a day: 8 of 9 days won, +160 pts vs 7 of 10, +102 for
 * every first confirmation. Small samples: a strong filter, not a guarantee.
 * Re-run: npx tsx scripts/wallEvidenceReplay.ts
 *
 * Pure module: no React, no I/O, no clock (now is passed in).
 */
import { parseOiLadder } from './oiWalls';
import type { ContextResult, Lean } from './entryContext';
import { DEFAULT_SETUP_PARAMS, plan as setupPlan, type SetupEvent, type SetupParams, type SetupPlan, type SetupState, type Side, type Stage, type WallsAt } from './wallSetup';

export type Verdict = 'GO' | 'READY' | 'WATCH' | 'AVOID' | 'NONE';

export interface DecisionCheck {
  id: 'open' | 'breadth' | 'trend' | 'defended' | 'room' | 'flow' | 'wall' | 'fresh';
  label: string;
  /** true = for the trade, false = against, null = unknown/neutral */
  ok: boolean | null;
  detail: string;
}

export interface SideDecision {
  side: Side;
  verdict: Verdict;
  headline: string;
  sub: string;
  stage: Stage;
  wall: number | null;
  /** + = price on the defended side of the wall (above a floor / below a ceiling) */
  distToWall: number | null;
  /** OI at the wall strike in lakh (puts for a floor, calls for a ceiling) */
  wallOILakh: number | null;
  wallOIChangePct: number | null;
  /** The 1-min close that would confirm (TURNING only) */
  trigger: number | null;
  distToTrigger: number | null;
  plan: SetupPlan | null;
  confirmedAt: number | null;
  checks: DecisionCheck[];
  forCount: number;
  againstCount: number;
  blockers: string[];
  /** Shown as cautions; they do not change the verdict. */
  warnings: string[];
  /** When to take whatever is there if neither target nor stop is hit (GO only). */
  timeExitAt: number | null;
  /** All three day-alignment checks pass (open, breadth, trend). */
  dayAligned: boolean;
}

export interface SideInput {
  side: Side;
  now: number;
  spot: number | null;
  state: SetupState;
  events: SetupEvent[];
  walls: WallsAt | null;
  ladderNow: string | null;
  context: ContextResult | null;
  /** The day so far, for the alignment checks. */
  day?: { open: number | null; adv: number | null; dec: number | null; fiveMinCloses: number[] } | null;
  params?: SetupParams;
}

/** From this IST minute (11:30) the 5-min trend must step with the trade, not just not against it. */
export const PM_TREND_FROM_MIN = 11 * 60 + 30;
/** Confirmations count only when their bar starts inside this IST window (inclusive). */
export const GO_FROM_MIN = 9 * 60 + 20;
export const GO_UNTIL_MIN = 14 * 60 + 45;
/** True when a bar starting at t is inside the tested window. */
export const inGoWindow = (t: number) => { const m = istMinutes(t); return m >= GO_FROM_MIN && m <= GO_UNTIL_MIN; };
/** Exit a confirmed trade this long after the confirming bar if neither target nor stop is hit. */
export const TIME_EXIT_MS = 60 * 60_000;
const istMinutes = (t: number) => { const [h, m] = new Date(t).toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' }).split(':').map(Number); return h * 60 + m; };

/** The three day-alignment checks for one side (see the header). Pure. */
export function dayAlignment(side: Side, now: number, spot: number | null, day: SideInput['day']): DecisionCheck[] {
  const sign = side === 'LONG' ? 1 : -1;
  const open = day?.open ?? null;
  const vsOpen = spot === null || open === null ? null : r1(sign * (spot - open));
  const breadth = day && Number.isFinite(day.adv as number) && Number.isFinite(day.dec as number) ? sign * ((day.adv as number) - (day.dec as number)) : null;
  const c = day?.fiveMinCloses?.slice(-3) ?? [];
  const step = c.length < 3 ? 0 : c[2] > c[1] && c[1] > c[0] ? 1 : c[2] < c[1] && c[1] < c[0] ? -1 : 0;
  const trend = step * sign;
  const pm = istMinutes(now) >= PM_TREND_FROM_MIN;
  const trendOk = c.length < 3 ? null : pm ? trend > 0 : trend >= 0;
  return [
    { id: 'open', label: 'With the open', ok: vsOpen === null ? null : vsOpen > 0,
      detail: vsOpen === null ? 'No open price yet.' : `${Math.abs(Math.round(vsOpen))} pts ${vsOpen > 0 ? (side === 'LONG' ? 'above' : 'below') : (side === 'LONG' ? 'below' : 'above')} the open (${Math.round(open!)})` },
    { id: 'breadth', label: 'Breadth not against', ok: breadth === null ? null : breadth >= -5,
      detail: breadth === null ? 'No breadth yet.' : `${day!.adv} up / ${day!.dec} down` },
    { id: 'trend', label: pm ? '5-min trend with you' : '5-min trend not against', ok: trendOk,
      detail: (c.length < 3 ? 'Fewer than three 5-min bars yet.' : `5-min closes ${c.map(v => Math.round(v)).join(' → ')}`)
        + (pm ? ' · after 11:30 the closes must step with the trade' : '') }
  ];
}

/** A confirmation is actionable for this long after its bar closed. */
export const FRESH_CONFIRM_MS = 3 * 60_000;
/** A wall that failed this recently on this side is not trusted again. */
export const RECENT_FAIL_MS = 15 * 60_000;

const r1 = (n: number) => Math.round(n * 10) / 10;
const leanOk = (l: Lean | undefined): boolean | null => (l === 'FOR' ? true : l === 'AGAINST' ? false : null);
const CONTEXT_LABEL: Record<string, string> = { trend: 'With the day', flow: 'Writers with me', wall: 'Strongest wall', fresh: 'Fresh side', breadth: 'Breadth' };

/** The close that confirms a TURNING setup: through the break level AND minBounce off the extreme. */
export function triggerPrice(side: Side, extreme: number | null, breakLevel: number | null, p: SetupParams = DEFAULT_SETUP_PARAMS): number | null {
  if (extreme === null || breakLevel === null) return null;
  return side === 'LONG' ? Math.max(breakLevel, extreme + p.minBounce) : Math.min(breakLevel, extreme - p.minBounce);
}

export function sideDecision(x: SideInput): SideDecision {
  const p = x.params ?? DEFAULT_SETUP_PARAMS;
  const long = x.side === 'LONG';
  const sign = long ? 1 : -1;
  const tr = long ? x.state.long : x.state.short;
  // CONFIRMED/FAILED are reported once and the tracker re-arms on the next bar: read them as idle.
  const stage: Stage = tr.stage === 'CONFIRMED' || tr.stage === 'FAILED' ? 'IDLE' : tr.stage;
  const mine = x.events.filter(e => e.side === x.side);
  const lastConfirm = [...mine].reverse().find(e => e.stage === 'CONFIRMED') ?? null;
  const lastFail = [...mine].reverse().find(e => e.stage === 'FAILED') ?? null;
  // an event's t is its bar's start; the bar (and so the event) completes a minute later
  const doneAt = (e: SetupEvent) => e.t + 60_000;

  const liveWall = long ? x.walls?.floor ?? null : x.walls?.ceiling ?? null;
  const wall = stage !== 'IDLE' && tr.wall !== null ? tr.wall : liveWall;
  const wallOIChangePct = long ? x.walls?.floorOIChangePct ?? null : x.walls?.ceilingOIChangePct ?? null;
  const ladderRow = wall === null ? undefined : parseOiLadder(x.ladderNow).find(r => r.strike === wall);
  const wallOILakh = ladderRow ? r1((long ? ladderRow.putOI : ladderRow.callOI) / 1e5) : null;
  const distToWall = x.spot === null || wall === null ? null : r1(sign * (x.spot - wall));

  const freshConfirm = lastConfirm && x.now - doneAt(lastConfirm) <= FRESH_CONFIRM_MS && !(lastFail && lastFail.t > lastConfirm.t)
    ? lastConfirm : null;
  const trigger = stage === 'TURNING' ? triggerPrice(x.side, tr.extreme, tr.breakLevel, p) : null;
  const distToTrigger = trigger === null || x.spot === null ? null : r1(sign * (trigger - x.spot));

  let thePlan: SetupPlan | null = freshConfirm?.plan ?? null;
  if (!thePlan && trigger !== null && wall !== null && x.walls) thePlan = setupPlan(x.side, wall, trigger, x.walls, p, wallOIChangePct);

  // --- checks
  const checks: DecisionCheck[] = [];
  checks.push({
    id: 'defended', label: 'Wall defended',
    ok: wallOIChangePct === null ? null : wallOIChangePct > 0,
    detail: wallOIChangePct === null
      ? 'No OI change yet.'
      : `${long ? 'Put' : 'Call'} writers at ${wall} ${wallOIChangePct > 0 ? 'adding' : 'pulling out'} ${wallOIChangePct > 0 ? '+' : ''}${wallOIChangePct}% in ~5 min${wallOILakh !== null ? ` (${wallOILakh} L)` : ''}`
  });
  {
    const nextWall = long ? x.walls?.ceiling ?? null : x.walls?.floor ?? null;
    const from = thePlan?.entry ?? x.spot;
    const room = thePlan?.room ?? (nextWall !== null && from !== null ? r1(Math.abs(nextWall - from)) : null);
    const ahead = nextWall !== null && from !== null && sign * (nextWall - from) > 0;
    checks.push({
      id: 'room', label: `Room ≥ ${p.targetPts}`,
      ok: room === null ? null : !ahead ? true : room >= p.targetPts,
      detail: room === null ? 'Next wall unknown.' : !ahead ? `No ${long ? 'ceiling' : 'floor'} in the way.` : `${room} pts to the ${long ? 'ceiling' : 'floor'} at ${nextWall}`
    });
  }
  // trend and breadth come from the day-alignment checks below; the other context questions stay
  for (const c of x.context?.checks ?? []) {
    if (c.id === 'trend' || c.id === 'breadth') continue;
    checks.push({ id: c.id, label: CONTEXT_LABEL[c.id] ?? c.id, ok: leanOk(c.lean), detail: c.detail });
  }
  const align = dayAlignment(x.side, x.now, x.spot, x.day ?? null);
  checks.unshift(...align);
  // unknown breadth/trend count as "not against" (as in the replay); the open must be known and pass;
  // after 11:30 the trend must be known and with the trade
  const pmNow = istMinutes(x.now) >= PM_TREND_FROM_MIN;
  const mustBeTrue = (c: DecisionCheck) => c.id === 'open' || (pmNow && c.id === 'trend');
  const dayAligned = align.every(c => mustBeTrue(c) ? c.ok === true : c.ok !== false);
  const forCount = checks.filter(c => c.ok === true).length;
  const againstCount = checks.filter(c => c.ok === false).length;

  const blockers: string[] = [];
  const warnings: string[] = [];
  const room = checks.find(c => c.id === 'room');
  if (room?.ok === false) warnings.push(`room under ${p.targetPts}${room.detail ? ` (${room.detail})` : ''}`);
  if (wallOIChangePct !== null && wallOIChangePct < 0) blockers.push('writers pulling out');
  const ctxAgainst = x.context?.against ?? 0;
  if (ctxAgainst >= 3) blockers.push(`${ctxAgainst} of 5 market checks against`);
  if (!dayAligned) blockers.push(`not with the day (${align.filter(c => c.ok === false || (mustBeTrue(c) && c.ok !== true)).map(c => c.label.toLowerCase()).join(', ')})`);
  // the bar that confirmed (fresh) or would confirm (turning: the bar now forming)
  const windowBar = freshConfirm ? freshConfirm.t : stage === 'TURNING' ? Math.floor(x.now / 60_000) * 60_000 : null;
  if (windowBar !== null && !inGoWindow(windowBar)) blockers.push('outside 09:20–14:45 (the tested window)');
  if (lastFail && x.now - doneAt(lastFail) <= RECENT_FAIL_MS) warnings.push(`this side's wall failed at ${new Date(lastFail.t).toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' })}`);

  // --- verdict
  const wallName = long ? 'floor' : 'ceiling';
  const recentFail = lastFail && x.now - doneAt(lastFail) <= RECENT_FAIL_MS && !(lastConfirm && lastConfirm.t > lastFail.t);
  const hhmm = (t: number) => new Date(t).toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' });
  const fmt = (n: number) => Math.round(n).toLocaleString('en-IN');
  let verdict: Verdict;
  let headline: string;
  let sub: string;

  if (freshConfirm) {
    const ago = Math.max(0, Math.round((x.now - doneAt(freshConfirm)) / 60_000));
    verdict = blockers.length ? 'AVOID' : 'GO';
    headline = `${x.side} confirmed off ${freshConfirm.wall}`;
    sub = blockers.length
      ? `Confirmed ${ago ? `${ago} min ago` : 'this minute'}, but ${blockers.join(' · ')}.`
      : `Confirmed ${ago ? `${ago} min ago` : 'this minute'} at ${fmt(freshConfirm.spot)}. Plan below.`;
  } else if (stage === 'TURNING' && trigger !== null) {
    verdict = blockers.length ? 'AVOID' : 'READY';
    headline = `1-min close ${long ? 'above' : 'below'} ${fmt(trigger)} confirms`;
    sub = blockers.length
      ? `Turning at ${tr.wall}, but ${blockers.join(' · ')}.`
      : `${long ? 'Higher low' : 'Lower high'} at ${tr.wall}${distToTrigger !== null ? ` · ${Math.round(Math.abs(distToTrigger))} pts ${distToTrigger > 0 ? 'to go' : 'through (wait for the close)'}` : ''}.`;
  } else if (recentFail && stage === 'IDLE') {
    // informational only: a new setup at the next wall is allowed (the replay found no edge in waiting)
    verdict = 'NONE';
    headline = `${wallName[0].toUpperCase()}${wallName.slice(1)} ${lastFail!.wall} failed at ${hhmm(lastFail!.t)}`;
    sub = wall !== null && wall !== lastFail!.wall ? `Next ${wallName} ${wall} · a setup starts within ${p.nearPts} pts.` : `Wait for price to test a ${wallName} again.`;
  } else if (stage === 'AT_WALL' || stage === 'STALLING') {
    verdict = 'WATCH';
    headline = `At the ${wallName} ${tr.wall}`;
    sub = stage === 'STALLING'
      ? `No new ${long ? 'low' : 'high'} past ${fmt(tr.extreme!)} · wait for a ${long ? 'higher low' : 'lower high'}.`
      : `Testing ${tr.wall} · wait for it to stall, then turn.`;
  } else {
    verdict = 'NONE';
    headline = wall === null ? `No ${wallName} in the ladder` : `${wallName[0].toUpperCase()}${wallName.slice(1)} ${wall}`;
    sub = distToWall === null ? 'Waiting for data.' : distToWall < 0
      ? `Price is ${Math.round(Math.abs(distToWall))} pts ${long ? 'below' : 'above'} it.`
      : `${Math.round(distToWall)} pts ${long ? 'above' : 'below'} · a setup starts within ${p.nearPts} pts.`;
  }

  return {
    side: x.side, verdict, headline, sub, stage, wall, distToWall, wallOILakh, wallOIChangePct,
    trigger, distToTrigger, plan: verdict === 'GO' || verdict === 'READY' || (verdict === 'AVOID' && (freshConfirm || trigger !== null)) ? thePlan : null,
    confirmedAt: freshConfirm ? doneAt(freshConfirm) : null,
    timeExitAt: freshConfirm ? doneAt(freshConfirm) + TIME_EXIT_MS : null,
    checks, forCount, againstCount, blockers, warnings, dayAligned
  };
}
