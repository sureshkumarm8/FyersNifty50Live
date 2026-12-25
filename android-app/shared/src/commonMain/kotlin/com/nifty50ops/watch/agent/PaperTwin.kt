package com.nifty50ops.watch.agent

import com.nifty50ops.watch.engine.FirstGo
import com.nifty50ops.watch.engine.OutcomeResult
import com.nifty50ops.watch.engine.Shadow
import com.nifty50ops.watch.engine.Side
import com.nifty50ops.watch.engine.istClock
import com.nifty50ops.watch.engine.num
import com.nifty50ops.watch.engine.r1
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.longOrNull
import kotlinx.serialization.json.put

/**
 * Pure model, JSON codec, Mac/phone merge, and 10-session scoreboard math for Paper Twin.
 * Matches SYNC_PROTOCOL.md v1.2 `paper` session shape exactly.
 */
data class PaperGo(
    val side: Side,
    val barAt: Long,
    val entry: Double,
    val stop: Double,
    val target: Double
)

enum class PaperResult { TARGET, STOP, TIME, OPEN }
enum class YouChoice { ENTERED, SKIPPED, NONE }

data class PaperSession(
    val day: String,
    val go: PaperGo?,
    val result: PaperResult?,
    val pts: Double?,
    val you: YouChoice,
    val source: String = "phone"
)

data class PaperScoreboard(
    val sessionsCount: Int,
    val goCount: Int,
    val closedCount: Int,
    val wins: Int,
    val losses: Int,
    val systemPts: Double,
    val winRatePct: Double?,
    val enteredCount: Int,
    val skippedCount: Int,
    val noneCount: Int,
    val hesitationCostPts: Double
)

object PaperTwin {
    fun classifyYou(hasGo: Boolean, enteredGo: Boolean, skippedGo: Boolean): YouChoice = when {
        !hasGo -> YouChoice.NONE
        enteredGo -> YouChoice.ENTERED
        skippedGo -> YouChoice.SKIPPED
        else -> YouChoice.NONE
    }

    fun buildSession(
        day: String,
        firstGo: FirstGo?,
        shadow: Shadow?,
        enteredGo: Boolean,
        skippedGo: Boolean
    ): PaperSession {
        val go = when {
            firstGo != null -> PaperGo(firstGo.side, firstGo.barAt, firstGo.entry, firstGo.stop, firstGo.target)
            shadow != null -> PaperGo(shadow.side, shadow.entryT, shadow.entry, shadow.stop, shadow.target)
            else -> null
        }
        val outcomeResult = shadow?.result ?: firstGo?.outcome?.result
        val result = when {
            go == null -> null
            outcomeResult == OutcomeResult.TARGET -> PaperResult.TARGET
            outcomeResult == OutcomeResult.STOP -> PaperResult.STOP
            outcomeResult == OutcomeResult.TIME -> PaperResult.TIME
            else -> PaperResult.OPEN
        }
        val pts = when {
            go == null -> null
            shadow?.points != null -> r1(shadow.points!!)
            firstGo?.outcome?.points != null -> r1(firstGo.outcome!!.points)
            else -> null
        }
        return PaperSession(
            day = day,
            go = go,
            result = result,
            pts = pts,
            you = classifyYou(go != null, enteredGo, skippedGo),
            source = "phone"
        )
    }

    /** Positive pts left on the table when skipping a winning GO. */
    fun hesitationCost(s: PaperSession): Double? {
        if (s.go == null || s.you != YouChoice.SKIPPED || s.pts == null) return null
        return if (s.pts > 0) r1(s.pts) else 0.0
    }

    /**
     * Exact one-line card summary matching the spec:
     * e.g. "System: SHORT 09:29 +30 · You: skipped · cost of hesitation 30 pts"
     */
    fun summaryLine(s: PaperSession): String {
        val go = s.go ?: return "System: no GO · You: —"
        val ptsStr = s.pts?.let { "${if (it >= 0) "+" else ""}${num(it)}" } ?: (s.result?.name ?: "OPEN")
        val sys = "System: ${go.side.name} ${istClock(go.barAt)} $ptsStr"
        val youStr = "You: ${s.you.name.lowercase()}"
        val extra = when {
            s.you == YouChoice.SKIPPED && s.pts != null && s.pts > 0 -> "cost of hesitation ${num(r1(s.pts))} pts"
            s.you == YouChoice.SKIPPED && s.pts != null && s.pts < 0 -> "saved ${num(r1(-s.pts))} pts"
            s.you == YouChoice.NONE && s.pts != null && s.pts > 0 -> "missed ${num(r1(s.pts))} pts"
            else -> null
        }
        return listOfNotNull(sys, youStr, extra).joinToString(" · ")
    }

