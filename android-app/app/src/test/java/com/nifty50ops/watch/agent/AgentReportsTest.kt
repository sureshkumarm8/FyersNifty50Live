package com.nifty50ops.watch.agent

import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class AgentReportsTest {
    private val today = "2026-12-24"

    private fun envelope(name: String, day: String, at: Long, bodyJson: String) = buildJsonObject {
        put("name", name)
        put("day", day)
        put("at", at)
        put("contentType", "application/json")
        put("body", bodyJson)
    }

    @Test
    fun parsesBrief_fallbackAndOtherDayAndMissing() {
        assertEquals(ReportStatus.MISSING, AgentReports.parseBrief(null, today).status)

        val body = """{"day":"2026-12-24","at":1798083900000,"lines":["Floor 25,300","Ceiling 25,500","Stay patient"],"facts":{"floor":25300},"worded":"fallback"}"""
        val ok = AgentReports.parseBrief(envelope("brief", today, 1798083900000L, body), today)
        assertEquals(ReportStatus.OK, ok.status)
        assertEquals(3, ok.data!!.lines.size)
        assertEquals("fallback", ok.data!!.worded)

        val other = AgentReports.parseBrief(envelope("brief", "2026-12-23", 1798000000000L, body.replace("2026-12-24", "2026-12-23")), today)
        assertEquals(ReportStatus.OTHER_DAY, other.status)
        assertEquals("2026-12-23", other.day)
        assertNull(other.data)
    }

    @Test
    fun parsesGoReport() {
        val body = """{"day":"2026-12-24","at":1798087050000,"barAt":1798086960000,"side":"SHORT","why":"Rejected at 25400 ceiling with call writing.","killers":["Breadth turning positive"],"facts":{"wall":25400},"worded":"model"}"""
        val res = AgentReports.parseGo(envelope("go", today, 1798087050000L, body), today)
        assertEquals(ReportStatus.OK, res.status)
        assertEquals("SHORT", res.data!!.side)
        assertEquals(1798086960000L, res.data!!.barAt)
        assertEquals(listOf("Breadth turning positive"), res.data!!.killers)
        assertEquals("model", res.data!!.worded)
    }

    @Test
    fun parsesReviewReport() {
        val body = """{"day":"2026-12-24","at":1798107000000,"text":"Clean session.","rulesKept":["Waited for GO"],"rulesBroken":["Exited early"],"paper":{"pts":30},"you":{"choice":"SKIPPED"},"facts":{"pts":30},"worded":"fallback"}"""
        val res = AgentReports.parseReview(envelope("review", today, 1798107000000L, body), today)
        assertEquals(ReportStatus.OK, res.status)
        assertEquals("Clean session.", res.data!!.text)
        assertEquals(listOf("Waited for GO"), res.data!!.rulesKept)
        assertEquals(listOf("Exited early"), res.data!!.rulesBroken)
        assertEquals("fallback", res.data!!.worded)
        assertNotNull(res.data!!.paper)
    }

    @Test
    fun parsesHealthReport_withDriftAlarmAndAnyDayAllowed() {
        val body = """{"day":"2026-12-20","at":1797750000000,"hygiene":[{"day":"2026-12-18","issue":"Missing 2 ticks"}],"replay":{"days":16,"firstGo":{"n":12,"wins":9,"pts":180.5}},"drift":{"last10":{"n":10,"wins":4,"pts":-22.0},"alarm":true,"text":"Last 10 sessions underperformed baseline."},"suggestions":["Review morning entries"]}"""
        val res = AgentReports.parseHealth(envelope("health", "2026-12-20", 1797750000000L, body))
        assertEquals(ReportStatus.OK, res.status)
        val d = res.data!!
        assertTrue(d.driftAlarm)
        assertEquals(16, d.replayDays)
        assertEquals(180.5, d.replayPts, 0.01)
        assertEquals(-22.0, d.driftPts, 0.01)
        assertEquals(1, d.hygiene.size)
        assertEquals(listOf("Review morning entries"), d.suggestions)
    }

    @Test
    fun parsesPaperReport_andHandlesMalformedJson() {
        val body = """{"day":"2026-12-24","at":1798107000000,"sessions":[{"day":"2026-12-24","go":{"side":"SHORT","barAt":1798086960000,"entry":25390.0,"stop":25410.0,"target":25360.0},"result":"TARGET","pts":30.0,"you":"SKIPPED"},{"day":"2026-12-23","go":null,"result":null,"pts":null,"you":"NONE"}]}"""
        val res = AgentReports.parsePaper(envelope("paper", today, 1798107000000L, body))
        assertEquals(ReportStatus.OK, res.status)
        assertEquals(2, res.data!!.sessions.size)
        assertEquals("mac", res.data!!.sessions[0].source)
        assertEquals(PaperResult.TARGET, res.data!!.sessions[0].result)
        assertNull(res.data!!.sessions[1].go)

        val bad = AgentReports.parsePaper(envelope("paper", today, 1L, "{not-json"))
        assertEquals(ReportStatus.PARSE_ERROR, bad.status)
    }
}
