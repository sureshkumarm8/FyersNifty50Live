package com.nifty50ops.watch.bridge

import com.nifty50ops.watch.agent.PaperResult
import com.nifty50ops.watch.agent.PaperSession
import com.nifty50ops.watch.agent.PaperTwin
import com.nifty50ops.watch.agent.ReportStatus
import com.nifty50ops.watch.agent.YouChoice
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

class ReportsBridgeTest {
    private val today = "2026-12-24"
    private fun env(name: String, day: String, body: String) =
        """{"name":"$name","day":"$day","at":1798083900000,"contentType":"application/json","body":${kotlinx.serialization.json.JsonPrimitive(body)}}"""

    @Test
    fun envelopeStatuses() {
        assertEquals(ReportStatus.MISSING, ReportsBridge.parseBrief(null, today).status)
        assertEquals(ReportStatus.PARSE_ERROR, ReportsBridge.parseBrief("<html>", today).status)
        assertEquals(ReportStatus.PARSE_ERROR, ReportsBridge.parseGo("[1,2]", today).status)
        val brief = """{"day":"2026-12-24","at":1798083900000,"lines":["Floor 25,300"],"facts":{},"worded":"fallback"}"""
        val ok = ReportsBridge.parseBrief(env("brief", today, brief), today)
        assertEquals(ReportStatus.OK, ok.status); assertEquals("fallback", ok.data!!.worded)
        assertEquals(ReportStatus.OTHER_DAY, ReportsBridge.parseBrief(env("brief", "2026-12-23", brief.replace("12-24", "12-23")), today).status)
    }

    @Test
    fun journalBodyAndPaperSession() {
        assertEquals("[]", ReportsBridge.body(env("journal", today, "[]")))
        assertNull(ReportsBridge.body(null)); assertNull(ReportsBridge.body("nope"))
        val s = PaperSession(today, null, null, null, YouChoice.NONE)
        val back = PaperTwin.parseJsonString(ReportsBridge.paperSessionJson(s))
        assertEquals(today, back!!.day); assertEquals(YouChoice.NONE, back.you); assertNull(back.result as PaperResult?)
    }
}
