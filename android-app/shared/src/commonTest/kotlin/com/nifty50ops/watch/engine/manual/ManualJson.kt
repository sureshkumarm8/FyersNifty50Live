package com.nifty50ops.watch.engine.manual

import com.nifty50ops.watch.engine.Math

import com.nifty50ops.watch.engine.SetupEvent
import com.nifty50ops.watch.engine.SetupPlan
import com.nifty50ops.watch.engine.WallsAt
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.doubleOrNull

/** Kotlin results → the JSON shape the TypeScript produced, and a deep comparison with paths. */
object ManualJson {
    private fun obj(vararg kv: Pair<String, Any?>) = JsonObject(kv.associate { it.first to j(it.second) })
    fun j(v: Any?): JsonElement = when (v) {
        null -> JsonNull
        is JsonElement -> v
        is String -> JsonPrimitive(v)
        is Boolean -> JsonPrimitive(v)
        is Int -> JsonPrimitive(v)
        is Long -> JsonPrimitive(v)
        is Double -> JsonPrimitive(v)
        is Enum<*> -> JsonPrimitive(v.name)
        is List<*> -> JsonArray(v.map { j(it) })
        is WallsAt -> obj("floor" to v.floor, "floorOIChangePct" to v.floorOIChangePct, "ceiling" to v.ceiling, "ceilingOIChangePct" to v.ceilingOIChangePct)
        is SetupPlan -> obj("side" to v.side, "wall" to v.wall, "entry" to v.entry, "stop" to v.stop, "target" to v.target, "targetCapped" to v.targetCapped,
            "stopCapped" to v.stopCapped, "room" to v.room, "risk" to v.risk, "reward" to v.reward, "wallDefended" to v.wallDefended, "roomOk" to v.roomOk)
        is SetupEvent -> obj("t" to v.t, "side" to v.side, "stage" to v.stage, "spot" to v.spot, "wall" to v.wall, "note" to v.note, "plan" to v.plan)
        is DecisionCheck -> obj("id" to v.id, "label" to v.label, "ok" to v.ok, "detail" to v.detail)
        is SideDecision -> obj("side" to v.side, "verdict" to v.verdict, "headline" to v.headline, "sub" to v.sub, "stage" to v.stage, "wall" to v.wall,
            "distToWall" to v.distToWall, "wallOILakh" to v.wallOILakh, "wallOIChangePct" to v.wallOIChangePct, "trigger" to v.trigger,
            "distToTrigger" to v.distToTrigger, "plan" to v.plan, "confirmedAt" to v.confirmedAt, "checks" to v.checks, "forCount" to v.forCount,
            "againstCount" to v.againstCount, "blockers" to v.blockers, "warnings" to v.warnings, "timeExitAt" to v.timeExitAt, "dayAligned" to v.dayAligned)
        is ContextCheck -> obj("id" to v.id, "question" to v.question, "lean" to v.lean, "detail" to v.detail)
        is ContextResult -> obj("checks" to v.checks, "against" to v.against, "forCount" to v.forCount, "summary" to v.summary)
        is SidePanel -> obj("context" to v.context, "decision" to v.decision)
        is ManualDecision -> obj("word" to v.word, "tone" to v.tone, "line" to v.line, "plan" to v.plan)
        is OiChangeRow -> obj("strike" to v.strike, "putOI" to v.putOI, "callOI" to v.callOI, "putThen" to v.putThen, "callThen" to v.callThen)
        is OiChange -> obj("rows" to v.rows, "thenT" to v.thenT, "nowT" to v.nowT)
        is Verdict2 -> obj("allowed" to v.allowed, "why" to v.why)
        is WallHistoryRow -> obj("t" to v.t, "o" to v.o, "h" to v.h, "l" to v.l, "c" to v.c, "n" to v.n, "floor" to v.floor, "ceiling" to v.ceiling,
            "floorOIChangePct" to v.floorOIChangePct, "ceilingOIChangePct" to v.ceilingOIChangePct, "long" to v.long, "short" to v.short, "events" to v.events,
            "verdicts" to v.verdicts?.let { m -> JsonObject(m.entries.associate { it.key.name to j(it.value) }) })
        is ManualSnapshot -> obj("now" to v.now, "spot" to v.spot, "walls" to v.walls, "long" to v.long, "short" to v.short, "word" to v.word,
            "ageMs" to obj("long" to v.ageLong, "short" to v.ageShort),
            "oi" to JsonObject(v.oi.entries.associate { it.key.id to j(it.value) }), "row" to v.row, "events" to v.events)
        is TicketCheck -> obj("id" to v.id, "severity" to v.severity, "message" to v.message)
        is TicketResult -> obj("checks" to v.checks, "ok" to v.ok, "risk" to v.risk, "reward" to v.reward, "rr" to v.rr, "room" to v.room, "netIfTarget" to v.netIfTarget,
            "netIfStop" to v.netIfStop, "premiumStop" to v.premiumStop, "premiumTarget" to v.premiumTarget, "breakEvenWinRate" to v.breakEvenWinRate)
        is GateItem -> obj("id" to v.id, "severity" to v.severity, "message" to v.message)
        is GateResult -> obj("items" to v.items, "needsReason" to v.needsReason)
        is QuickPlan -> obj("entry" to v.entry, "stop" to v.stop, "target" to v.target, "note" to v.note)
        is StopGuardState -> obj("state" to v.state, "message" to v.message)
        is DayLock -> obj("locked" to v.locked, "tradesToday" to v.tradesToday, "netToday" to v.netToday, "reason" to v.reason)
        is OnTrack -> obj("trades" to v.trades, "wins" to v.wins, "winRate" to v.winRate, "net" to v.net, "netComplete" to v.netComplete, "rulesPct" to v.rulesPct,
            "avgPts" to v.avgPts, "sampleGoal" to v.sampleGoal, "workOn" to v.workOn, "verdict" to v.verdict, "tone" to v.tone)
        is Fill -> obj("time" to v.time, "side" to v.side, "instrument" to v.instrument, "strike" to v.strike, "optionType" to v.optionType, "product" to v.product, "qty" to v.qty, "price" to v.price)
        is RoundTrip -> obj("instrument" to v.instrument, "strike" to v.strike, "optionType" to v.optionType, "view" to v.view, "product" to v.product, "qty" to v.qty,
            "entryTime" to v.entryTime, "exitTime" to v.exitTime, "entryPrice" to v.entryPrice, "exitPrice" to v.exitPrice, "gross" to v.gross, "heldSec" to v.heldSec)
        is Excursion -> obj("spotIn" to v.spotIn, "spotOut" to v.spotOut, "mfe" to v.mfe, "mae" to v.mae, "samples" to v.samples)
        is RuleCheck -> obj("rule" to v.rule, "ok" to v.ok, "note" to v.note)
        is MarketPhase -> JsonPrimitive(v.name)
        else -> error("no JSON mapping for ${v::class}")
    }

