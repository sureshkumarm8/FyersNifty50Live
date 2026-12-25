package com.nifty50ops.watch.agent

import com.nifty50ops.watch.engine.FirstGo
import com.nifty50ops.watch.engine.Outcome
import com.nifty50ops.watch.engine.OutcomeResult
import com.nifty50ops.watch.engine.Shadow
import com.nifty50ops.watch.engine.Side
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDateTime
import java.time.ZoneId

class PaperTwinTest {
    private val istZone = ZoneId.of("Asia/Kolkata")
    private fun istMs(isoLocal: String): Long =
        LocalDateTime.parse(isoLocal).atZone(istZone).toInstant().toEpochMilli()

    private fun sampleGo(day: String = "2026-12-24", side: Side = Side.SHORT, hms: String = "09:29:00") =
        FirstGo(side, 25400.0, 25390.0, 25410.0, 25360.0, istMs("${day}T$hms"), istMs("${day}T$hms") + 60_000, istMs("${day}T$hms") + 240_000, 25370.0, istMs("${day}T$hms") + 3_660_000)

    @Test
    fun classifyYou_allCases() {
        assertEquals(YouChoice.NONE, PaperTwin.classifyYou(hasGo = false, enteredGo = false, skippedGo = false))
        assertEquals(YouChoice.NONE, PaperTwin.classifyYou(hasGo = false, enteredGo = true, skippedGo = false))
        assertEquals(YouChoice.ENTERED, PaperTwin.classifyYou(hasGo = true, enteredGo = true, skippedGo = false))
        assertEquals(YouChoice.SKIPPED, PaperTwin.classifyYou(hasGo = true, enteredGo = false, skippedGo = true))
        assertEquals(YouChoice.NONE, PaperTwin.classifyYou(hasGo = true, enteredGo = false, skippedGo = false))
    }

    @Test
    fun buildSession_andSummaryLineAndJsonRoundTrip() {
        val go = sampleGo()
        val shadow = Shadow(go.side, go.wall, go.entry, go.stop, go.target, go.barAt, go.timeExitAt, open = false, result = OutcomeResult.TARGET, exit = 25360.0, exitT = go.barAt + 900_000, points = 30.0)
        val s = PaperTwin.buildSession("2026-12-24", go, shadow, enteredGo = false, skippedGo = true)

        assertEquals(PaperResult.TARGET, s.result)
        assertEquals(30.0, s.pts!!, 0.0)
        assertEquals(YouChoice.SKIPPED, s.you)
        assertEquals(30.0, PaperTwin.hesitationCost(s)!!, 0.0)
        assertEquals(
            "System: SHORT 09:29 +30 · You: skipped · cost of hesitation 30 pts",
            PaperTwin.summaryLine(s)
        )

        val encoded = PaperTwin.toJson(s).toString()
        val decoded = PaperTwin.parseJsonString(encoded, source = "phone")
        assertNotNull(decoded)
        assertEquals(s, decoded)
    }

    @Test
    fun buildSession_noGoDay() {
        val s = PaperTwin.buildSession("2026-12-22", null, null, enteredGo = false, skippedGo = false)
        assertNull(s.go)
        assertNull(s.result)
        assertNull(s.pts)
        assertEquals(YouChoice.NONE, s.you)
        val decoded = PaperTwin.parseJsonString(PaperTwin.toJson(s).toString())
        assertEquals(s, decoded)
    }

    @Test
    fun buildSession_openFallbackFromFirstGoOutcome() {
        val go = sampleGo().copy(outcome = Outcome(OutcomeResult.STOP, -15.5, istMs("2026-12-24T10:00:00")))
        val s = PaperTwin.buildSession("2026-12-24", go, null, enteredGo = false, skippedGo = true)
        assertEquals(PaperResult.STOP, s.result)
        assertEquals(-15.5, s.pts!!, 0.0)
        assertEquals(0.0, PaperTwin.hesitationCost(s)!!, 0.0)
        assertTrue(PaperTwin.summaryLine(s).contains("saved 15.5 pts"))
    }

    @Test
    fun mergeAndScoreboard10Sessions_macWinsSameDay() {
        val local = listOf(
            PaperSession("2026-12-24", PaperGo(Side.SHORT, istMs("2026-12-24T09:29:00"), 100.0, 110.0, 70.0), PaperResult.OPEN, null, YouChoice.NONE, "phone"),
            PaperSession("2026-12-23", PaperGo(Side.LONG, istMs("2026-12-23T09:30:00"), 100.0, 90.0, 130.0), PaperResult.STOP, -10.0, YouChoice.SKIPPED, "phone")
        )
        val mac = listOf(
            PaperSession("2026-12-24", PaperGo(Side.SHORT, istMs("2026-12-24T09:29:00"), 100.0, 110.0, 70.0), PaperResult.TARGET, 30.0, YouChoice.SKIPPED, "mac")
        ) + (11..22).map { day ->
            val d = "2026-12-${day.toString().padStart(2, '0')}"
            PaperSession(d, PaperGo(Side.LONG, istMs("${d}T09:30:00"), 100.0, 90.0, 120.0), PaperResult.TARGET, 10.0, if (day % 2 == 0) YouChoice.ENTERED else YouChoice.SKIPPED, "mac")
        }

        val merged = PaperTwin.mergeSessions(local, mac)
        val dec24 = merged.first { it.day == "2026-12-24" }
        assertEquals("mac", dec24.source)
        assertEquals(PaperResult.TARGET, dec24.result)
        assertEquals(30.0, dec24.pts!!, 0.0)

        // Scoreboard caps at latest 10 days: 24, 23, 22, 21, 20, 19, 18, 17, 16, 15
        val board = PaperTwin.computeScoreboard(merged, limit = 10)
        assertEquals(10, board.sessionsCount)
        assertEquals(10, board.goCount)
        assertEquals(10, board.closedCount)
        assertEquals(9, board.wins)
        assertEquals(1, board.losses)
        // pts: 30 (24) - 10 (23) + 8 * 10 (22..15) = 100.0
        assertEquals(100.0, board.systemPts, 0.01)
        assertEquals(90.0, board.winRatePct!!, 0.01)
        // skipped in 24..15: 24 (+30), 23 (-10, cost 0), 21 (+10), 19 (+10), 17 (+10), 15 (+10) => 6 skipped, 70 pts cost
        assertEquals(6, board.skippedCount)
        assertEquals(4, board.enteredCount)
        assertEquals(70.0, board.hesitationCostPts, 0.01)
    }
}
