# Device sync protocol v1 (Mac ⇄ Android via Vercel)

_Owner: written 2026-12-25 as the single contract both sides implement. Change it here first._

## Goal
Each device works **fully on its own** (own Paytm feed, own engine, own alarms). When both are online
they **share facts** so they show the same day:
- the same **today's GO** (first GO of the day, whichever device saw it first),
- the same **logged trade** (open / closed), from either device,
- each other's **presence** (live / offline since …),
- the Mac's **reports** (Mac-only features) readable on the phone,
- the phone's **ticks** uploaded at the end of the day for the Mac's research archive.

Nothing in this protocol can place, modify or cancel an order. No Paytm token ever travels through it.

## Transport
`{BASE}/api/ops-remote?action=<action>` on the Vercel deployment (`BASE = https://fyers-nifty50-live.vercel.app`),
handled by `api/_opsRemote.js` (routed via `vercel.json` → `api/get-redis-data?ops=1`; the project is at
the 12-function Hobby limit, so **no new files under `api/` except `_`-prefixed helpers**).
Every request carries header `x-ops-key: <OPS_PUSH_KEY>`; the server compares it in constant time
(existing `sameKey`). Missing env → 503, wrong key → 401. JSON bodies. Responses always JSON with
`success: boolean`.

Storage: Upstash Redis (`redis` client already passed to `handleOpsRemote`). Keep per-request command
count small (free tier). Max request body we accept: **900 KB** (Upstash value limit 1 MB).

`day` everywhere = IST calendar date `YYYY-MM-DD` of the event time.

## Actions

### 1. Event log (append-only, one list per day)
Redis key `ops:events:<day>` — a LIST of JSON strings, `EXPIRE 3 days` (set on every push).

`POST ?action=event` body `{ "event": Event }` → validate → `RPUSH` → reply `{ success, seq }` where
`seq` = the new list length (1-based position of this event).

`GET ?action=events&day=<day>&since=<n>` → `LRANGE ops:events:<day> n -1` → reply
`{ success, events: Event[], next: n + events.length }`. `since` defaults to 0. A device keeps `next`
and asks `since=next` the next time (per day; reset to 0 on a new day).

```ts
type Device = 'mac' | 'phone';
interface Event {
  id: string;          // unique: `${at}-${device}-${4 random base36 chars}`
  v: 1;                // protocol version
  day: string;         // IST date of `at`; server rejects if it does not match `at`
  at: number;          // epoch ms (sender's exchange-synced clock)
  device: Device;
  deviceId: string;    // stable per install (phone: random UUID saved once; mac: 'mac-' + hostname)
  type: 'GO' | 'TRADE_OPEN' | 'TRADE_CLOSE' | 'JOURNAL_TRADE'; // JOURNAL_TRADE: v1.1
  data: GoData | TradeOpenData | TradeCloseData;
}
interface GoData { side: 'LONG'|'SHORT'; wall: number; entry: number; stop: number; target: number; barAt: number }
interface TradeOpenData { side: 'LONG'|'SHORT'; entry: number|null; stop: number|null; target: number|null; loggedAt: number }
interface TradeCloseData { loggedAt: number; closedAt: number }
```
Server validation (reject 400): `v === 1`, known `type`, `device ∈ {mac, phone}`, `id`/`deviceId`
non-empty strings ≤ 80 chars, `at` finite, `day` matches IST date of `at`, `data` an object with the
fields above of the right types (numbers finite; `side` LONG|SHORT). Body ≤ 4 KB for events.

### 2. Presence
`POST ?action=presence` body
`{ device, deviceId, at, feed: { live: boolean, lastTickAt: number|null, ticks: number }, decision: { state: string, title: string } | null, app: string }`
→ `SET ops:presence:<device> <json> EX 300` → `{ success }`.
`GET ?action=presence` → `{ success, mac: Presence|null, phone: Presence|null, serverNow }`.
A device is **live** when `serverNow - presence.at ≤ 90 000` and `feed.live`.

### 3. Reports (Mac-only features, read on the phone)
`POST ?action=report` body `{ name, day, at, contentType: 'text/markdown'|'application/json', body: string }`
with `name ∈ { 'premarket', 'eod', 'journal' }`, `body` ≤ 200 KB → `SET ops:report:<name> <json> EX 7 days`.
`GET ?action=report&name=<name>` → `{ success, report: {name, day, at, contentType, body} | null }`.

### 4. Phone ticks (end of day)
`POST ?action=ticks` body `{ day, device: 'phone', encoding: 'gzip-base64', count: number, body: string }`
(`body` = base64 of gzip of the JSONL, same fields as `~/TradingJournal/<day>/ticks.jsonl`:
`{t, spot, oiLadder, open?, adv?, dec?}` one per line), `body` ≤ 900 KB → `SET ops:ticks:phone:<day> <json> EX 7 days`.
`GET ?action=ticks&day=<day>` → `{ success, ticks: {day, device, encoding, count, body} | null }`.

