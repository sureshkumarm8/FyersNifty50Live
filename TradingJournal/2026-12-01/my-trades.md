# My trades — 2026-12-01 (Tue)

## Market context
- Pre-market (08:41): **NEUTRAL · STAND ASIDE, no trade today**.
- Open about 26,033, then a fast drop to **25,955** (09:20–09:24), close to the 25950 put wall (OI 69.9 L puts at the open).
- 09:25–09:27: a bounce back to 26,000, the **26000 call wall** (103.7 L calls, the biggest call wall nearby).
- Engines: Sniper (PAPER) bought the **26250 PE** (bearish) at 09:26:40 @ 288.65 and was stopped out at 09:27:39 → **−₹994.50**. Momentum was running and took no trade.

## Trade 1 — LONG 25750 CE
| field | value |
|---|---|
| Entry | **09:27:20** BUY NIFTY 1st w DEC **25750 CE**, 65 qty, **NRML** @ **₹271.90**. Spot about 25,993–26,006, roughly 50 pts up from the 25,955 low and right at the 26000 call wall |
| Path (ticks) | 26,006 (09:27:44) → 25,996 (09:28:18) → 26,008 → 26,017 → **26,021** (09:29:50) → 26,051 (09:30:22) |
| Worst point | spot about 25,996 (09:28:18), 10 pts below entry. Premium low: ? |
| Exit | **09:30:18** SELL @ **₹318.50** (+17.1%). Spot was between 26,021 and 26,051 (ticks every ~30 s) |
| Result | +₹46.60 × 65 = gross ₹3,029.00 − charges ₹95.39 (the app's figure; check it against the contract note) = **net +₹2,933.61** |
| Held | 2 min 58 s |
| Stop planned before entry? | **Yes: 25,950 spot**, the floor the Nifty50AI app had shown for a good while (about 50 pts of risk). It was typed as 26,050 in the app by mistake |
| After the exit | spot ran on to **26,073** (09:31:57), then gave it all back to 26,025 by 09:35 |

### Emotions (from the app)
- **Before:** 1 (very calm) · **At worst:** 1 · **After:** 1. "Used right opportunity."
- Setup / reason for the entry: the wall strategy, but played as a **trend breakout** this time instead of a support bounce or resistance fade. The 25950 floor was identified correctly, and price broke 26000. The app data confirmed the break and Sensibull showed more buyers. The market had been very strong on the upside on 30 Nov.
- Exit driver: **PLAN + trail.** "Our target reached, but 26000 spot was going very strong. I utilised the quick rise trend and exited at the peak when it immediately came down, because we were well above our target."
- Tick check: spot was about 26,021 at 09:29:50 and about 26,051 at 09:30:22, so your 09:30:18 exit came during the rise. Spot made one more push to **26,073** (09:31:57), then fell to 26,025 by 09:35. The premium path isn't recorded, so the premium peak itself is unknown.

### Review
- **What went right:** a short hold (3 min) and a fast +17%. The exit came about 1 minute before the 26,073 high, and spot was back at 26,025 within 5 minutes. A good exit.
- **Watch:**
  - A deliberate **breakout through the 26000 call wall**: a new variant of the wall strategy, so it has no track record yet. Keep tagging it as "breakout" so it can be compared with the bounce and fade trades. Unlike 26 Nov, there was a floor (25950) and a written stop.
  - It went against the pre-market STAND-ASIDE call. Today the live data overruled it, correctly.
  - The stop was mistyped in the app (26,050 instead of 25,950). Check the stop field before saving.
  - NRML again (accepted, closed within 15 min).
  - Sniper read it the opposite way (PE) and lost ₹994. Your read was the right one today.

### Lesson
"Once the market opens I read the first 10 mins, and usually I wait a few more mins to enter properly around 09:30. Sometimes the setup is available immediately after 09:25, and today I entered then. We should not wait till 09:30 or after, or we might miss the opportunity. It's rare, because usually more participants come in at 09:30."
- Rule tweak: **09:30 is a guide, not a gate.** If the setup is confirmed (floor held, break confirmed, buyers dominant) after 09:25, take it. Otherwise wait for 09:30 as usual.
- To check: how often a confirmed setup shows up between 09:25 and 09:30. Today is the first logged case.

### Rules scorecard
| rule | kept? |
|---|---|
| 1 trade per day | ✅ |
| enter near a wall, after confirmation | ✅ breakout variant: floor 25950 held, entry on the 26000 break, confirmed by the app and Sensibull buyers |
| stop written before entry | ✅ 25,950 (mistyped as 26,050 in the app) |
| ~30-pt target | ✅ reached; trailed and exited on the first dip, well above target |
| MIS product | ⚠ NRML (accepted) |

Spot is from the app's ticks and minute snapshots (`~/TradingJournal/2026-12-01/ticks.jsonl`, `state.jsonl`); the trade record is from `manual.jsonl`.
