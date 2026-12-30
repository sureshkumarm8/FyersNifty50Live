# My trades — 2026-12-28 (Mon)

## Market context
- Pre-market: GO · zone 25200–25300 · Nifty 25,281 (pre-open).
- Open about **25,281**, then down all morning. Between 09:30 and 10:16 spot stayed between **25,165 and 25,241**, below the open the whole time.
- **25200 floor:** the app logged LONG CONFIRMED at 09:36:14, 09:38:16, 09:44:24 and 09:53:04, then marked it **FAILED at 09:56** (close 25,194). **None of these became a panel GO.**
- **The day's FIRST GO came at 10:02:10: SHORT off the 25200 ceiling** (entry 25,174.7 · stop 25,204.7 · target 25,155 · valid until 10:05 · chase limit 25,154.7).
- The Momentum engine never passed its gate in this window (LONG blocked for choppy price, price alignment and breadth).
- **The app logged no ticket today** (no TICKET in `manual.jsonl`).

## Trade 1 — LONG 25100 CE (DEC, NRML) · wall confirmation, no panel GO
| field | value |
|---|---|
| Entry | **09:35:37** BUY NIFTY DEC **25100 CE**, 65 qty, **NRML** @ **₹197.00**. Spot about 25,206–25,215 |
| Your plan | **stop 25,190 · target 25,250** (about +40 pts from ~25,210) |
| Signal | LONG off the 25200 floor. The confirming bar closed at 09:35 (25,215 through 25,203), and the app logged it at 09:36:14, about 37 s after you entered. App plan: stop 25,195 · target 25,245 |
| Worst before exit | 25,180.5 (09:40:22), about −30 pts: **below your 25,190 stop** at 09:39:54–09:40:22, about 4 min into the trade, then recovered |
| Best | **25,240.85** (09:45:56), about +31 pts = **~77% of your target** (9 pts short of 25,250) |
| Wall failed | 09:56:08 (close 25,194, below the 25,195 stop) |
| Exit | **10:01:35** SELL @ **₹156.55** (−20.5%). Spot about 25,175–25,182: about 10–15 pts beyond your 25,190 stop, 5½ min after the wall failed |
| Result | −₹40.45 × 65 = gross **−₹2,629.25** · charges ? · net ? |
| Held | 25 min 58 s |

## Trade 2 — LONG 25350 PE (DEC, NRML) · panel FIRST GO SHORT · ⚠ second trade
| field | value |
|---|---|
| Rejected first | **10:03:53** BUY **25450 PE** @ ₹252.85, **REJECTED** (reason ?) |
| Entry | **10:04:19** BUY NIFTY DEC **25350 PE**, 65 qty, **NRML** @ **₹162.90**. Spot about 25,177, **2 min 9 s after the GO**, inside its window (valid until 10:05) |
| Best | **25,165.4** (10:06:20), about +12 pts of the 22 to target 25,155 (~53% on the 30-s data; you saw 70–80%, so the 1-min low was probably lower between samples) |
| Exit | **10:15:04** SELL @ **₹140.90** (−13.5%). Spot about 25,195–25,217, while the 10:15 bar was breaking the 25,204.7 stop |
| Result | −₹22.00 × 65 = gross **−₹1,430.00** · charges ? · net ? |
| Held | 10 min 45 s |
| App's paper shadow | same GO: entry 25,174.7 → **STOP** at 25,204.7 on the 10:15 bar, **−30 pts** |

Spot is from `~/TradingJournal/2026-12-28/ticks.jsonl` and `state.jsonl` (about every 30 s).

**Day:** gross **−₹4,059.25** · charges **₹141.37** (Zerodha, both trades; brokerage ₹80) · net **−₹4,200.62**

Charges are for the day; the per-trade split is not known, so the trade tables keep net ?.

### In your words
- Trade 1: "went with Long confirmations from the wall confirmations but no panel confirmation"
- Trade 2: "went with Panel GO"
- Trade 1 plan: stop 25,190 · target 25,250.
- Why the second trade: "first one I went without panel GO, second one let's try a panel GO trade".
- "Both the trades are not immediate stop loss, both went 70–80% of the target."
- Exit reasons: ?
- Feelings (before / worst / after): ?
- Lesson: "**Monday mornings are always confusing.** Today was the first time we tried the new GO notification on mobile. We didn't analyse the market much and didn't watch along. I came to the screen at **09:27**."

### Rules scorecard
| rule | trade 1 | trade 2 |
|---|---|---|
| pre-market analysis / on screen before 09:15 | ❌ arrived 09:27 | ❌ |
| stop + target written before entry | ✅ 25,190 / 25,250 | ✅ (the GO: 25,204.7 / 25,155) |
| 1 trade per day | ✅ | ❌ (2 min after trade 1's exit) |
| ticket logged in the app (stop alarm + day lock) | ❌ | ❌ |
| panel GO | ❌ wall CONFIRMED only, never a GO | ✅ FIRST GO |
| with the day | ❌ LONG on a day below its open | ✅ SHORT |
| act within 3 min of the GO | n/a | ✅ 2 min 9 s |
| stop honoured | ❌ 25,190 broke at 09:40 and again before 10:01; out ~10–15 pts beyond | ✅ out as the stop broke (same as the app's shadow) |
| MIS product | ❌ NRML | ❌ NRML |
