/**
 * WALL HISTORY - one row per completed 1-minute bar: the bar, the floor and ceiling in
 * force, where each side's setup stood after that bar, and the events it produced.
 * Feeds the Manual tab's "Wall confirmations" chart. Pure module: no React, no I/O.
 */
import type { Bar, SetupEvent, SetupState, Stage, WallsAt } from './wallSetup';

export interface WallHistoryRow {
  t: number;
  o: number; h: number; l: number; c: number;
  /** ticks that made the bar; 1 means a single reading (no real high/low) */
  n: number;
  floor: number | null;
  ceiling: number | null;
  floorOIChangePct: number | null;
  ceilingOIChangePct: number | null;
  /** stage after this bar; a bar that CONFIRMED or FAILED shows that, even if the machine reset to IDLE */
  long: Stage;
  short: Stage;
  events: SetupEvent[];
  /**
   * The panel's verdict on each confirmation this bar produced, read at the moment it
   * confirmed: allowed = GO, otherwise blocked (AVOID) with the blockers. Lets the chart
   * tell a confirmation the panel took apart from one it blocked (2026-12-14: two LONGs
   * against a falling day were drawn the same as a GO).
   */
  verdicts?: Partial<Record<'LONG' | 'SHORT', { allowed: boolean; why: string }>>;
}

/** Stage to show for one side after a bar: the bar's own terminal event wins over the reset IDLE. */
export function shownStage(after: Stage, events: SetupEvent[], side: 'LONG' | 'SHORT'): Stage {
  const mine = events.filter(e => e.side === side);
  if (mine.some(e => e.stage === 'FAILED')) return 'FAILED';
  if (mine.some(e => e.stage === 'CONFIRMED')) return 'CONFIRMED';
  return after;
}

export function historyRow(bar: Bar, walls: WallsAt, state: SetupState, events: SetupEvent[]): WallHistoryRow {
  return {
    t: bar.t, o: bar.o, h: bar.h, l: bar.l, c: bar.c, n: bar.n ?? 1,
    floor: walls.floor ?? null,
    ceiling: walls.ceiling ?? null,
    floorOIChangePct: walls.floorOIChangePct ?? null,
    ceilingOIChangePct: walls.ceilingOIChangePct ?? null,
    long: shownStage(state.long.stage, events, 'LONG'),
    short: shownStage(state.short.stage, events, 'SHORT'),
    events
  };
}

/** Rows inside the last `minutes` (all when null), oldest first. */
export function windowRows(rows: WallHistoryRow[], minutes: number | null): WallHistoryRow[] {
  if (minutes === null || !rows.length) return rows;
  const from = rows[rows.length - 1].t - (minutes - 1) * 60_000;
  return rows.filter(r => r.t >= from);
}

/** Price range for the chart: bars, plus a wall when it sits within `reach` pts of them. */
export function yDomain(rows: WallHistoryRow[], reach = 60, pad = 6): [number, number] | null {
  if (!rows.length) return null;
  let lo = Math.min(...rows.map(r => r.l)), hi = Math.max(...rows.map(r => r.h));
  const loBars = lo, hiBars = hi;
  for (const r of rows) {
    for (const w of [r.floor, r.ceiling]) {
      if (w === null) continue;
      if (w < lo && loBars - w <= reach) lo = w;
      if (w > hi && w - hiBars <= reach) hi = w;
    }
  }
  return [lo - pad, hi + pad];
}
