# My trades — 2026-12-04 (Fri)

## Market context
- Pre-market: GO · LONG, supports 25600 / 25588 / 25576, resistances 25700 / 25800.
- **Gap-down open:** 25,678 pre-open → **25,603** at 09:15. Low **25,576** at 09:22. The app marked the **25600 floor FAILED at 09:18** (close 25,589).
- **Bounce:** 25,600 at 09:24 → 25,676 at 09:28 (+100 off the low). Breadth swung from 10 up / 38 down (09:22) to 32 / 16 (09:28).
- Then down again to 25,589 (09:44:49): the **25600 floor FAILED a second time at 09:45**, and bounced to 25,643 at 09:47. The app's first **LONG off 25600 CONFIRMED** came at **09:55:04** (entry ~25,627, stop 25,595, target 25,657), after both trades.
- OI: put writers piled into 25600 all morning (45 L at 09:15 → **112 L** at 09:27 → 131 L by 09:40), the biggest floor by far. 25700 was the big ceiling (97 → 112 L calls).
- **The app logged no ticket today** (no TICKET in `manual.jsonl`), so none of the entry checks, the stop alarm or the day lock were running.

## Trade 1 — LONG 25600 CE (8th w DEC)
| field | value |
|---|---|
| Entry | **09:27:09** BUY NIFTY 8th w DEC **25600 CE**, 65 qty, **NRML** @ **₹232.75**. Spot about 25,651 |
| Before entry | the bounce from 25,576 (09:22): 25,602 (09:24) → 25,627 (09:25) → 25,643 (09:26) → 25,651. About **75 pts already run** |
| Plan | stop ? · target ? · setup ? |
| Best | **25,676.45** (09:28:07), +25 pts |
| Exit | **09:37:28** SELL @ **₹200.65** (−13.8%). Spot about 25,611–25,620 |
| Result | −₹32.10 × 65 = gross **−₹2,086.50** · charges ? · net ? |
| Held | 10 min 19 s |

## Trade 2 — LONG 25600 CE again (8th w DEC) · ⚠ second trade, 3 min after the loss
| field | value |
|---|---|
| Entry | **09:40:30** BUY NIFTY 8th w DEC **25600 CE**, 65 qty, **MIS** @ **₹197.75**. Spot about 25,603, on the 25600 floor |
| Worst | **25,589.5** (09:44:49), −14 pts; the app marked the 25600 floor FAILED at 09:45 |
| Best | **25,643.35** (09:47:54), +40 pts |
| Exit | **09:52:45** SELL @ **₹205.20** (+3.8%). Spot about 25,620–25,630 |
| Result | +₹7.45 × 65 = gross **+₹484.25** · charges ? · net ? |
| Held | 12 min 15 s |

Spot is from `~/TradingJournal/2026-12-04/ticks.jsonl` (about every 30 s).

**Day so far:** gross **−₹1,602.25** · charges ? · net ?

### In your words
- Setup, stop, target (both trades): ?
- Exit reasons: ?
- Why the second trade: ?
- Feelings (before / worst / after): ?
- Lesson: ?

### Rules scorecard
| rule | trade 1 | trade 2 |
|---|---|---|
| 1 trade per day | ✅ | ❌ 3 min after a loss |
| ticket logged in the app (stop alarm + day lock) | ❌ | ❌ |
| stop written before entry | ? | ? |
| enter after confirmation | ❌ none (25600 floor had failed at 09:18) | ❌ none (confirmation came 09:55) |
| entry near the wall, not after the run | ❌ 75 pts into the bounce, 51 above 25600 | ✅ at 25600 |
| MIS product | ❌ NRML | ✅ MIS |
