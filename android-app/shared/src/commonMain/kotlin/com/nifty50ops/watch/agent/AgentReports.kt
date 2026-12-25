package com.nifty50ops.watch.agent

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.longOrNull

/**
 * Pure parser for all five SYNC_PROTOCOL.md v1.2 report JSON shapes:
 * `brief`, `go`, `review`, `health`, `paper`.
 */
enum class ReportStatus { OK, MISSING, OTHER_DAY, PARSE_ERROR }

data class ReportResult<T>(
    val status: ReportStatus,
    val day: String? = null,
    val at: Long? = null,
    val data: T? = null,
    val error: String? = null
)

data class BriefReport(
    val day: String,
    val at: Long,
    val lines: List<String>,
    val facts: JsonObject?,
    val worded: String
)

data class GoReport(
    val day: String,
    val at: Long,
    val barAt: Long,
    val side: String,
    val why: String,
    val killers: List<String>,
    val facts: JsonObject?,
    val worded: String
)

data class ReviewReport(
    val day: String,
    val at: Long,
    val text: String,
    val rulesKept: List<String>,
    val rulesBroken: List<String>,
    val paper: JsonObject?,
    val you: JsonObject?,
    val facts: JsonObject?,
    val worded: String
)

data class HealthHygiene(val day: String, val issue: String)

data class HealthReport(
    val day: String,
    val at: Long,
    val hygiene: List<HealthHygiene>,
    val replayDays: Int,
    val replayN: Int,
    val replayWins: Int,
    val replayPts: Double,
    val driftN: Int,
    val driftWins: Int,
    val driftPts: Double,
    val driftAlarm: Boolean,
    val driftText: String,
    val suggestions: List<String>
)

data class PaperReport(
    val day: String,
    val at: Long,
    val sessions: List<PaperSession>
)

object AgentReports {
    private fun JsonObject.str(k: String): String? = get(k)?.takeIf { it !is JsonNull }?.jsonPrimitive?.content
    private fun JsonObject.lng(k: String): Long? = get(k)?.takeIf { it !is JsonNull }?.jsonPrimitive?.longOrNull
    private fun JsonObject.dbl(k: String): Double? = get(k)?.takeIf { it !is JsonNull }?.jsonPrimitive?.doubleOrNull
    private fun JsonObject.int(k: String): Int? = get(k)?.takeIf { it !is JsonNull }?.jsonPrimitive?.intOrNull
    private fun JsonObject.bool(k: String): Boolean? = get(k)?.takeIf { it !is JsonNull }?.jsonPrimitive?.booleanOrNull
    private fun JsonObject.obj(k: String): JsonObject? = (get(k) as? JsonObject)?.takeIf { it != JsonNull }
    private fun JsonObject.strList(k: String): List<String> =
        (get(k) as? JsonArray)?.mapNotNull { it.takeIf { e -> e !is JsonNull }?.jsonPrimitive?.content } ?: emptyList()

    /** Extract (envelopeDay, envelopeAt, innerPayloadJsonObject) from Sync.getReport response. */
    private fun unwrap(envelope: JsonObject?): Triple<String?, Long?, JsonObject>? {
        if (envelope == null) return null
        val envDay = envelope.str("day")
        val envAt = envelope.lng("at")
        val bodyStr = envelope.str("body")
        val inner = if (bodyStr != null) {
            runCatching { Json.parseToJsonElement(bodyStr).jsonObject }.getOrNull() ?: return null
        } else {
            // Allow direct inner JSON object (useful in tests)
            envelope
        }
        val day = inner.str("day") ?: envDay
        val at = inner.lng("at") ?: envAt
        return Triple(day, at, inner)
    }

    private fun <T> parseDaily(
        envelope: JsonObject?,
        todayIst: String,
        parser: (day: String, at: Long, inner: JsonObject) -> T?
    ): ReportResult<T> {
        if (envelope == null) return ReportResult(ReportStatus.MISSING)
        val unwrapped = unwrap(envelope) ?: return ReportResult(ReportStatus.PARSE_ERROR, envelope.str("day"), envelope.lng("at"), error = "Invalid report JSON")
        val (day, at, inner) = unwrapped
        if (day != null && day != todayIst) {
            return ReportResult(ReportStatus.OTHER_DAY, day = day, at = at)
        }
        val resolvedDay = day ?: todayIst
        val data = parser(resolvedDay, at ?: 0L, inner)
            ?: return ReportResult(ReportStatus.PARSE_ERROR, resolvedDay, at, error = "Missing required fields")
        return ReportResult(ReportStatus.OK, resolvedDay, at, data)
    }

