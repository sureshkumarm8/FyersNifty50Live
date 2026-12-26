# Pre-trade routine: two scenarios at 09:20, one side at 09:25

Watch the first 5 minutes, write **both** a bullish and a bearish scenario, then at 09:25 pick **one side or none**. Scenarios are preparation, not signals. **Never enter on a scenario alone.**

## Decision: does a two-sided plan help or confuse?

**Decision: it helps, but only if it is time-boxed and collapses to one side (or none) at 09:25.** Holding both sides open after 09:25 is where the confusion comes in.

### Why it helps (from my own journal)
| day | what I had in my head | what the tape said by 09:25 | result |
|---|---|---|---|
| 2 Dec | LONG off 25650 "on a red day, **but**…" | gap-down, 25800 and 25700 floors failed, lower highs, SHORT confirmed 09:24 | −₹2,300 and a revenge trade |
| 3 Dec | LONG on a "25750 floor breakout" | breadth 38/4 → 14/34, SHORT off 25800 confirmed 09:20 | −₹2,172 |
| 4 Dec | pre-market said LONG, chased the bounce | 25600 floor FAILED 09:18, breadth 10/38 at 09:22, bounce only just starting | −₹2,087, then a 2nd trade |

All three losses were **one-sided stories**: I only had the bullish picture ready, so the bearish evidence showed up as a "but" to argue with instead of a scenario I'd already written down. If the bear case is on paper at 09:20, then "breadth flipped, floor failed" reads as *"bear scenario is playing out"*, not *"my trade needs hope"*.

### Where it would confuse, and the guard for each
| risk | guard |
|---|---|
| Flipping sides on every 10-point move | Both sides live **only 09:20–09:25**. After 09:25 there's one side or NONE until 09:45 |
| Treating a scenario as an entry signal | Every scenario has a **"what confirms it"** line. Entry needs the app's CONFIRMED setup + my entry checks, same as now |
| Too much to read in 5 minutes | Fixed template, numbers only, max 3 lines per side. If I can't fill it in 5 min → NONE |
| Taking the other side after a loss "because I had a plan for it" | The 1-trade-per-day and DAY CLOSED rules still win. The second scenario is not a second trade |
| A mixed 09:25 read pushing me to pick anyway | **NONE is a valid answer.** Mixed = wait for 09:30 (rule from 1 Dec: 09:30 is a guide, not a gate) |

Sample is small (9 logged trades, 25 Nov → 4 Dec). Review after 15 more trades: did the 09:25 side match the confirmed setups I took, and did NONE days stop the chasing?

---

## Step 1 — 09:15–09:20: watch only
No orders. Note the numbers for the template:
- Open, 5-min high, 5-min low
- Nearest floor (biggest put wall below) and ceiling (biggest call wall above), with OI in lakh
- Which walls the app already marked FAILED or holding
- Breadth (up / down) at 09:15 and 09:20
- Pre-market call from the app (GO / WAIT, LONG / SHORT / NEUTRAL)

## Step 2 — 09:20: write both scenarios (template)

Copy into that day's `my-trades.md` under **Market context**:

```markdown
### 09:20 scenarios (unconfirmed, NOT entries)
Open ____ · 5-min high ____ · low ____ · breadth 09:15 __/__ → 09:20 __/__
Floor ____ (__ L puts, holding/FAILED) · Ceiling ____ (__ L calls, holding/FAILED)
Pre-market: ________

BULL: if price ____ (holds floor ____ / breaks ceiling ____)
  - confirms when: app LONG CONFIRMED at ____ · breadth turns > __ up · put writers adding at ____
  - invalid if: 1-min close below ____
  - room to target: ____ → ____ (__ pts, next wall ____)

BEAR: if price ____ (fails floor ____ / rejects ceiling ____)
  - confirms when: app SHORT CONFIRMED at ____ · breadth turns > __ down · call writers adding at ____
  - invalid if: 1-min close above ____
  - room to target: ____ → ____ (__ pts, next wall ____)

Which one am I hoping for? ____  (name it, then ignore it at 09:25)
```

Rules for the template:
- Numbers, not opinions. "Holds 25700" not "looks strong".
- Both sides get the same detail. If I can only fill one side, the market's picture is unclear to me → leaning to NONE.
- The "hoping for" line is there to catch bias, the same way "but" does.

## Step 3 — 09:25: single-side bias check

> The Android app's **Decision** screen runs this routine (the PRE-TRADE ROUTINE card, under today's decision): the range, both scenarios frozen at 09:20, the 09:25, 09:30 and 09:45 scores, the hope chips, and Manual's Plan the trade warns when the chosen side goes against the bias. Live days log `ROUTINE` rows to the manual journal; replays don't.

Score what's on screen, not what I expect. One point per line to the side it supports:

| check at 09:25 | BULL point if | BEAR point if |
|---|---|---|
| Price vs 09:15–09:20 range | above the 5-min high | below the 5-min low |
| Walls (latest FAILED mark) | ceiling broken (SHORT wall failed) | floor broken (LONG wall failed) |
| Breadth | ≥ 60% of stocks up | ≥ 60% of stocks down |
| Writers (last 10 min) | puts at the floor added ≥ 5 L, more than calls at the ceiling | calls at the ceiling added ≥ 5 L, more than puts at the floor |
| App setup machine | last CONFIRMED setup was LONG | last CONFIRMED setup was SHORT |

**Pick:**
- **4–5 points one side, 0–1 the other → that side.** Write it down: `09:25 bias: BEAR (4/1)`.
- **Anything else → NONE.** Wait for 09:30, rescore once. Still mixed → stand aside until a confirmed setup lines up with a clear score, or skip the day.
- Price inside the 5-min range scores nothing on that line. That's fine: it pushes toward NONE.

**After the pick:**
- The other scenario is closed until 09:45. A confirmed setup on the **other** side before 09:45 is a skip, not a flip.
- At 09:45, rescore once. Only a 4–5 point score the other way changes the side.
- If my feeling score is 3+ or I hear "but" against the chosen side → skip, same as the existing rule.

## Step 4 — entry (unchanged rules)
The bias only tells me **which side I'm allowed to take**. An entry still needs all of:
1. The app's **CONFIRMED** setup on the bias side (not a scenario, not a bounce already 50+ pts in).
2. Stop written as a number before entry, ticket logged in the app ("I took this trade") so the STOP HIT alarm, 15-minute check and DAY CLOSED lock run.
3. Feelings score ≤ 2.
4. 1 trade per day. After a loss, the day is over.

## Daily log line
Add to the rules scorecard in `my-trades.md`:

| rule | kept? |
|---|---|
| both scenarios written by 09:20 | |
| 09:25 bias recorded (side + score) | |
| trade on the bias side only (or no trade on NONE) | |
