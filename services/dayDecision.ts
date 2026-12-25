/**
 * TODAY'S DECISION - the one answer the app (banner), the phone (PWA + push) and the
 * co-pilot all show: what to do right now under the trader's plan.
 *
 * The plan (agreed 2026-12-24, from the 20-day replay of first-a-day GO signals:
 * 15/20 targets, +261 pts; entering 2 min late +219, 5 min late +88):
 *   - only the FIRST GO of the day counts (GO = wall confirmation that passes the
 *     day rule below, bar starting 09:20-14:45);
 *   - act within GO_VALID_MS (3 min) of the confirming bar's close, and only while
 *     price is no more than CHASE_PTS past the entry - otherwise it is MISSED;
 *   - one trade a day: once the GO is taken, missed or the user has traded, the day
 *     is closed. A later setup never re-opens it;
 *   - target / stop from the plan, out after TIME_EXIT_MS if neither is hit.
 *
 * DAY RULE (same as scripts/wallEvidenceReplay.ts `aligned` and the Manual tab's
 * services/wallDecision.ts): price on the trade's side of the open; breadth not
 * against by more than 5; last three completed 5-min closes not stepping against
 * (from 11:30: stepping with); writers not pulling out of the wall.
 *
 * Pure module with NO imports: the server (node, type stripping) loads it directly.
 */

export type Side = 'LONG' | 'SHORT';

/** From this IST minute (11:30) the 5-min trend must step with the trade. */
export const PM_TREND_FROM_MIN = 11 * 60 + 30;
/** Confirmations count only when their bar starts inside this IST window (inclusive). */
export const GO_FROM_MIN = 9 * 60 + 20;
export const GO_UNTIL_MIN = 14 * 60 + 45;
/** A GO is actionable this long after its bar closed (the replay: on time +261, 2 min +219, 5 min +88). */
export const GO_VALID_MS = 3 * 60_000;
/**
 * Do not chase: the GO is void once price is this many points past the entry.
 * 20 first GOs entered 1-3 min late (2026-12-24): chase 10-19 pts was 7/7 profitable
 * (+11..+20); chase 20+ gave -3, +8, -10, -3. Small sample - the line sits between them.
 */
export const CHASE_PTS = 20;
/** Exit a trade this long after entry if neither target nor stop is hit. */
export const TIME_EXIT_MS = 60 * 60_000;
/** Data older than this during market hours means "not live". */
export const STALE_MS = 90_000;

export const istMinutes = (t: number) => {
  const [h, m] = new Date(t).toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false }).split(':').map(Number);
  return (h % 24) * 60 + m;
};
export const istClock = (t: number, seconds = false) =>
  new Date(t).toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', ...(seconds ? { second: '2-digit' } : {}), hour12: false });
export const inGoWindow = (barStart: number) => { const m = istMinutes(barStart); return m >= GO_FROM_MIN && m <= GO_UNTIL_MIN; };

export interface GoRuleInput {
  side: Side;
  /** start of the confirming 1-min bar */
  barAt: number;
  /** its close */
  close: number;
  open: number | null;
  adv: number | null;
  dec: number | null;
  /** closes of completed 5-min bars, oldest first (only the last three are used) */
  fiveMinCloses: number[];
  /** OI change % at the wall in ~5 min (puts for a floor, calls for a ceiling) */
  defendedPct: number | null;
}

/** Why a confirmation is not a GO (empty = GO). */
export function goBlockers(x: GoRuleInput): string[] {
  const sign = x.side === 'LONG' ? 1 : -1;
  const out: string[] = [];
  if (!inGoWindow(x.barAt)) out.push('outside 09:20–14:45');
  if (x.open === null || !(sign * (x.close - x.open) > 0)) out.push('against the open');
  if (Number.isFinite(x.adv as number) && Number.isFinite(x.dec as number) && sign * ((x.adv as number) - (x.dec as number)) < -5) out.push('breadth against');
  const c = x.fiveMinCloses.slice(-3);
  const step = c.length < 3 ? 0 : c[2] > c[1] && c[1] > c[0] ? 1 : c[2] < c[1] && c[1] < c[0] ? -1 : 0;
  const trend = step * sign;
  if (istMinutes(x.barAt) >= PM_TREND_FROM_MIN ? !(trend > 0) : trend < 0) out.push('5-min trend not with it');
  if (x.defendedPct !== null && Number.isFinite(x.defendedPct) && x.defendedPct < 0) out.push('writers pulling out');
  return out;
}

