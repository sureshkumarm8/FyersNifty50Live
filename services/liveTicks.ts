/**
 * LIVE TICKS - every price update of the day, for the Manual tab's wall machine.
 *
 * `historyLog` keeps ONE row per minute (mergeSnapshots/minuteKey in App.tsx), which is
 * right for the momentum guard but wrong for 1-minute bars: a bar built from one reading
 * has no real high, low or close, so a dip through a wall inside the minute is invisible.
 * Replay of 2026-12-04 (30 s ticks): the per-minute bars showed "LONG CONFIRMED @25600"
 * at 09:16 while the real ticks showed the 25600 floor FAILED at 09:17.
 *
 * So the app also keeps every successful beat here, seeded on load from the server's
 * own tick record (GET /api/ops/ticks), and the wall machine reads these instead.
 *
 * Pure module: no React, no I/O.
 */

export interface LiveTick {
  /** epoch ms of the reading */
  t: number;
  spot: number;
  /** "strike:putL/callL;..." OI ladder at that reading, if the option chain came with it */
  oiLadder: string | null;
}

/** Hard cap: a full session at 5 s is ~4,500 ticks. */
export const MAX_LIVE_TICKS = 6000;

const valid = (x: any): x is LiveTick =>
  !!x && Number.isFinite(x.t) && x.t > 0 && Number.isFinite(x.spot) && x.spot > 0;

/** Union by timestamp, oldest first. `preferred` wins a collision; a missing ladder never overwrites one. */
export function mergeTicks(preferred: LiveTick[], incoming: LiveTick[], max = MAX_LIVE_TICKS): LiveTick[] {
  const byT = new Map<number, LiveTick>();
  for (const x of incoming) if (valid(x)) byT.set(x.t, { t: x.t, spot: x.spot, oiLadder: x.oiLadder ?? null });
  for (const x of preferred) {
    if (!valid(x)) continue;
    const prev = byT.get(x.t);
    byT.set(x.t, { t: x.t, spot: x.spot, oiLadder: x.oiLadder ?? prev?.oiLadder ?? null });
  }
  const out = Array.from(byT.values()).sort((a, b) => a.t - b.t);
  return out.length > max ? out.slice(out.length - max) : out;
}

/**
 * The tick series the wall machine should run on, oldest first: the per-minute history
 * rows (always present, survive a reload via IndexedDB) plus every live tick on top.
 */
export function ticksForSetup(
  historyNewestFirst: { timestamp?: number; niftyLtp: number; oiLadder?: string | null }[],
  live: LiveTick[] | undefined,
  keep: (t: number) => boolean = () => true
): LiveTick[] {
  const fromHistory: LiveTick[] = [];
  for (const s of historyNewestFirst) {
    if (typeof s?.timestamp === 'number' && s.niftyLtp > 0 && keep(s.timestamp)) {
      fromHistory.push({ t: s.timestamp, spot: s.niftyLtp, oiLadder: s.oiLadder ?? null });
    }
  }
  const liveToday = (live ?? []).filter(x => valid(x) && keep(x.t));
  return mergeTicks(liveToday, fromHistory, Number.MAX_SAFE_INTEGER);
}

/** Median gap in seconds between the last n ticks (null with fewer than 2). */
export function tickCadenceSec(ticks: LiveTick[], n = 7): number | null {
  const recent = ticks.slice(-n);
  const gaps = recent.slice(1).map((x, i) => (x.t - recent[i].t) / 1000).sort((a, b) => a - b);
  return gaps.length ? Math.round(gaps[Math.floor(gaps.length / 2)]) : null;
}
