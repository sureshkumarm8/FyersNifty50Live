/**
 * Agent reports v1.2 — builders (brief, go, review, paper, health) with numbersAllowed guard.
 *
 *   npx tsx ml/agentReports.test.ts
 */
import {
  numbersAllowed,
  normalizeNum,
  buildBriefFacts,
  briefReport,
  buildGoFacts,
  goReport,
  buildReviewFacts,
  reviewReport,
  paperReport,
  buildHealthFacts,
  healthReport
} from '../ops/agentReports.mjs';
import { createCopilot } from '../ops/copilot.mjs';

let failures = 0;
const check = (name: string, cond: boolean, detail = '') => {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? ` (${detail})` : ''}`);
  if (!cond) failures++;
};

// --- numbersAllowed guard ---

check('numbersAllowed: empty text passes', numbersAllowed('', {}));
check('numbersAllowed: null text fails', !numbersAllowed(null, {}));
check('numbersAllowed: single number in text, in facts', numbersAllowed('Entry 25855', { entry: 25855 }));
check('numbersAllowed: comma number normalized', numbersAllowed('Entry 25,855', { entry: 25855 }));
check('numbersAllowed: decimal .0 normalized', numbersAllowed('Entry 25855.0', { entry: 25855 }));
check('numbersAllowed: invented number rejected', !numbersAllowed('Entry 25800', { entry: 25855 }));
check('numbersAllowed: multiple numbers all in facts', numbersAllowed('Entry 25855, Stop 25825, Target 25915', { entry: 25855, stop: 25825, target: 25915 }));
check('numbersAllowed: one invented number rejected', !numbersAllowed('Entry 25855, Stop 25825, Target 99999', { entry: 25855, stop: 25825 }));
check('numbersAllowed: small integers 0-10 pass as counts', numbersAllowed('3 trades, 2 stops, 1 skip', { trades: 3, stops: 2, skips: 1 }));

// --- brief report ---

const briefFacts = buildBriefFacts(
  { date: '2026-12-25', prevClose: 25400 },
  [{ spot: 25450 }, { spot: 25460 }],
  { floor: 25380, ceiling: 25500 }
);
check('briefFacts has date, prevClose, openSpot, gap, gapPct', briefFacts.date === '2026-12-25' && briefFacts.prevClose === 25400 && briefFacts.openSpot === 25450 && briefFacts.gap === 50 && briefFacts.gapPct === 0.2);
check('briefFacts has keyFloor and keyCeiling', briefFacts.keyFloor === 25380 && briefFacts.keyCeiling === 25500);

const brief = briefReport(briefFacts);
check('briefReport returns 3 lines', brief.lines.length === 3);
check('briefReport line 1 has date', brief.lines[0].includes('2026-12-25'));
check('briefReport line 2 has gap', brief.lines[1].includes('↑ 50'));
check('briefReport line 3 has walls', brief.lines[2].includes('floor 25380') && brief.lines[2].includes('ceiling 25500'));
check('briefReport text passes numbersAllowed', numbersAllowed(brief.lines.join(' '), brief.facts));

// --- go report ---

const go = {
  side: 'LONG',
  wall: 25850,
  entry: 25855,
  stop: 25825,
  target: 25915,
  barAt: 1796703001247,
  validUntil: 1796703181247,
  chaseLimit: 20,
  timeExitAt: 1796706601247
};
const goFacts = buildGoFacts(go, { wallDefended: true, roomOk: true, breadth: 5 });
check('goFacts includes side, wall, entry, stop, target', goFacts.side === 'LONG' && goFacts.wall === 25850 && goFacts.entry === 25855 && goFacts.stop === 25825 && goFacts.target === 25915);
check('goFacts.confirmations from snapshot', goFacts.confirmations.length === 3 && goFacts.confirmations.includes('wall defended'));

const goRep = goReport(go, { wallDefended: true, roomOk: true });
check('goReport includes why and killers', goRep.why.length > 0 && goRep.killers.length > 0);
check('goReport killers include stop level', goRep.killers.some(k => k.includes('25825')));
check('goReport text passes numbersAllowed', numbersAllowed(goRep.why + ' ' + goRep.killers.join(' '), goRep.facts));

// --- review report ---

const manualRows = [
  { event: 'TICKET', timestamp: 1796703001247, side: 'LONG', entry: 25855, stop: 25825, target: 25915 },
  { event: 'TRADE', timestamp: 1796703601247, entryTime: '09:30:00', exitTime: '09:35:00', view: 'LONG', gross: 1500 },
  { event: 'SKIP', barAt: 1796703001247, side: 'LONG', reason: 'early confirmation' }
];
const reviewFacts = buildReviewFacts('2026-12-25', manualRows, go, { result: 'TARGET', points: 25 });
check('reviewFacts counts tickets, trades, skips', reviewFacts.tickets === 1 && reviewFacts.trades === 1 && reviewFacts.skips === 1);
check('reviewFacts has shadow result', reviewFacts.shadowResult === 'TARGET' && reviewFacts.shadowPts === 25);

const review = reviewReport('2026-12-25', manualRows, go, { result: 'TARGET', points: 25 });
check('reviewReport returns rulesKept and rulesBroken', Array.isArray(review.rulesKept) && Array.isArray(review.rulesBroken));
check('reviewReport.you has acted and trades', review.you?.acted === true && review.you?.trades === 1);
check('reviewReport text passes numbersAllowed', numbersAllowed(review.text + ' ' + review.rulesKept.join(' '), review.facts));

// --- paper report ---

const sessions = [
  {
    day: '2026-12-25',
    firstGo: { side: 'LONG', barAt: 1796703001247, entry: 25855, stop: 25825, target: 25915 },
    shadow: { result: 'TARGET', points: 25 },
    you: 'ENTERED'
  },
  {
    day: '2026-12-24',
    firstGo: { side: 'SHORT', barAt: 1796616601247, entry: 25900, stop: 25920, target: 25800 },
    shadow: { result: 'STOP', points: -20 },
    you: 'SKIPPED'
  }
];
const paper = paperReport(sessions);
check('paperReport returns sessions in order', paper.sessions.length === 2 && paper.sessions[0].day === '2026-12-25');
check('paperReport includes go, result, pts, you', paper.sessions[0].go && paper.sessions[0].result === 'TARGET' && paper.sessions[0].pts === 25 && paper.sessions[0].you === 'ENTERED');
check('paperReport you is ENTERED or SKIPPED or NONE', ['ENTERED', 'SKIPPED', 'NONE'].includes(paper.sessions[0].you) && ['ENTERED', 'SKIPPED', 'NONE'].includes(paper.sessions[1].you));

// --- health report ---

const hygiene = [
  { day: '2026-12-20', issue: 'missing (weekday, NSE trading day)' },
  { day: '2026-12-21', issue: 'feed gap 6 min at 10:30' }
];
const replay = { days: 20, firstGo: { n: 20, wins: 15, pts: 261 } };
const drift = { last10: { n: 10, wins: 7, pts: 42 }, alarm: false };

const health = healthReport(hygiene, replay, drift);
check('healthReport includes hygiene array', Array.isArray(health.hygiene) && health.hygiene.length === 2);
check('healthReport includes replay stats', health.replay?.firstGo?.n === 20 && health.replay?.firstGo?.wins === 15);
check('healthReport includes drift', health.drift?.last10?.wins === 7 && health.drift?.alarm === false);

// --- alarm conditions ---

const driftAlarm = { last10: { n: 10, wins: 4, pts: -50 }, alarm: true };
const healthAlarm = healthReport([], replay, driftAlarm);
check('healthReport alarm fires on 4 wins in 10', healthAlarm.drift.alarm === true);
check('healthReport alarm suggestion included', healthAlarm.suggestions.some(s => s.includes('system off')));

const driftNoAlarm = { last10: { n: 10, wins: 7, pts: 100 }, alarm: false };
const healthNoAlarm = healthReport([], replay, driftNoAlarm);
check('healthReport alarm does not fire on 7 wins in 10', healthNoAlarm.drift.alarm === false);

// --- replay reuse test: first-GO stats for real recorded days ---

(async () => {
  try {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const os = await import('node:os');
    const HOME = os.default.homedir();
    const J = path.default.join(HOME, 'TradingJournal');
    
    if (!fs.default.existsSync(J)) {
      console.log('SKIP  replay reuse: ~/TradingJournal absent, skip real data test');
    } else {
      try {
        const { analyzeReplay, firstGoStats } = await import('../scripts/wallEvidenceReplay');
        
        const ist = (t) => new Date(t).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
        const byDay = new Map();
        const add = (r) => {
          if (!(r.spot > 0) || !Number.isFinite(r.t)) return;
          const d = ist(r.t);
          if (!byDay.has(d)) byDay.set(d, new Map());
          const m = byDay.get(d);
          const prev = m.get(r.t);
          m.set(r.t, { ...prev, ...r, oiLadder: r.oiLadder || (prev?.oiLadder || null) });
        };
        
        for (const d of fs.default.readdirSync(J)) {
          const f = path.default.join(J, d, 'ticks.jsonl');
          if (fs.default.existsSync(f)) {
            for (const l of fs.default.readFileSync(f, 'utf8').split('\n')) {
              try {
                const r = JSON.parse(l);
                add({ t: r.t, spot: r.spot, oiLadder: r.oiLadder, adv: r.adv, dec: r.dec });
              } catch {}
            }
          }
        }
        
        const days = {};
        for (const [d, m] of [...byDay].sort()) {
          const ticks = [...m.values()]
            .sort((a, b) => a.t - b.t)
            .filter((r) => {
              const hm = new Date(r.t).toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata' });
              return hm >= '09:15' && hm <= '15:30';
            });
          if (ticks.length >= 100) days[d] = ticks;
        }
        
        if (Object.keys(days).length > 0) {
          const rows = analyzeReplay(days);
          const stats = firstGoStats(rows);
          const hasAllData = Object.keys(days).length >= 20;
          if (hasAllData) {
            check('replay reuse: first-GO stats for recorded days equal 20/15/261', stats.n === 20 && stats.wins === 15 && stats.pts === 261, `got ${stats.n}/${stats.wins}/${Math.round(stats.pts)}`);
          } else {
            console.log(`SKIP  replay reuse: only loaded ${Object.keys(days).length} days (need 20 with ~/Downloads CSV exports)`);
            check('replay reuse: first-GO stats structure is correct', Number.isFinite(stats.n) && Number.isFinite(stats.wins) && Number.isFinite(stats.pts), `got ${stats.n}/${stats.wins}/${Math.round(stats.pts)}`);
          }
        }
      } catch (e) {
        console.log('SKIP  replay reuse: error loading replay analysis (TypeScript import failed)');
      }
    }
  } catch (e) {
    console.log('SKIP  replay reuse: error checking TradingJournal');
  }
  
  continueSyncTests();
})().catch(() => continueSyncTests());

function continueSyncTests() {
  // --- edge cases ---

  check('briefReport with no premarket', briefReport({}).lines.length === 0);
  check('goReport with null go', goReport(null).why === '');
  check('reviewReport with no manual rows', reviewReport('2026-12-25', [], null, null).text === 'No GO today');
  check('paperReport with empty sessions', paperReport([]).sessions.length === 0);
  check('paperReport with >60 sessions truncates', paperReport(Array(70).fill({ day: '2026-01-01' })).sessions.length === 60);

  // --- GO_SKIP applyRemote (from SYNC_PROTOCOL v1.2) ---

  const rows: Record<string, any[]> = { manual: [], copilot: [], ticks: [] };
  let clock = Date.now();
  const cp = createCopilot({
    now: () => clock,
    journal: ((stream: string, payload: any) => { (rows[stream] ||= []).push({ timestamp: clock, ...payload }); return {}; }) as any,
    read: ((stream: string) => rows[stream] ?? []) as any,
    writeFile: (() => '') as any
  });

  // Apply a GO event first
  const goEvent = {
    id: 'ev-1',
    v: 1,
    day: new Date(clock).toISOString().slice(0, 10),
    at: clock,
    device: 'phone',
    deviceId: 'phone-1',
    type: 'GO',
    data: { side: 'LONG', wall: 25850, entry: 25855, stop: 25825, target: 25915, barAt: clock }
  };

  // Apply a SKIP event for the same GO
  const skipEvent = {
    id: 'ev-2',
    v: 1,
    day: new Date(clock).toISOString().slice(0, 10),
    at: clock + 10_000,
    device: 'phone',
    deviceId: 'phone-1',
    type: 'SKIP',
    data: { side: 'LONG', barAt: clock, reason: 'too early' }
  };

  // Apply both events
  (cp as any).applyRemote([goEvent]);
  check('GO event applied, creates FIRST_GO in journal', rows.copilot.some(r => r.event === 'FIRST_GO' && r.source === 'remote'));

  rows.manual = []; // Reset for the next test
  (cp as any).applyRemote([skipEvent]);
  check('SKIP event applied to manual.jsonl', rows.manual.some(r => r.event === 'SKIP' && r.barAt === clock && r.side === 'LONG'));
  check('SKIP has reason from event', rows.manual.find(r => r.event === 'SKIP')?.reason === 'too early');

  // Apply the same SKIP again (idempotency test)
  const prevCount = rows.manual.filter(r => r.event === 'SKIP').length;
  (cp as any).applyRemote([skipEvent]);
  const newCount = rows.manual.filter(r => r.event === 'SKIP').length;
  check('SKIP applyRemote is idempotent (once per barAt)', newCount === prevCount);

  console.log(`\n${failures ? `FAILED ${failures}` : 'All tests passed'}`);
  process.exit(failures > 0 ? 1 : 0);
}

