package com.nifty50ops.watch.engine.manual

import com.nifty50ops.watch.engine.SetupPlan
import com.nifty50ops.watch.engine.Side
import com.nifty50ops.watch.engine.Stage
import com.nifty50ops.watch.engine.WallsAt

/**
 * FROZEN API of the native Manual screen (2026-12-25). Kotlin mirrors of the TypeScript types in
 * services/{wallDecision,entryContext,entryGate,oiChange,manualDecision,tradeTicket,tradeGuard,
 * wallHistory,manualJournal}.ts — same field names (camelCase), same meaning, same nullability.
 * The engine (ManualEngine.kt) must reproduce the TypeScript exactly: see the golden data in
 * app/src/test/resources/golden-manual (scripts/exportManualGolden.ts).
 * Do not change these types without changing the TypeScript and the golden export.
 */

// ---- wallDecision.ts
enum class Verdict { GO, READY, WATCH, AVOID, NONE }
/** id ∈ open|breadth|trend|defended|room|flow|wall|fresh; ok: true for, false against, null unknown */
data class DecisionCheck(val id: String, val label: String, val ok: Boolean?, val detail: String)
data class SideDecision(
    val side: Side, val verdict: Verdict, val headline: String, val sub: String, val stage: Stage,
    val wall: Double?, val distToWall: Double?, val wallOILakh: Double?, val wallOIChangePct: Double?,
    val trigger: Double?, val distToTrigger: Double?, val plan: SetupPlan?, val confirmedAt: Long?,
    val checks: List<DecisionCheck>, val forCount: Int, val againstCount: Int,
    val blockers: List<String>, val warnings: List<String>, val timeExitAt: Long?, val dayAligned: Boolean
)

// ---- entryContext.ts
enum class Lean { FOR, AGAINST, NEUTRAL, UNKNOWN }
/** id ∈ trend|flow|wall|fresh|breadth */
data class ContextCheck(val id: String, val question: String, val lean: Lean, val detail: String)
data class ContextResult(val checks: List<ContextCheck>, val against: Int, val forCount: Int, val summary: String)

/** One side's panel: the decision and the context it was read with. */
data class SidePanel(val context: ContextResult, val decision: SideDecision)

// ---- entryGate.ts
/** id ∈ counter|weakWall|liveSetup|targetWall; severity ∈ REASON|WARN */
data class GateItem(val id: String, val severity: String, val message: String)
data class GateResult(val items: List<GateItem>, val needsReason: Boolean)
data class QuickPlan(val entry: Double, val stop: Double, val target: Double, val note: String)

// ---- oiChange.ts
enum class OiWindow(val id: String, val label: String, val ms: Long?) { M1("1m", "1 min", 60_000), M5("5m", "5 min", 300_000), M15("15m", "15 min", 900_000), M30("30m", "30 min", 1_800_000), DAY("day", "day", null) }
data class OiChangeRow(val strike: Double, val putOI: Double, val callOI: Double, val putThen: Double?, val callThen: Double?)
data class OiChange(val rows: List<OiChangeRow>, val thenT: Long?, val nowT: Long?)

// ---- manualDecision.ts
enum class MarketPhase { CLOSED, PRE_OPEN, OPENING, WINDOW, LATE }
/** word: the TS DecisionWord text exactly ("MARKET CLOSED", "SETUP CONFIRMED", …); tone ∈ slate|sky|amber|emerald|rose|violet */
data class ManualDecision(val word: String, val tone: String, val line: String, val plan: SetupPlan?)
data class RecordTrade(val date: String, val side: Side?, val net: Double?, val gross: Double?, val spotPts: Double?, val rulesKept: Int, val rulesBroken: Int, val brokenRules: List<String>?, val exitDriver: String? = null)
data class OnTrack(val trades: Int, val wins: Int, val winRate: Double?, val net: Double, val netComplete: Boolean, val rulesPct: Double?, val avgPts: Double?, val sampleGoal: Int, val workOn: List<String>, val verdict: String, val tone: String)

