package com.nifty50ops.watch.bridge

import com.nifty50ops.watch.agent.AgentReports
import com.nifty50ops.watch.agent.BriefReport
import com.nifty50ops.watch.agent.GoReport
import com.nifty50ops.watch.agent.HealthReport
import com.nifty50ops.watch.agent.PaperReport
import com.nifty50ops.watch.agent.ReportResult
import com.nifty50ops.watch.agent.ReportStatus
import com.nifty50ops.watch.agent.ReviewReport
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject

/** iOS ↔ Kotlin bridge for agent report parsing. JSON string in. */
object ReportsBridge {
    fun parseBrief(rawJson: String?, todayIst: String): ReportResult<BriefReport> =
        rawJson?.let { runCatching { AgentReports.parseBrief(Json.parseToJsonElement(it).jsonObject, todayIst) }.getOrNull() } ?: ReportResult(ReportStatus.MISSING)

    fun parseGo(rawJson: String?, todayIst: String): ReportResult<GoReport> =
        rawJson?.let { runCatching { AgentReports.parseGo(Json.parseToJsonElement(it).jsonObject, todayIst) }.getOrNull() } ?: ReportResult(ReportStatus.MISSING)

    fun parseReview(rawJson: String?, todayIst: String): ReportResult<ReviewReport> =
        rawJson?.let { runCatching { AgentReports.parseReview(Json.parseToJsonElement(it).jsonObject, todayIst) }.getOrNull() } ?: ReportResult(ReportStatus.MISSING)

    fun parseHealth(rawJson: String?): ReportResult<HealthReport> =
        rawJson?.let { runCatching { AgentReports.parseHealth(Json.parseToJsonElement(it).jsonObject) }.getOrNull() } ?: ReportResult(ReportStatus.MISSING)

    fun parsePaper(rawJson: String?): ReportResult<PaperReport> =
        rawJson?.let { runCatching { AgentReports.parsePaper(Json.parseToJsonElement(it).jsonObject) }.getOrNull() } ?: ReportResult(ReportStatus.MISSING)
}
