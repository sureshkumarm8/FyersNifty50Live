/**
 * Entry gate on the trader's 2026-12-03 trade: LONG 25700 CE at 09:26:56, a breakout
 * above the 25750 floor aimed at 25800, stop 25,725, target 25,790. Lost -₹2,172.
 */
import { entryContext } from '../services/entryContext';
import { entryGate, leanWall, quickPlan } from '../services/entryGate';
import { stopGuard } from '../services/tradeGuard';

let failures = 0;
const check = (name: string, cond: boolean, detail = '') => {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? ` (${detail})` : ''}`);
  if (!cond) failures++;
};
const at = (hms: string) => Date.parse(`2026-12-03T${hms}+05:30`);

const ladAgo = '25500:72.3/17.1;25550:20.4/4.4;25600:52.1/26.6;25650:18.8/21.7;25700:61.2/66.0;25750:13.4/22.1;25800:42.3/65.8;25850:12.4/34.6;25900:18.0/46.1;25950:5.5/19.0;26000:27.5/106.8';
const ladNow = '25500:75.5/16.9;25550:21.9/4.3;25600:58.0/25.8;25650:20.8/20.6;25700:71.7/65.7;25750:22.2/27.6;25800:48.7/70.6;25850:15.3/32.8;25900:19.2/47.6;25950:5.6/19.5;26000:27.5/110.2';
const now = at('09:26:56');
const events = [
  { t: at('09:19:00'), side: 'LONG' as const, stage: 'FAILED', wall: 25800 },
  { t: at('09:20:00'), side: 'SHORT' as const, stage: 'CONFIRMED', wall: 25800 }
];

// --- the wall the trade leans on --------------------------------------------------------
check('LONG from 25,753 with stop 25,725 leans on 25750', leanWall('LONG', 25753, 25725) === 25750);
check('SHORT from 25,785 with stop 25,805 leans on 25800', leanWall('SHORT', 25785, 25805) === 25800);
check('no strike between stop and entry = none', leanWall('LONG', 25740, 25705) === null);

// --- the gate at 09:26:56 -----------------------------------------------------------------
const ctx = entryContext({
  side: 'LONG', now, spot: 25753.3, dayOpen: 25803.65,
  fiveMinBars: [],
  ladderTicks: [{ t: at('09:21:47'), oiLadder: ladAgo }, { t: now, oiLadder: ladNow }],
  supportWall: 25750, events, adv: 14, dec: 34
});
check('context: 3+ against for the LONG', ctx.against >= 3, `${ctx.against} against: ${ctx.checks.map(c => `${c.id}=${c.lean}`).join(', ')}`);
const g = entryGate({ side: 'LONG', now, entry: 25753.3, stop: 25725, target: 25790, context: ctx, ladderNow: ladNow, ladderAgo: ladAgo, events });
const ids = g.items.map(i => i.id);
check('counter-move flagged', ids.includes('counter'));
check('weak wall flagged (25750 22.2 L vs 25700 71.7 L)', ids.includes('weakWall') && /25700/.test(g.items.find(i => i.id === 'weakWall')!.message), g.items.find(i => i.id === 'weakWall')?.message);
check('live SHORT setup flagged', ids.includes('liveSetup') && /SHORT off 25800/.test(g.items.find(i => i.id === 'liveSetup')!.message));
const tw = g.items.find(i => i.id === 'targetWall');
check('target under the growing 25800 ceiling flagged', !!tw && /65.8 → 70.6/.test(tw.message) && /25780/.test(tw.message), tw?.message);
check('a reason is required', g.needsReason);

// the same moment as a SHORT is not a counter-move and has no opposite live setup
const ctxS = entryContext({ side: 'SHORT', now, spot: 25753.3, dayOpen: 25803.65, fiveMinBars: [], ladderTicks: [{ t: at('09:21:47'), oiLadder: ladAgo }, { t: now, oiLadder: ladNow }], supportWall: 25800, events, adv: 14, dec: 34 });
const gS = entryGate({ side: 'SHORT', now, entry: 25753.3, stop: 25805, target: 25722, context: ctxS, ladderNow: ladNow, ladderAgo: ladAgo, events });
check('SHORT at 09:26:56: no reason needed', !gS.needsReason, gS.items.map(i => i.id).join(',') || 'clean');

// a confirmed setup older than 15 min no longer counts
const gOld = entryGate({ side: 'LONG', now: at('09:40:00'), entry: 25753, stop: 25725, target: 25790, context: { ...ctx, against: 0, checks: [] }, ladderNow: ladNow, ladderAgo: ladAgo, events });
check('setup from 20 min ago is not "live"', !gOld.items.some(i => i.id === 'liveSetup'));

// --- quick plan ---------------------------------------------------------------------------
const bars = [{ h: 25752, l: 25726.4 }, { h: 25747, l: 25735 }, { h: 25753, l: 25744 }];
const q = quickPlan('LONG', 25753.3, bars, 25800);
check('quick plan: stop 25,721.4, target 25,790 (yours: 25,725 / 25,790)', !!q && q.stop === 25721.4 && q.target === 25790, JSON.stringify(q));
check('quick plan with no wall ahead = +30', quickPlan('LONG', 25753.3, bars, null)!.target === 25783.3);
check('quick plan never puts the stop on the wrong side', quickPlan('SHORT', 25700, [{ h: 25690, l: 25680 }], 25600) === null);

// --- the stop on 12-03 ---------------------------------------------------------------------
const tr = { side: 'LONG' as const, entry: 25753, stop: 25725, target: 25790, at: at('09:26:56') };
const bar0939 = { t: at('09:39:00'), c: 25733.45 };
check('09:39:34 spot 25,733 above the stop = OK', stopGuard(tr, bar0939, 25733.45, at('09:39:34')).state !== 'STOP_HIT');
const touch = stopGuard(tr, bar0939, 25721, at('09:39:50'));
check('spot 4 pts through = STOP_TOUCHED warning', touch.state === 'STOP_TOUCHED', touch.message);
const hard = stopGuard(tr, bar0939, 25716.1, at('09:40:02'));
check('09:40:02 spot 25,716 (9 through) = STOP HIT before the bar closes', hard.state === 'STOP_HIT' && /don't wait/.test(hard.message), hard.message);

console.log(failures ? `\n${failures} FAILED` : '\nall passed');
process.exit(failures ? 1 : 0);
