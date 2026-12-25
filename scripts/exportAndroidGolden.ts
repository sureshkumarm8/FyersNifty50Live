/**
 * GOLDEN DATA FOR THE ANDROID ENGINE (2026-12-25).
 *
 * The Android watcher (android-app/, Kotlin) re-implements services/wallSetup.ts,
 * services/oiWalls.ts, services/dayDecision.ts and the co-pilot's integration
 * (ops/copilot.mjs). This script runs the real co-pilot over recorded days and writes,
 * per day, the inputs and everything the Kotlin engine must reproduce exactly:
 *   golden/<day>.ticks.jsonl.gz   inputs: {t, spot, oiLadder, open, adv, dec}
 *   golden/<day>.expected.json    setup events (+ plans), today's GO, shadow outcome,
 *                                 and the decision-state timeline (clock = tick.t + 3 s)
 *
 *   npx tsx scripts/exportAndroidGolden.ts [day ...]     (default: every December day with ticks)
 *
 * Re-run whenever the TypeScript rules change, then `./gradlew test` in android-app/.
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { createCopilot } from '../ops/copilot.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'android-app/app/src/test/resources/golden');
const J = path.join(os.homedir(), 'TradingJournal');
fs.mkdirSync(OUT, { recursive: true });

const days = process.argv.slice(2).length
  ? process.argv.slice(2)
  : fs.readdirSync(J).filter(d => /^2026-12-\d\d$/.test(d) && fs.existsSync(path.join(J, d, 'ticks.jsonl'))).sort();

const index: any[] = [];
for (const day of days) {
  const raw = fs.readFileSync(path.join(J, day, 'ticks.jsonl'), 'utf8').split('\n').filter(Boolean)
    .map(l => { try { return JSON.parse(l); } catch { return null; } })
    .filter((r: any) => r && Number.isFinite(r.t) && r.spot > 0)
    .sort((a: any, b: any) => a.t - b.t);
  const inputs = raw.map((r: any) => ({ t: r.t, spot: r.spot, oiLadder: r.oiLadder ?? null, open: Number(r.open) > 0 ? Number(r.open) : null, adv: Number.isFinite(r.adv) ? r.adv : null, dec: Number.isFinite(r.dec) ? r.dec : null }));

  const rows: Record<string, any[]> = { manual: [], copilot: [], ticks: [], premarket: [] };
  let clock = inputs[0].t;
  const cp = createCopilot({
    now: () => clock,
    journal: ((s: string, p: any) => { (rows[s] ||= []).push({ timestamp: clock, ...p }); }) as any,
    read: ((s: string) => (s === 'ticks' ? [] : rows[s] ?? [])) as any,
    writeFile: (() => '') as any
  });
  const timeline: { at: number; state: string; title: string }[] = [];
  for (const t of inputs) {
    clock = t.t + 3_000;
    cp.onState({ market: { spot: t.spot, quoteAt: t.t, oiLadder: t.oiLadder, dayOpen: t.open ?? undefined, quoteAgeSec: 3, pulse: { adv: t.adv, dec: t.dec } } });
    const d = cp.decision();
    const last = timeline[timeline.length - 1];
    if (!last || last.state !== d.state || last.title !== d.title) timeline.push({ at: clock, state: d.state, title: d.title });
  }
  const st = cp.status();
  const events = rows.copilot.filter(r => r.event === 'SETUP').map(r => ({
    t: r.barAt, side: r.side, stage: r.stage, wall: r.wall, spot: r.spot,
    plan: r.plan ? { entry: r.plan.entry, stop: r.plan.stop, target: r.plan.target, room: r.plan.room, roomOk: r.plan.roomOk, targetCapped: r.plan.targetCapped, stopCapped: r.plan.stopCapped, wallDefended: r.plan.wallDefended } : null
  }));
  const expected = {
    day, ticks: inputs.length,
    events,
    firstGo: st.decision.go ? { side: st.decision.go.side, wall: st.decision.go.wall, entry: st.decision.go.entry, stop: st.decision.go.stop, target: st.decision.go.target, barAt: st.decision.go.barAt } : null,
    shadow: st.shadow ? { result: st.shadow.result ?? null, points: st.shadow.points ?? null, exitT: st.shadow.exitT ?? null } : null,
    timeline
  };
  fs.writeFileSync(path.join(OUT, `${day}.ticks.jsonl.gz`), zlib.gzipSync(inputs.map(x => JSON.stringify(x)).join('\n') + '\n', { level: 9 }));
  fs.writeFileSync(path.join(OUT, `${day}.expected.json`), JSON.stringify(expected, null, 1));
  const g = expected.firstGo;
  index.push(day);
  console.log(`${day}: ${inputs.length} ticks, ${events.length} events, GO ${g ? `${g.side} ${g.wall} ${new Date(g.barAt).toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata' })}` : 'none'}, shadow ${expected.shadow?.result ?? '-'} ${expected.shadow?.points ?? ''}`);
}
fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(index));