    /** Merge local phone sessions with Mac `paper` report sessions; Mac wins for the same day. */
    fun mergeSessions(local: List<PaperSession>, mac: List<PaperSession>): List<PaperSession> {
        val byDay = LinkedHashMap<String, PaperSession>()
        for (s in local) byDay[s.day] = s
        for (s in mac) byDay[s.day] = s.copy(source = "mac")
        return byDay.values.sortedByDescending { it.day }
    }

    fun computeScoreboard(mergedNewestFirst: List<PaperSession>, limit: Int = 10): PaperScoreboard {
        val slice = mergedNewestFirst.sortedByDescending { it.day }.take(limit)
        var goCount = 0
        var closedCount = 0
        var wins = 0
        var losses = 0
        var ptsSum = 0.0
        var entered = 0
        var skipped = 0
        var noneWithGo = 0
        var hesitation = 0.0
        for (s in slice) {
            if (s.go != null) {
                goCount++
                when (s.you) {
                    YouChoice.ENTERED -> entered++
                    YouChoice.SKIPPED -> skipped++
                    YouChoice.NONE -> noneWithGo++
                }
            }
            if (s.pts != null && s.result != null && s.result != PaperResult.OPEN) {
                closedCount++
                ptsSum += s.pts
                if (s.pts > 0) wins++ else if (s.pts < 0) losses++
                if (s.you == YouChoice.SKIPPED && s.pts > 0) hesitation += s.pts
            }
        }
        val winRate = if (closedCount > 0) r1(wins * 100.0 / closedCount) else null
        return PaperScoreboard(
            sessionsCount = slice.size,
            goCount = goCount,
            closedCount = closedCount,
            wins = wins,
            losses = losses,
            systemPts = r1(ptsSum),
            winRatePct = winRate,
            enteredCount = entered,
            skippedCount = skipped,
            noneCount = noneWithGo,
            hesitationCostPts = r1(hesitation)
        )
    }

    fun toJson(s: PaperSession): JsonObject = buildJsonObject {
        put("day", s.day)
        if (s.go == null) {
            put("go", JsonNull)
        } else {
            put("go", buildJsonObject {
                put("side", s.go.side.name)
                put("barAt", s.go.barAt)
                put("entry", s.go.entry)
                put("stop", s.go.stop)
                put("target", s.go.target)
            })
        }
        if (s.result == null) put("result", JsonNull) else put("result", s.result.name)
        if (s.pts == null) put("pts", JsonNull) else put("pts", s.pts)
        put("you", s.you.name)
    }

    fun fromJson(o: JsonObject, source: String = "phone"): PaperSession? {
        val day = o["day"]?.takeIf { it !is JsonNull }?.jsonPrimitive?.content ?: return null
        val goObj = (o["go"] as? JsonObject)?.takeIf { it != JsonNull }
        val go = goObj?.let { g ->
            val side = g["side"]?.takeIf { it !is JsonNull }?.jsonPrimitive?.content
                ?.let { runCatching { Side.valueOf(it) }.getOrNull() } ?: return@let null
            val barAt = g["barAt"]?.takeIf { it !is JsonNull }?.jsonPrimitive?.longOrNull ?: return@let null
            val entry = g["entry"]?.takeIf { it !is JsonNull }?.jsonPrimitive?.doubleOrNull ?: return@let null
            val stop = g["stop"]?.takeIf { it !is JsonNull }?.jsonPrimitive?.doubleOrNull ?: return@let null
            val target = g["target"]?.takeIf { it !is JsonNull }?.jsonPrimitive?.doubleOrNull ?: return@let null
            PaperGo(side, barAt, entry, stop, target)
        }
        val result = o["result"]?.takeIf { it !is JsonNull }?.jsonPrimitive?.content
            ?.let { runCatching { PaperResult.valueOf(it) }.getOrNull() }
        val pts = o["pts"]?.takeIf { it !is JsonNull }?.jsonPrimitive?.doubleOrNull
        val you = o["you"]?.takeIf { it !is JsonNull }?.jsonPrimitive?.content
            ?.let { runCatching { YouChoice.valueOf(it) }.getOrNull() } ?: YouChoice.NONE
        return PaperSession(day, go, result, pts, you, source)
    }

    fun parseJsonString(raw: String, source: String = "phone"): PaperSession? =
        runCatching { fromJson(Json.parseToJsonElement(raw).jsonObject, source) }.getOrNull()
}
