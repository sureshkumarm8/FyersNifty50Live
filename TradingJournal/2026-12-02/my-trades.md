# My trades — 2026-12-02 (Wed)

## Market context
- Pre-market: GO · NEUTRAL. The AI review said **WAIT** (09:11–09:28), then **STAND ASIDE** at 10:02. As the open fell, the support list shrank to just **25600**.
- **Gap-down trend day:** 25,800 at 09:15 → 25,694 (09:18) → lower highs (25,705 at 09:25) → 25,654 (09:31) → 25,600 by 10:13.
- App setup machine (from `copilot.jsonl`): 25800 floor failed 09:16 → 25700 floor failed 09:21 → **SHORT off the 25700 ceiling confirmed at 09:24 and 09:27** (targets 25,648 / 25,656, both reached by 09:31) → **LONG off the 25650 floor confirmed at 09:33:21** (entry ~25,664.6, stop 25,645, target 25,694.6, room 35). Its PAPER shadow took that long and was **stopped at 09:51 for −19.6 pts**.
- *Correction:* an earlier version of this file said no 25650 setup was logged and that the entry had no confirmation. That came from `manual.jsonl` alone, which missed these events. Your entry came **2 seconds after the app's confirmation**.
- OI at entry (09:33, lakh, puts / calls): 25600 41.2 / 16.4 · **25650 29.8 / 16.6** · 25700 62.5 / **64.0** · 25800 35.4 / 51.6. The 25650 put wall was the smallest nearby. 25700 was a contested wall with calls slightly heavier: your target sat right on it.
- Engines: none traded before 10:49 (Momentum PAPER then bought a 25550 PE, the other way).

## Trade 1 — LONG 25600 CE (8th w DEC)
| field | value |
|---|---|
| Entry | **09:33:23** BUY NIFTY 8th w DEC **25600 CE**, 65 qty, **NRML** @ **₹260.90**. Spot about 25,661 |
| Before entry | low **25,653.8** at 09:31:23 (4 pts above the wall), a higher low, then a close at 25,665 through the 25,660 break level: the app's **CONFIRMED LONG off 25650** at 09:33:21. Your "25650 breakout" = this confirmation |
| Plan | stop **25,640** (21 pts) · target **25,700** (+39 pts, at the 25700 wall) |
| Best | **25,680.75** (09:38:34), +20 pts, halfway to target |
| Stop breached | **09:55:20**: 25,638. After that, spot never got back above 25,640 (best 25,637 at 10:00) |
| Exit | **10:11:28** SELL @ **₹226.80** (−13.1%). Spot about 25,615: **16 min after the stop broke and about 25 pts beyond it** |
| Result | −₹34.10 × 65 = gross **−₹2,216.50** − charges ₹83.64 (from the app) = **net −₹2,300.14** |
| Held | 38 min 5 s |
| After the exit | low 25,598.85 (10:13), then a bounce to 25,632 by 10:19 |

Spot is from `~/TradingJournal/2026-12-02/ticks.jsonl` (about every 30 s).

### In your words (Manual tab)
- **Setup:** "Bounce off floor: waited till 9:30, 25650 claimed as support wall, on 25650 breakout I entered, to catch till 25700."
- **Exit:** "StopLoss hit." (No exit-driver chip was picked.) Then: "Near to StopLoss, but not hit. The 25600 wall could bounce and momentum would have gone to my target."
- **Lesson:** "Overall setup is RED, but at the support wall it broke out, so I entered to capture the move to the resistance wall."
- **Feelings:** before 3 (tense) · worst 4 (anxious) · after 2 (calm).
- Waited for confirmation? not answered.

### Review
- **The stop was written down, but it was taken late.** 25,640 broke at 09:55 and price kept falling, yet the exit came at 10:11, about 25 pts lower. Respecting the stop at 09:55 would have kept the loss much smaller; the premium at 09:55 isn't recorded, so the exact ₹ is unknown. In those 16 minutes, in your words: *"Near to StopLoss, but not hit. The 25600 wall could bounce and momentum would have gone to my target. This is what I thought."*
  - The ticks show spot **closed below 25,640 from 09:55:20 onwards** (25,638 → 25,630 → 25,618 by 10:02), so the stop had been hit by the number. If you were watching a different screen (Sensibull, the option chart, or a premium level), note which one, because that would explain "not hit".
  - In practice the stop had **moved from 25,640 to the 25600 wall in your head**. That is the classic hope exit (the same pattern as 26 Nov, which happened to work).
  - What happened next: the 25600 wall held only briefly (low 25,598.85 at 10:13, bounce to 25,632 at 10:19), then broke to **25,550 by 10:51**. Spot **never reached 25,700** for the rest of the morning (25,598 at 11:09). Holding longer would have made the loss bigger.