// ---- tradeTicket.ts
enum class Product { MIS, NRML }
data class TicketInput(
    val side: Side, val product: Product, val entry: Double, val stop: Double?, val target: Double?,
    val nextWall: Double?, val supportWall: Double?, val supportWallOIChangePct: Double?,
    val qty: Int, val premiumPerPoint: Double?, val premium: Double?, val charges: Double,
    val tradesToday: Int, val maxTradesPerDay: Int, val plannedPts: Double
)
/** id ∈ product|stop|target|room|rr|wall|daily; severity ∈ BLOCK|WARN|OK */
data class TicketCheck(val id: String, val severity: String, val message: String)
data class TicketResult(
    val checks: List<TicketCheck>, val ok: Boolean, val risk: Double?, val reward: Double?, val rr: Double?, val room: Double?,
    val netIfTarget: Double?, val netIfStop: Double?, val premiumStop: Double?, val premiumTarget: Double?, val breakEvenWinRate: Double?
)
const val DEFAULT_CHARGES = 85.0

// ---- tradeGuard.ts
data class WatchedTrade(val side: Side, val entry: Double?, val stop: Double?, val target: Double?, val at: Long?)
/** state ∈ NONE|OK|STOP_HIT|STOP_TOUCHED|TIME_CHECK */
data class StopGuardState(val state: String, val message: String)
data class DayRecordTrade(val date: String, val net: Double?, val gross: Double?)
data class DayLock(val locked: Boolean, val tradesToday: Int, val netToday: Double?, val reason: String)

// ---- wallHistory.ts
data class Verdict2(val allowed: Boolean, val why: String)
data class WallHistoryRow(
    val t: Long, val o: Double, val h: Double, val l: Double, val c: Double, val n: Int,
    val floor: Double?, val ceiling: Double?, val floorOIChangePct: Double?, val ceilingOIChangePct: Double?,
    val long: Stage, val short: Stage, val events: List<com.nifty50ops.watch.engine.SetupEvent>,
    /** keyed "LONG"/"SHORT" */
    val verdicts: Map<Side, Verdict2>?
)

// ---- manualJournal.ts
data class Fill(val time: String, val side: String, val instrument: String, val strike: Double?, val optionType: String?, val product: String, val qty: Int, val price: Double)
data class RoundTrip(
    val instrument: String, val strike: Double?, val optionType: String?, val view: Side?, val product: String, val qty: Int,
    val entryTime: String, val exitTime: String, val entryPrice: Double, val exitPrice: Double, val gross: Double, val heldSec: Long
)
data class Excursion(val spotIn: Double?, val spotOut: Double?, val mfe: Double?, val mae: Double?, val samples: Int)
data class Feelings(val before: Int?, val worst: Int?, val after: Int?, val words: String)
data class JournalOpts(val charges: Double?, val setup: String, val stop: Double?, val exitDriver: String, val rulesKept: String, val lesson: String, val feelings: Feelings)
data class RuleCheck(val rule: String, val ok: Boolean?, val note: String)
data class MissingInput(val stop: Double?, val setupType: String, val exitDriver: String, val before: Int?, val worst: Int?, val after: Int?, val lesson: String, val charges: Double?)

/** Everything the Manual screen draws for one moment (golden-manual snapshot). */
data class ManualSnapshot(
    val now: Long, val spot: Double, val walls: WallsAt,
    val long: SidePanel, val short: SidePanel,
    val word: ManualDecision,
    /** ms since the bar of each side's last event (null = none) */
    val ageLong: Long?, val ageShort: Long?,
    val oi: Map<OiWindow, OiChange>,
    /** the latest completed bar's wall-history row, and every row today (for the wall map) */
    val row: WallHistoryRow?, val rows: List<WallHistoryRow>,
    val events: Int
)