### v1.1 — `JOURNAL_TRADE` (2026-12-25)
A journal trade saved on the phone (Kite executed lines + the review form). `data` has the fields of
the Mac's own `manual.jsonl` TRADE row: `instrument, strike, optionType, view (LONG|SHORT|null),
product, qty, entryTime, exitTime (HH:MM:SS), entryPrice, exitPrice, gross, heldSec, excursion
{spotIn, spotOut, mfe, mae, samples}, charges, stop, feelings {before, worst, after (1–5|null), words},
setupType, setup, confirmed, exitDriver, exitNote, rules [{rule, ok, note}], lesson, row` (row = the
scalping-journal markdown line, ≤ 2000 chars). The server validates and keeps only these keys; the
event body stays ≤ 4 KB.
The Mac writes it once (per entry time) as `{event:'TRADE', ...data, source:'phone'}` in
`manual.jsonl`, so its trade history (`manualRecord`) and the `journal` report include it. The phone
ignores JOURNAL_TRADE events from other devices (the Mac's trades reach it through the report).

### v1.2 — the autonomous agent (2026-12-25)
- **Devices:** `device ∈ { 'mac', 'phone', 'iphone' }` for events and presence. `GET ?action=presence`
  also returns `iphone`. The Android app keeps `phone`.
- **Ticks:** `POST ?action=ticks` accepts `device: 'phone' | 'iphone'` → `ops:ticks:<device>:<day>`;
  `GET ?action=ticks&day=<day>&device=<phone|iphone>` (default `phone`). The Mac writes `ticks-<device>.jsonl`.
- **`GO_SKIP` event:** the trader tapped **Skip** on today's GO. `data = { side, barAt, reason: string ≤ 200 | null }`
  (`barAt` = the GO's bar time, so it pairs with the GO event). The Mac writes `{event:'SKIP', side, barAt,
  reason, source}` once per `barAt` to `manual.jsonl`; a skip counts as discipline kept.
- **New report names:** `brief`, `go`, `review`, `health`, `paper` (same POST/GET as section 3).
  - `brief` (Mac, ~08:55): `application/json` `{ day, at, lines: string[3], facts: object, worded: 'model'|'fallback' }`.
  - `go` (Mac, within ~30 s of the first GO): `application/json` `{ day, at, barAt, side, why: string, killers: string[], facts: object, worded }`.
  - `review` (Mac, ~15:40): `application/json` `{ day, at, text: string, rulesKept: string[], rulesBroken: string[], paper: object|null, you: object|null, facts: object, worded }`.
  - `health` (Mac, weekly, Saturday): `application/json` `{ day, at, hygiene: [{day, issue}], replay: { days, firstGo: {n, wins, pts} }, drift: { last10: {n, wins, pts}, alarm: boolean, text }, suggestions: string[] }`.
  - `paper` (Mac, ~15:40): `application/json` `{ day, at, sessions: [{ day, go: {side, barAt, entry, stop, target} | null, result: 'TARGET'|'STOP'|'TIME'|'OPEN'|null, pts: number|null, you: 'ENTERED'|'SKIPPED'|'NONE' }] }` (newest first, ≤ 60).
  Every number in a model-worded text must appear in that report's `facts`; otherwise the deterministic
  fallback text is used (`worded: 'fallback'`). No report contains advice to change parameters except
  `health.suggestions`, which are text only and are never applied automatically.

## Merge rules (identical on both devices)
Apply events in `seq` order; ignore events whose `deviceId` is your own; ignore an `id` already applied
(keep a per-day seen set). All rules are idempotent.

1. **GO** — adopt when you have no GO today, **or** the incoming `barAt` is **earlier** than yours
   (today's GO = the first one of the day). Equal `barAt` → keep yours. Adopting means: today's GO :=
   `makeFirstGo({side, wall, entry, stop, target}, barAt)` exactly as `services/dayDecision.ts`
   (validUntil = barAt + 60 s + 3 min, chaseLimit = entry ± 20, timeExitAt = barAt + 60 s + 60 min), the
   PAPER shadow is re-derived from that GO, and **if `now ≤ validUntil` and no GO alarm/push was raised
   today, raise it now** (so a device that missed the GO in its own data still rings).
   After adopting/detecting a GO yourself, **post** a `GO` event (once per day per device).
2. **TRADE_OPEN** — if you have no ticket today, or yours has a different (older) `loggedAt`, adopt it
   as today's ticket (side/entry/stop/target/loggedAt). Same `loggedAt` → no-op.
   Logging a trade locally ("I entered" on the phone; a TICKET row on the Mac's Manual tab) **posts**
   `TRADE_OPEN`.
3. **TRADE_CLOSE** — close the ticket whose `loggedAt` matches. Closing locally posts `TRADE_CLOSE`.

The Mac is the journal of record: a phone `TRADE_OPEN` becomes a `TICKET` row in
`~/TradingJournal/<day>/manual.jsonl` with `source: 'phone'`; a phone `TRADE_CLOSE` becomes a
`TICKET_CLOSED` row `{ ticketAt: loggedAt, closedAt, source: 'phone' }` (the co-pilot treats it as
closing that ticket). Never write fake `TRADE` rows (those carry broker fills).

## Cadence and cost
- Phone: every watcher loop (30 s) during the session: `presence` POST + `events` GET; immediately POST
  its own events. Plus a `presence` GET every 2 min for the UI.
- Mac: same, from the co-pilot clock (30 s) while the app tab feeds it.
- Reports: on change (premarket), after 15:40 (eod), once a day (journal).
- Ticks: phone once after 15:36 on a trading day.
≈ 2 × 780 + small ≈ 2 k Redis commands/day.

## Failure behaviour
Sync is best-effort: any error is logged (no secrets) and retried on the next loop; it never blocks the
watcher, the decision or an alarm. Without `OPS_PUSH_KEY` configured the device simply runs alone.