- **Exit driver: GREED (hope)**, i.e. held past the plan. **Confirmed by you:** "Yes, in my mind I was hoping for a bounce at the support." You did get out before the 25600 wall broke.
- **Rule from this trade:** the stop is the spot number written before entry. If you want room for the next wall, put the stop beyond that wall before entering. Never move it mid-trade.
- **Against the trend.** You named it yourself: the day was RED, the 25700 floor had already failed at 09:21, and the AI review said WAIT. A long CE here needed a real turn: a higher low **and** a close back above something.
- **The entry trigger was valid** (the app's confirmation, 2 s before your buy). What was against it: the wall itself was the weakest nearby (29.8 L puts against 41 L at 25600), the confirmation was a single 1-min close with only 35 pts of room, and in the 5 min before entry call writers added 25 L above price while put writers added 3 L below.
- **What went right:** one trade, a stop written as a number, a sensible R:R (21 risk / 39 reward), and you stopped at one trade after the loss.

### Rules scorecard
| rule | kept? |
|---|---|
| 1 trade per day | ✅ |
| stop written before entry | ✅ 25,640 |
| stop honoured | ❌ broke at 09:55; held hoping the 25600 wall would bounce; exited 10:11 (~25 pts late) |
| enter after confirmation | ✅ the app's 09:33:21 CONFIRMED LONG off 25650 (2 s before entry) |
| trade with the day's trend | ❌ CE on a gap-down trend day |
| MIS product | ⚠ NRML (accepted) |

## Trade 2 — LONG 25600 CE again (8th w DEC) · ⚠ second trade of the day
| field | value |
|---|---|
| Entry | **12:46:18** BUY NIFTY 8th w DEC **25600 CE**, 65 qty, **NRML** @ **₹245.65**. Spot about 25,617–25,623 |
| Before entry | The 25600 floor failed at 11:48 and 25550 at 12:03. Then the bounce: LONG off 25550 confirmed five times (12:12–12:34), and **LONG off 25600 confirmed at 12:40 and at 12:46** (25,618), the same minute as your buy |
| OI at entry (12:46, puts / calls, L) | 25550 38.0 / 17.4 · **25600 72.7 / 68.9** (contested) · 25650 25.2 / 41.0 · **25700 64.5 / 102.3** (biggest call wall). Breadth 16 up / 32 down |
| Best | **25,655.55** (13:19:40), about +35 pts. Spot first reached 25,650 at **13:18:05**, so a ~30-pt target would have filled around 13:18 |
| Worst | **25,584.8** (14:08:25), about −35 pts |
| The 25600 wall afterwards | **failed 5 times** (13:43, 14:04, 14:25, 14:59, 15:06), re-confirming in between: price chopped around 25600 for 2 hours |
| Exit | **15:07:36** SELL @ **₹215.85** (−12.1%). Spot about 25,596, just after the 15:06 failure |
| Result | −₹29.80 × 65 = gross **−₹1,937.00** − charges ? = net **?** |
| Held | 2 h 21 min |
| Premium vs spot | spot fell only about 24 pts but the premium lost ₹29.80: about 2.3 hours of time decay on top of the move |
| Stop / target / setup / feelings | ? (no ticket logged, not yet saved in the Manual tab) |

### In your words
- **Why:** "I felt it rebounding; the past 30 minutes of data showed the same. Hoping to recover today's loss, I entered."
- **During:** "At one point it eased a little, but later it was gone."

### Review
- **Motive: recovering the morning loss.** This is the trade the 1-per-day rule exists to prevent. The read ("rebounding") had some support: 25550 → 25600 bounce, LONG confirmed at 12:46. But the reason to take it was the loss, not the setup.
- **No written stop or target**, so there was nothing to act on when spot reached 25,650 at 13:18 (+35) or fell to 25,585 at 14:08 (−35). The trade was held for 2 h 21 min on hope that the loss would come back.
- Same shape as trade 1: **hope replaced the plan**, this time for the whole trade, not just the stop.

### Still open
- Stop and target: ? (none written?)
- Feelings (1–5): before ? · at the worst ? · after ?
- Charges: ?

### Day total
| trade | gross | net |
|---|---|---|
| 1 · 09:33 | −₹2,216.50 | −₹2,300.14 |
| 2 · 12:46 | −₹1,937.00 | ? (charges not given) |
| **day** | **−₹4,153.50** | ? |
