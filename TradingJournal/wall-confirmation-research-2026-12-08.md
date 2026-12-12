# Wall confirmation research — 2026-12-08

**Question:** what evidence at the moment a floor/ceiling is "confirmed" separates walls that hold from walls that break?

**Data:** every 30 s session with an OI ladder after the option-OI fix: 11-18, 11-19, 11-20, 11-26, 11-27, 12-01, 12-02 (full days) and 12-03, 12-04, 12-08 (mornings). 252 confirmations from the wall-setup machine (09:20–14:45), each walked forward: +30 target (or capped before the next wall) vs stop at wall ∓ 5, 60 min.
Re-run any time: `npx tsx scripts/wallEvidenceReplay.ts`

## What mattered (one factor at a time)

| evidence at confirmation | target hit | pts |
|---|---|---|
| all confirmations | 45% | −842 |
| price on the trade's side of the **open** | **60%** | **+536** |
| … against the open | 33% | −1,377 |
| **breadth** with the trade | 60% | +409 |
| 5-min **trend** with the trade | 56% | +207 |
| writers' **flow** with the trade | 53% | +258 |
| wall defended (writers adding) | 48% | −299 |
| wall NOT defended | 37% | −566 |
| same side failed < 15 min ago | 38% | −756 |
| biggest wall nearby ("dominant") | 46% | −276 — no help |
| price actually tested the wall | 38% | — worse, not better |

The direction of the day mattered far more than the size of the wall.

## The rule (now in the Manual tab)

A confirmation counts only when it is **with the day**: price on the trade's side of the open, breadth not against (by more than 5), the last three 5-min closes not stepping against, and before 11:30. The existing blockers stay (writers pulling out, room under 30, 3+ market checks against, the side's wall failed in the last 15 min).

**Out-of-sample check:** rules were chosen on 11-18..11-27 and then measured, untouched, on 12-01..12-08.

| | first 5 days (chosen on) | last 5 days (never seen) |
|---|---|---|
| all confirmations | 46%, −353 | 44%, −489 |
| with the day | 76%, +387 (n=29) | **80%, +160 (n=15)** |

**One trade a day (first qualifying signal):** 8 of 9 days won, +160 pts. Every first confirmation: 7 of 10, +102.

| day | first qualifying signal | your trade |
|---|---|---|
| 12-02 | 09:26 SHORT @25700 → target | 09:33 LONG → −₹2,300 |
| 12-03 | 09:34 SHORT @25800 → target | 09:26 LONG → −₹2,172 |
| 12-04 | none before 11:30 | two LONGs → −₹1,602 gross |

## Limits — read before trusting it

- **Not foolproof.** 10 sessions, 44 qualifying signals, signals on the same day overlap. The 95% range on the last-5-days win rate is roughly 55–93%.
- The one loss (12-01 09:37 LONG @26000) was −55.6 pts: the entry was far above the wall, so the wall − 5 stop was far away. A maximum-risk check on the ticket would have flagged it; not added yet.
- Earlier work found no edge in the raw wall machine (11-27, 49% win). This filter is what changed the result; it must keep holding as new days are added. Re-run the script weekly and stop trusting it if "with the day" falls toward the 45% baseline.

## Update — evening 2026-12-08 (after today's full session)

Today on the panel: 5 "Confirmed" signals, 2 won, ≈0 pts. Replayed variants over all 10 days (281 confirmations):

| what counts as Confirmed | target | pts |
|---|---|---|
| day rule alone | 75% | +549 |
| + room ≥ 30 | 69% | +382 |
| + side not failed < 15 min | 68% | +210 |
| + writers not pulling out | 74% | +509 |
| + all three (old panel) | 56% | +85 |

Rejected: 30-min direction instead of the open (all day: 52%, 43% on the last 5 days); skipping entries > 15 pts from the wall (no better; the 10–15 pt group is the worst, 38%); stop capped at 20 (mixed between halves).

**Changed:** "room under 30" and "this side failed in the last 15 min" are now warnings on the card, not blockers. Chosen after seeing all the days, so watch it on the next sessions.

## Update — 2026-12-10 (12 sessions, 334 confirmations)

**11:30 cutoff removed.** With no cutoff at all, afternoon confirmations lost (52% profitable, −27 pts, n=27). Now, from 11:30 the last three 5-min closes must step *with* the trade (before 11:30 "not against" is enough). Result: 61 signals, 75% profitable, 67% full target, +647 pts (cutoff version: 54 signals, +596). First half +385, second half +263.

**Exit unchanged, now shown:** target +30 (capped 5 short of the next wall), stop wall ∓ 5, and a time exit 60 min after the confirmation, now shown on the plan. Tested and worse: targets 20 / 25 / 35, exits at 30 / 45 / 90 / 180 min, break-even at +15, trailing 12, half off at +15.

**Mid-day reversals (12-09) not fixed.** "Open OR 60-min move" and "mid of the day's range" variants added losers; the 12-09 reversal longs also had breadth against them. No rule found yet.

## Update — 2026-12-12: 30-pt stop cap

The stop is now the nearer of wall ∓ 5 and 30 pts from the entry (`maxRiskPts` in services/wallSetup.ts). 13 days, 67 confirmed signals: +763 pts (was +745), worst loss −30 (was −56). One trade a day: 11 of 12 days won, +248 pts. Skipping far entries instead was worse (25–35 pts from the wall is the best bucket, 88%). Loosening the after-11:30 trend rule was also tested and is worse (+709); kept.