    private fun <T> parseRolling(
        envelope: JsonObject?,
        parser: (day: String, at: Long, inner: JsonObject) -> T?
    ): ReportResult<T> {
        if (envelope == null) return ReportResult(ReportStatus.MISSING)
        val unwrapped = unwrap(envelope) ?: return ReportResult(ReportStatus.PARSE_ERROR, envelope.str("day"), envelope.lng("at"), error = "Invalid report JSON")
        val (day, at, inner) = unwrapped
        val resolvedDay = day ?: ""
        val data = parser(resolvedDay, at ?: 0L, inner)
            ?: return ReportResult(ReportStatus.PARSE_ERROR, resolvedDay, at, error = "Missing required fields")
        return ReportResult(ReportStatus.OK, resolvedDay, at, data)
    }

    fun parseBrief(envelope: JsonObject?, todayIst: String): ReportResult<BriefReport> =
        parseDaily(envelope, todayIst) { day, at, o ->
            val lines = o.strList("lines")
            if (lines.isEmpty()) return@parseDaily null
            BriefReport(day, at, lines, o.obj("facts"), o.str("worded") ?: "model")
        }

    fun parseGo(envelope: JsonObject?, todayIst: String): ReportResult<GoReport> =
        parseDaily(envelope, todayIst) { day, at, o ->
            val why = o.str("why") ?: return@parseDaily null
            val side = o.str("side") ?: return@parseDaily null
            val barAt = o.lng("barAt") ?: 0L
            GoReport(day, at, barAt, side, why, o.strList("killers"), o.obj("facts"), o.str("worded") ?: "model")
        }

    fun parseReview(envelope: JsonObject?, todayIst: String): ReportResult<ReviewReport> =
        parseDaily(envelope, todayIst) { day, at, o ->
            val text = o.str("text") ?: return@parseDaily null
            ReviewReport(
                day, at, text,
                o.strList("rulesKept"), o.strList("rulesBroken"),
                o.obj("paper"), o.obj("you"), o.obj("facts"),
                o.str("worded") ?: "model"
            )
        }

    fun parseHealth(envelope: JsonObject?): ReportResult<HealthReport> =
        parseRolling(envelope) { day, at, o ->
            val hygiene = (o["hygiene"] as? JsonArray)?.mapNotNull { el ->
                val h = el as? JsonObject ?: return@mapNotNull null
                HealthHygiene(h.str("day") ?: "", h.str("issue") ?: "")
            } ?: emptyList()
            val replay = o.obj("replay") ?: return@parseRolling null
            val firstGo = replay.obj("firstGo") ?: JsonObject(emptyMap())
            val drift = o.obj("drift") ?: return@parseRolling null
            val last10 = drift.obj("last10") ?: JsonObject(emptyMap())
            HealthReport(
                day = day,
                at = at,
                hygiene = hygiene,
                replayDays = replay.int("days") ?: 0,
                replayN = firstGo.int("n") ?: 0,
                replayWins = firstGo.int("wins") ?: 0,
                replayPts = firstGo.dbl("pts") ?: 0.0,
                driftN = last10.int("n") ?: 0,
                driftWins = last10.int("wins") ?: 0,
                driftPts = last10.dbl("pts") ?: 0.0,
                driftAlarm = drift.bool("alarm") ?: false,
                driftText = drift.str("text") ?: "",
                suggestions = o.strList("suggestions")
            )
        }

    fun parsePaper(envelope: JsonObject?): ReportResult<PaperReport> =
        parseRolling(envelope) { day, at, o ->
            val arr = o["sessions"] as? JsonArray ?: return@parseRolling null
            val sessions = arr.mapNotNull { el ->
                (el as? JsonObject)?.let { PaperTwin.fromJson(it, source = "mac") }
            }
            PaperReport(day, at, sessions)
        }
}
