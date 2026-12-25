# Build: Nifty50Ops Android app — an independent watcher for my trading plan

_Written 2026-12-25. Base commit: `eab18d7` (Today's Decision + phone push via the PWA)._

## My problem
I trade Nifty options manually, with one setup: a wall-confirmation trade off the option-chain OI walls. My plan:
- only the FIRST GO signal of the day
- act within 3 minutes
- one trade a day
- target +30 pts, stop at the wall ±5, exit after 60 minutes if neither is hit

Over 20 recorded sessions the first GO hit target 15 times (+261 pts). When I don't follow the plan, I lose.

What goes wrong in practice:
- **At the office** I can't watch the screen. The GO comes between 09:21 and 09:41 on 15 of 20 days, and I miss it.
- **Working from home** I rush in without a GO, against the day's direction. My losing days 12-02, 12-03 and 12-04 were all trades the system did not give.
- **Entering late kills the edge**: on time +261, 2 min late +219, 5 min late +88, 10+ min late not worth taking.

Today the app runs on my Mac: a browser tab fetches Paytm data, and a local Node server runs the wall machine. Commit `eab18d7` added a "Today's Decision" banner and Web Push to my PWA (https://fyers-nifty50-live.vercel.app). But it still needs the Mac awake with the tab open, and the PWA can't run in the background on a phone.

**Goal:** a native Android app that watches the market itself in the background (no Mac, no cloud), runs the exact same rules, and wakes me with an alarm-style alert when today's GO comes. It shows one clear decision whenever I open it.

## Hard rules (do not break)
1. **The app never places, modifies or cancels an order.** No broker order APIs at all. Real trades are placed by me in the Paytm Money app. (See `ml/opsNoOrders.test.ts` for the spirit of this rule.)
2. **The Paytm OTP is typed only by me.** Never read SMS, never auto-fill the OTP, never automate the login.
3. **Paytm only**, no Fyers login.
4. **Don't change the trading rules or thresholds.** Reuse the existing pure modules as they are. If something looks wrong, report it; don't tune it.
5. Sideloaded APK for my own phone. No Play Store.

## Reuse these (pure TypeScript, no React, no I/O)
- `services/wallSetup.ts`: the wall-setup state machine (`initialSetupState`, `stepWallSetup`, `toMinuteBars`, `toFiveMinuteBars`, `scorePlan`, plan with entry/stop/target)
- `services/oiWalls.ts`: `parseOiLadder`, `wallContext` (floor/ceiling + OI change %)
- `services/dayDecision.ts`: the GO rule (`goBlockers`), `makeFirstGo`, `decide()` → states CLOSED / PRE / NO_DATA / WAITING / GO / MISSED / IN_TRADE / DONE / NO_TRADE; constants: 3-min window, 20-pt chase limit, 60-min time exit, window 09:20–14:45
- `ops/copilot.mjs`: **the reference integration**. Copy how it builds ticks, 1-min bars, walls (`wallsAt`, 20 ladder snapshots), the day-rule input (`goInput`: official day open, adv/dec at bar end, completed 5-min closes, defended %), first GO, shadow outcome, and the watched-trade alerts. The Android watcher should do the same thing, driven by its own fetch loop.
- `scripts/wallEvidenceReplay.ts`: the replay the rules were tested on
- Paytm fetch reference: `api/cron-fetch.js` (live quotes for the 50 stocks + weekly options; option list discovery and cache), `api/paytm-generate.js` (token flow), `server.js` (quote proxy; the token header is `x-jwt-token`)

## Recommended stack
React Native (bare, or an Expo dev build), so the TS modules above run unchanged in JS. Use Notifee (or equivalent) for:
- a **foreground service** (type dataSync) that keeps the JS loop running with the screen off
- an **alarm-category notification channel** with a **full-screen intent** for GO
- If you pick another approach (e.g. Kotlin + a shared JS engine), say why first.

Tooling already on the Mac: Android SDK (`~/Library/Android/sdk`), `adb`, JDK 17 and 21.

## What the app must do
### Morning
- "Log in to Paytm": open the Paytm Money OAuth/login page; I type the OTP; capture the day token; store it encrypted on the device (Android Keystore).
- "Start watching" (or start automatically at 09:10 if logged in): starts the foreground service with a persistent notification, e.g. "Watching · WAIT · Nifty 25,412 · 10:02".
- Pre-flight check before 09:15: token valid, current weekly expiry and option list loaded, first quote received. Show the problems plainly.

### Watching (09:14–15:30 IST, trading days only; NSE holidays as in `ops/time.mjs`)
- Every 30 s: fetch Nifty spot, the 50 stocks (for adv/dec breadth) and the option chain around ATM (enough strikes for the OI ladder in the same format as `oiLadder`: `strike:callOI/putOI;...` in lakh). Keep the day's ticks in local storage, so the app survives restarts and rebuilds the day the way `copilot.resetDay` does.
- On each completed 1-min bar: walls → `stepWallSetup` → on CONFIRMED, check `goBlockers`. The first one with no blockers is today's GO (`makeFirstGo`). Never take a second GO that day.
- Always compute `decide()` and show it on the home screen and in the ongoing notification.

### Alerts (same events as `ops/copilot.mjs`)
- **System live** (~09:14, first good tick with an OI ladder). If I don't get this, I skip the day.
- **GO**: alarm sound + vibration + full-screen page over the lock screen showing side, wall, entry, stop, target, "enter only if Nifty ≤/≥ X (entry ± 20)", and a countdown to `validUntil`.
- **GO window closed** (no trade logged): "No trade today."
- **Feed stopped**: no tick for 2 min before a GO, or token expired / 401.
- **My trade**: I tap "I entered" on the GO page (side, entry, stop, target prefilled and editable) → alarms for stop hit, target reached, trail hit, and 60-min time exit. Then "I'm out" → DONE. A trade logged without a GO is shown as OFF PLAN.

### Screens
1. **Home**: one big decision card (state, title, lines, countdown), Nifty price and data age, watcher on/off.
2. **GO** (full screen): the levels, the countdown, buttons "I entered" / "Skip".
3. **Today**: a timeline of setup events, walls, today's GO and its outcome (for the record).
4. **Settings**: login, start/stop watching, battery-optimisation shortcut, test alarm, upload settings.

### Data back to the Mac (so my research continues)
- At the end of the day (or on demand), upload the day's ticks (same JSON fields as `~/TradingJournal/<date>/ticks.jsonl`: `t, spot, oiLadder, open, adv, dec`) plus the GO and my trade. Simplest: POST to my Vercel deployment, protected by a key, stored in Upstash (see `api/_opsRemote.js` for the existing key-protected pattern; the project is at the 12-function Vercel Hobby limit, so route through an existing function); or share a file. Propose the simplest safe option.

## Reliability requirements
- Survives screen off, Doze, and app swipe-away while the foreground service runs. Restarts after reboot if the day is still open.
- Guides me to set Battery → Unrestricted (my phone may be Samsung / Xiaomi / OnePlus).
- Network drop: retry with backoff; never show a stale decision as live (data older than 90 s → NO_DATA).
- All times IST, whatever the phone's timezone.
- Measure and report battery use for one full session.

## Acceptance tests (must pass before I use it live)
1. **Same GOs as the replay.** Feed the recorded ticks for 2026-12-11 … 2026-12-24 (from `~/TradingJournal/<date>/ticks.jsonl` on my Mac, outside the repo; I'll provide them) through the app's watcher logic. Today's GO must match the Mac co-pilot. Expected first GOs: 12-11 09:41 LONG 25700, 12-14 10:03 SHORT 25900, 12-15 09:25 SHORT 26000, 12-18 09:22 SHORT 25600, 12-21 10:09 SHORT 25600, 12-22 09:29 SHORT 25500, 12-23 09:57 LONG 25400, 12-24 09:56 SHORT 25400. A unit test, not a manual check. (12-17 is left out: the Mac and the replay differ there.)
2. `decide()` states shown correctly for each case in `ml/dayDecision.test.ts`.
3. A GO alarm shows full-screen on a locked phone with the screen off, after 30+ minutes in the background.
4. The watcher keeps fetching for a full session with the screen off (log tick count and largest gap).
5. Pulling the network → "Feed stopped" alert within ~2 min; restoring it → recovers.
6. No code path can send an order (search the code base for order endpoints; add a test like `ml/opsNoOrders.test.ts`).

## Open questions to answer early
1. Does logging into Paytm on the phone log out the Mac's session (same API key)? Test this first.
2. Paytm rate limits for one fetch every 30 s, stocks + options in one or two calls.
3. Does Notifee's full-screen intent work on Android 14+ (USE_FULL_SCREEN_INTENT permission)?

## Delivery in steps (show me each one working before the next)
1. Engine port + replay test (acceptance test 1) + home screen with `decide()` on recorded data.
2. Live Paytm fetch + foreground service + ongoing notification + GO alarm.
3. Login flow, my trade alarms, end-of-day tick upload, battery measurement.

Each step: a debug APK I can install with `adb install`, and a short note on what was tested and what wasn't.
