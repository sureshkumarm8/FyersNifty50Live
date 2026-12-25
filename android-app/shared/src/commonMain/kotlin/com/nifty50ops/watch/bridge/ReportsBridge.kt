package com.nifty50ops.watch.bridge

import com.nifty50ops.watch.agent.AgentReports
import com.nifty50ops.watch.agent.BriefReport
import com.nifty50ops.watch.agent.GoReport
import com.nifty50ops.watch.agent.HealthReport
import com.nifty50ops.watch.agent.PaperReport
import com.nifty50ops.watch.agent.PaperSession
import com.nifty50ops.watch.agent.PaperTwin
import com.nifty50ops.watch.agent.ReportResult
import com.nifty50ops.watch.agent.ReportStatus
import com.nifty50ops.watch.agent.ReviewReport
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

/**
 * The Mac's v1.2 reports for the iPhone: the `report` envelope ({name, day, at, contentType, body}) as JSON
 * text in (SyncClient.reportJSON), parsed by the shared AgentReports exactly as Android's AgentReportFetcher.
 * null = the hub has none (MISSING); text that is not a JSON object = PARSE_ERROR.
 */
object ReportsBridge {
    private sealed interface Env { data object Missing : Env; data object Bad : Env; data class Ok(val o: JsonObject) : Env }

    private fun envelope(raw: String?): Env {
        if (raw == null) return Env.Missing
        return runCatching { Json.parseToJsonElement(raw) as? JsonObject }.getOrNull()?.let { Env.Ok(it) } ?: Env.Bad
    }

    private fun <T> parse(raw: String?, f: (JsonObject) -> ReportResult<T>): ReportResult<T> = when (val e = envelope(raw)) {
        Env.Missing -> ReportResult(ReportStatus.MISSING)
        Env.Bad -> ReportResult(ReportStatus.PARSE_ERROR, error = "Invalid report JSON")
        is Env.Ok -> f(e.o)
    }

    fun parseBrief(raw: String?, todayIst: String): ReportResult<BriefReport> = parse(raw) { AgentReports.parseBrief(it, todayIst) }
    fun parseGo(raw: String?, todayIst: String): ReportResult<GoReport> = parse(raw) { AgentReports.parseGo(it, todayIst) }
    fun parseReview(raw: String?, todayIst: String): ReportResult<ReviewReport> = parse(raw) { AgentReports.parseReview(it, todayIst) }
    fun parseHealth(raw: String?): ReportResult<HealthReport> = parse(raw) { AgentReports.parseHealth(it) }
    fun parsePaper(raw: String?): ReportResult<PaperReport> = parse(raw) { AgentReports.parsePaper(it) }

    /** The envelope's `body` text (the `journal` report's body is the Mac's trade record, a JSON array). */
    fun body(raw: String?): String? =
        (envelope(raw) as? Env.Ok)?.o?.get("body")?.takeIf { it !is JsonNull }?.jsonPrimitive?.content

    /** A paper session as the phone's paper/<day>.json text (PaperTwinStore.save). */
    fun paperSessionJson(s: PaperSession): String = PaperTwin.toJson(s).toString()
}