    /** First difference between expected (TS) and actual, as a path; null when equal. Missing key == null. */
    fun diff(exp: JsonElement?, act: JsonElement?, path: String = "$"): String? {
        val e = exp ?: JsonNull
        val a = act ?: JsonNull
        if (e is JsonNull || a is JsonNull) return if (e is JsonNull && a is JsonNull) null else "$path: expected $e, got $a"
        if (e is JsonObject) {
            if (a !is JsonObject) return "$path: expected object, got $a"
            for (k in (e.keys + a.keys)) diff(e[k], a[k], "$path.$k")?.let { return it }
            return null
        }
        if (e is JsonArray) {
            if (a !is JsonArray) return "$path: expected array, got $a"
            if (e.size != a.size) return "$path: expected ${e.size} items, got ${a.size}"
            for (i in e.indices) diff(e[i], a[i], "$path[$i]")?.let { return it }
            return null
        }
        val ep = e as JsonPrimitive
        val ap = a as? JsonPrimitive ?: return "$path: expected $e, got $a"
        if (ep.isString || ap.isString) return if (ep.isString && ap.isString && ep.content == ap.content) null else "$path: expected ${ep}, got ${ap}"
        ep.booleanOrNull?.let { b -> return if (ap.booleanOrNull == b) null else "$path: expected $b, got $ap" }
        val ed = ep.doubleOrNull
        val ad = ap.doubleOrNull
        return if (ed != null && ad != null && Math.abs(ed - ad) <= 1e-9 * maxOf(1.0, Math.abs(ed))) null else "$path: expected $ep, got $ap"
    }
}
