/**
 * OI per strike now vs. a window ago, the way Sensibull's "Show OI change" draws it.
 *
 * The ladder is a snapshot about once a minute (12-17 journal: one new ladder
 * every ~60 s), so "last 1 min" compares against the newest ladder at least one
 * minute older than the current one. "day" compares against the first ladder of
 * the session (from 09:15); after a late start that is the first one the app saw,
 * and the window label says so.
 */
import { parseOiLadder } from './oiWalls';

export type OiWindow = '1m' | '5m' | '15m' | '30m' | 'day';
export const OI_WINDOWS: { id: OiWindow; label: string; ms: number | null }[] = [
  { id: '1m', label: '1 min', ms: 60_000 },
  { id: '5m', label: '5 min', ms: 5 * 60_000 },
  { id: '15m', label: '15 min', ms: 15 * 60_000 },
  { id: '30m', label: '30 min', ms: 30 * 60_000 },
  { id: 'day', label: 'day', ms: null }
];

export interface OiChangeRow { strike: number; putOI: number; callOI: number; putThen: number | null; callThen: number | null }
export interface OiChange {
  rows: OiChangeRow[];
  /** time of the ladder compared against; null when there is none old enough */
  thenT: number | null;
  nowT: number | null;
}

const istMin = (t: number) => {
  const [h, m] = new Date(t).toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour12: false }).split(':').map(Number);
  return h * 60 + m;
};

export function oiChange(ticks: { t: number; oiLadder: string | null }[], window: OiWindow, now = Date.now()): OiChange {
  const lad = ticks.filter(t => t.oiLadder && t.t <= now);
  const cur = lad[lad.length - 1];
  if (!cur) return { rows: [], thenT: null, nowT: null };
  const ms = OI_WINDOWS.find(w => w.id === window)?.ms ?? null;
  let base: { t: number; oiLadder: string | null } | undefined;
  if (ms === null) base = lad.find(t => istMin(t.t) >= 9 * 60 + 15);
  else for (let i = lad.length - 1; i >= 0; i--) if (lad[i].t <= cur.t - ms) { base = lad[i]; break; }
  if (base && base.t >= cur.t) base = undefined;
  const then = new Map(parseOiLadder(base?.oiLadder ?? null).map(r => [r.strike, r]));
  const rows = parseOiLadder(cur.oiLadder).map(r => {
    const b = then.get(r.strike);
    return { ...r, putThen: b ? b.putOI : null, callThen: b ? b.callOI : null };
  });
  return { rows, thenT: base?.t ?? null, nowT: cur.t };
}
