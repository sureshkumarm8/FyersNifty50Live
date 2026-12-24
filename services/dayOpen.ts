/**
 * DAY OPEN - the Nifty open the wall panel measures "with the open" against.
 *
 * The exchange's own open (the index quote's ohlc.open) is the truth. Before 2026-12-17
 * the Manual tab took the first price it had seen at/after 09:15, so when the app was
 * started late (that day: a gap from 09:13 to 09:29) the 09:29 price became "the open"
 * and every alignment check was measured against the wrong level.
 *
 * Order: the official open when the quote carries one; otherwise the first tick at/after
 * 09:15, but only if that tick is from the opening minutes (before OPEN_SEEN_UNTIL_MIN);
 * otherwise null - unknown - which the panel treats as "not with the day" rather than guess.
 * Pure module: no React, no I/O.
 */
const istMin = (t: number) => {
  const [h, m] = new Date(t).toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' }).split(':').map(Number);
  return h * 60 + m;
};
/** A first tick later than this (IST minute) did not see the open. */
export const OPEN_SEEN_UNTIL_MIN = 9 * 60 + 17;

export function resolveDayOpen(official: number | null | undefined, ticks: { t: number; spot: number }[]): number | null {
  if (typeof official === 'number' && Number.isFinite(official) && official > 0) return official;
  const first = ticks.find(t => istMin(t.t) >= 9 * 60 + 15);
  return first && istMin(first.t) < OPEN_SEEN_UNTIL_MIN ? first.spot : null;
}

/** IST yyyy-mm-dd. */
const istDay = (t: number) => new Date(t).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
let remembered: { day: string; open: number } | null = null;

/** Keep today's official open from an index quote (open_price / ohlc.open). */
export function rememberNiftyOpen(open: number | null | undefined, now = Date.now()): void {
  if (typeof open === 'number' && Number.isFinite(open) && open > 0 && istMin(now) >= 9 * 60 + 15) remembered = { day: istDay(now), open };
}

/** Today's official open, if a quote has carried one today. */
export function niftyOpenToday(now = Date.now()): number | null {
  return remembered && remembered.day === istDay(now) ? remembered.open : null;
}