export interface FirstGo {
  side: Side;
  wall: number;
  entry: number;
  stop: number;
  target: number;
  /** start of the confirming bar; the signal exists from barAt + 60 s */
  barAt: number;
  confirmedAt: number;
  validUntil: number;
  /** enter only while price is on this side: LONG ≤ chaseLimit, SHORT ≥ chaseLimit */
  chaseLimit: number;
  timeExitAt: number;
  /** what the system trade did (filled as it resolves, for the record) */
  outcome?: { result: 'TARGET' | 'STOP' | 'TIME'; points: number; at: number } | null;
}

export function makeFirstGo(p: { side: Side; wall: number; entry: number; stop: number; target: number }, barAt: number): FirstGo {
  const sign = p.side === 'LONG' ? 1 : -1;
  const confirmedAt = barAt + 60_000;
  return {
    side: p.side, wall: p.wall, entry: p.entry, stop: p.stop, target: p.target,
    barAt, confirmedAt, validUntil: confirmedAt + GO_VALID_MS,
    chaseLimit: Math.round((p.entry + sign * CHASE_PTS) * 10) / 10,
    timeExitAt: confirmedAt + TIME_EXIT_MS,
    outcome: null
  };
}

export interface TicketView { loggedAt: number; side: Side | string; entry: number | null; stop: number | null; target: number | null; closed: boolean }

export type DayState = 'CLOSED' | 'PRE' | 'NO_DATA' | 'WAITING' | 'GO' | 'MISSED' | 'IN_TRADE' | 'DONE' | 'NO_TRADE';
export type Tone = 'go' | 'wait' | 'warn' | 'stop' | 'done' | 'off';

export interface DayDecision {
  state: DayState;
  tone: Tone;
  title: string;
  /** plain sentences, most important first */
  lines: string[];
  asOf: number;
  spot: number | null;
  dataAgeSec: number | null;
  go: FirstGo | null;
  ticket: TicketView | null;
  /** the ticket matches today's GO (side and time); null when there is no ticket */
  onPlan: boolean | null;
  /** GO only: ms left to act */
  msLeft: number | null;
}

export interface DecisionInput {
  now: number;
  tradingDay: boolean;
  lastTickAt: number | null;
  spot: number | null;
  firstGo: FirstGo | null;
  ticket: TicketView | null;
}

const fmt = (n: number | null | undefined) => (n === null || n === undefined || !Number.isFinite(n) ? '?' : Math.round(n).toLocaleString('en-IN'));
const signed = (n: number) => `${n >= 0 ? '+' : ''}${Math.round(n * 10) / 10}`;

