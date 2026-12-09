/**
 * TRADE GUARD - the two rules hope broke on 2026-12-02, enforced by the app.
 *
 *   Stop guard  A logged trade's stop is a number. When a completed 1-minute bar
 *               closes through it, the trade is over: "STOP HIT, exit now".
 *               (12-02 #1: 25,640 closed through at 09:55; the exit came at 10:11,
 *               ~25 pts lower, "the 25600 wall could bounce".)
 *               Hard stop: spot 8+ pts through the stop ends it before the close.
 *               Time check: 15 min in and not working -> say so. Every trade the
 *               trader closed within 10 min won (3/3); 2 of 3 held 30+ min lost.
 *
 *   Day lock    After a losing trade, or a stop hit, the day is closed.
 *               (12-02 #2: a recovery trade 2.5 h after the first loss, -₹1,937.)
 *
 * Pure module: no React, no I/O, no clock (now is passed in).
 */

export interface WatchedTrade {
  side: 'LONG' | 'SHORT';
  entry: number | null;
  stop: number | null;
  target: number | null;
  /** epoch ms when the trade was logged. */
  at?: number | null;
}

export type GuardState = 'NONE' | 'OK' | 'STOP_HIT' | 'STOP_TOUCHED' | 'TIME_CHECK';

export interface StopGuard { state: GuardState; message: string }

/** Minutes after which a trade that has not moved `minProgress` pts in favour gets a time check. */
export const TIME_CHECK_MIN = 15;
export const TIME_CHECK_PROGRESS = 10;
/**
 * Hard stop: spot this many pts through the stop ends the trade without waiting for the
 * 1-min close. 12-03: the 09:40 bar ran 17 pts through 25,725 before it closed at 09:41:00;
 * spot was already 25,716 (9 pts through) at 09:40:02. Less than this is STOP_TOUCHED (warning).
 */
export const HARD_STOP_PTS = 8;

export function stopGuard(w: WatchedTrade | null, lastClosedBar: { t: number; c: number } | null, spot: number | null, now: number): StopGuard {
  if (!w) return { state: 'NONE', message: '' };
  const sign = w.side === 'LONG' ? 1 : -1;
  if (w.stop !== null && lastClosedBar && (!w.at || lastClosedBar.t + 60_000 > w.at) && sign * (lastClosedBar.c - w.stop) < 0) {
    return {
      state: 'STOP_HIT',
      message: `A 1-min bar closed at ${Math.round(lastClosedBar.c)}, through your ${w.stop} stop. Exit now. The stop does not move to the next wall.`
    };
  }
  if (w.stop !== null && spot !== null) {
    const through = Math.round(sign * (w.stop - spot) * 10) / 10;
    if (through >= HARD_STOP_PTS) {
      return { state: 'STOP_HIT', message: `Spot ${Math.round(spot)} is ${Math.round(through)} pts through your ${w.stop} stop. Exit now; don't wait for the bar to close.` };
    }
    if (through > 0) {
      return { state: 'STOP_TOUCHED', message: `Spot ${Math.round(spot)} is through your ${w.stop} stop. If this 1-min bar closes here, it's a STOP HIT: have the exit ready.` };
    }
  }
  if (w.at && w.entry !== null && spot !== null && now - w.at >= TIME_CHECK_MIN * 60_000) {
    const pts = Math.round(sign * (spot - w.entry));
    if (pts < TIME_CHECK_PROGRESS) {
      return {
        state: 'TIME_CHECK',
        message: `${Math.floor((now - w.at) / 60_000)} min in and ${pts >= 0 ? '+' : ''}${pts} pts. Your winners moved within 10 min; a trade still waiting is a hope trade. Exit?`
      };
    }
  }
  return { state: 'OK', message: '' };
}

export interface DayRecordTrade { date: string; net: number | null; gross: number | null }

export interface DayLock { locked: boolean; tradesToday: number; netToday: number | null; reason: string }

/** Closed after a losing trade today, or a stop hit today. */
export function dayLock(today: string, record: DayRecordTrade[] | null, stopHitToday: boolean): DayLock {
  const mine = (record ?? []).filter(t => t.date === today);
  const money = mine.map(t => t.net ?? t.gross).filter((x): x is number => x !== null);
  const netToday = money.length ? Math.round(money.reduce((a, b) => a + b, 0)) : null;
  const lost = money.some(x => x < 0);
  if (lost || stopHitToday) {
    const amount = netToday !== null && netToday < 0 ? `down ₹${Math.abs(netToday).toLocaleString('en-IN')}` : 'a stop was hit';
    return {
      locked: true,
      tradesToday: mine.length,
      netToday,
      reason: `Day closed: ${amount}. No recovery trade; the money comes back on a fresh day. See you tomorrow.`
    };
  }
  return { locked: false, tradesToday: mine.length, netToday, reason: '' };
}
