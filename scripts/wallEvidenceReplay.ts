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
import fs from 'node:fs';
import { loadReplayDays, analyzeReplay, aligned } from './lib/wallReplay.ts';

// --- CLI output (byte-identical to before) ---
const days = loadReplayDays();
const rows = analyzeReplay(days);
const R = rows;
const stat = (rs: any[]) => { const n = rs.length; if (!n) return 'n=0'; const w = rs.filter(r => r.result === 'TARGET').length; const pts = rs.reduce((s, r) => s + r.pts, 0); return `n=${n} target ${Math.round(100 * w / n)}% pts ${Math.round(pts)} avg ${(pts / n).toFixed(1)}`; };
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