export function decide(x: DecisionInput): DayDecision {
  const m = istMinutes(x.now);
  const dataAgeSec = x.lastTickAt ? Math.max(0, Math.round((x.now - x.lastTickAt) / 1000)) : null;
  const live = x.lastTickAt !== null && x.now - x.lastTickAt <= STALE_MS;
  const base = { asOf: x.now, spot: x.spot, dataAgeSec, go: x.firstGo, ticket: x.ticket, onPlan: null as boolean | null, msLeft: null as number | null };
  const out = (state: DayState, tone: Tone, title: string, lines: string[], extra: Partial<DayDecision> = {}): DayDecision => ({ ...base, state, tone, title, lines, ...extra });
  const g = x.firstGo;
  const outcomeLine = g?.outcome
    ? `System trade: ${g.outcome.result} ${signed(g.outcome.points)} pts at ${istClock(g.outcome.at)} (for the record, no re-entry).`
    : null;

  if (!x.tradingDay) return out('CLOSED', 'off', 'Market closed today', ['No trading today.']);
  if (m < 9 * 60) return out('PRE', 'off', 'Before the open', ['Log in (OTP) and open the app tab on the Mac before 09:15.', 'Keep the Mac on the charger, lid open.']);

  // --- the user has a trade logged today: that closes the day for new entries
  if (x.ticket) {
    const t = x.ticket;
    const onPlan = !!g && t.side === g.side && t.loggedAt >= g.barAt && t.loggedAt <= g.validUntil + 2 * 60_000;
    const planLine = g
      ? onPlan ? 'On plan: this is today\'s GO.' : `Off plan: today\'s GO was ${g.side} at ${istClock(g.confirmedAt)}.`
      : 'Off plan: there was no GO when this trade was logged.';
    if (t.closed || m > 15 * 60 + 30) {
      return out('DONE', 'done', 'Done for today', ['You traded today. Close the app.', planLine, ...(outcomeLine && !onPlan ? [outcomeLine] : [])], { onPlan });
    }
    const exitAt = onPlan && g ? g.timeExitAt : t.loggedAt + TIME_EXIT_MS;
    const lines = [
      `${t.side} · stop ${fmt(t.stop)} · target ${fmt(t.target)}${t.entry ? ` · entry ${fmt(t.entry)}` : ''}`,
      x.now >= exitAt ? `Time exit passed (${istClock(exitAt)}): exit now if still in.` : `Time exit ${istClock(exitAt)} if neither is hit.`,
      'Stop hit = exit. No arguing, no averaging.',
      planLine,
      'Save the trade in the Manual tab when you are out.'
    ];
    return out('IN_TRADE', x.now >= exitAt ? 'warn' : 'go', `In trade · ${t.side}`, lines, { onPlan });
  }

  // --- today's GO exists
  if (g) {
    const sign = g.side === 'LONG' ? 1 : -1;
    const levels = `${g.side} off ${fmt(g.wall)} · entry ${fmt(g.entry)} · stop ${fmt(g.stop)} · target ${fmt(g.target)}`;
    if (x.now <= g.validUntil) {
      const ran = x.spot !== null && sign * (x.spot - g.chaseLimit) > 0;
      const stopped = x.spot !== null && sign * (x.spot - g.stop) <= 0;
      if (ran || stopped) {
        return out('MISSED', 'stop', 'GO void · do not chase', [
          stopped ? `Price ${fmt(x.spot)} is already through the stop ${fmt(g.stop)}.` : `Price ${fmt(x.spot)} ran past ${fmt(g.chaseLimit)} (entry + ${CHASE_PTS}).`,
          levels, 'No trade today. Close the app.'
        ]);
      }
      const lines = [
        levels,
        `Enter only if Nifty is ${g.side === 'LONG' ? 'at or below' : 'at or above'} ${fmt(g.chaseLimit)} and before ${istClock(g.validUntil, true)}.`,
        `Place the stop right after entry. Time exit ${istClock(g.timeExitAt)}.`,
        'Log the trade in the Manual tab.'
      ];
      if (!live) lines.unshift(`Data is ${dataAgeSec ?? '?'}s old: check the price on Paytm before entering.`);
      return out('GO', 'go', `GO · ${g.side} now`, lines, { msLeft: g.validUntil - x.now });
    }
    return out('MISSED', 'stop', 'Missed · no trade today', [
      `Today's GO was ${g.side} off ${fmt(g.wall)} at ${istClock(g.confirmedAt)}; the window closed at ${istClock(g.validUntil)}.`,
      'Skipping a late signal is following the plan. Close the app.',
      ...(outcomeLine ? [outcomeLine] : [])
    ]);
  }

  // --- no GO yet
  if (m > GO_UNTIL_MIN + 1 + GO_VALID_MS / 60_000) return out('NO_TRADE', 'done', 'No trade today', ['No GO came today. Nothing to do.']);
  if (m >= 9 * 60 + 15 && !live) {
    return out('NO_DATA', 'warn', 'Feed not live · do not trade', [
      x.lastTickAt ? `Last price ${dataAgeSec}s ago.` : 'No prices yet today.',
      'On the Mac: open the app tab, check the Paytm token. No alerts can come until it is fixed.'
    ]);
  }
  if (m < GO_FROM_MIN) return out('WAITING', 'wait', 'Waiting · window opens 09:20', ['Nothing to do. You will get an alert if a GO comes.']);
  return out('WAITING', 'wait', 'No GO yet · nothing to do', ['Do not look for trades. You will get an alert if a GO comes.', 'Signals count until 14:45.']);
}

/** Short text for a notification / chat. */
export function decisionText(d: DayDecision): string {
  return [d.title, ...d.lines].join('\n');
}
