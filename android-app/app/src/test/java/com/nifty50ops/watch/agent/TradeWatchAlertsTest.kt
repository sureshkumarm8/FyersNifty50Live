package com.nifty50ops.watch.agent

import com.nifty50ops.watch.engine.FirstGo
import com.nifty50ops.watch.engine.Side
import com.nifty50ops.watch.engine.manual.StopGuardState
import com.nifty50ops.watch.engine.manual.WatchedTrade
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class TradeWatchAlertsTest {
    private val longTrade = WatchedTrade(Side.LONG, entry = 25000.0, stop = 24980.0, target = 25030.0, at = 1_000_000L)
    private val shortTrade = WatchedTrade(Side.SHORT, entry = 25000.0, stop = 25020.0, target = 24970.0, at = 2_000_000L)

    @Test
    fun deduplicatesEachStateOncePerTrade() {
        val alerts = TradeWatchAlerts()

        val touched1 = alerts.evaluate(longTrade, StopGuardState("STOP_TOUCHED", "touched"), spot = 24979.0)
        val touched2 = alerts.evaluate(longTrade, StopGuardState("STOP_TOUCHED", "touched"), spot = 24978.0)
        assertEquals(listOf(TradeAlertState.STOP_TOUCHED), touched1.map { it.state })
        assertFalse(touched1[0].fullScreenAlarm)
        assertTrue(touched2.isEmpty())
        assertTrue(alerts.stopGuardFired)

        val hit1 = alerts.evaluate(longTrade, StopGuardState("STOP_HIT", "hit"), spot = 24970.0)
        val hit2 = alerts.evaluate(longTrade, StopGuardState("STOP_HIT", "hit"), spot = 24965.0)
        assertEquals(listOf(TradeAlertState.STOP_HIT), hit1.map { it.state })
        assertTrue(hit1[0].fullScreenAlarm)
        assertTrue(hit2.isEmpty())

        val tc1 = alerts.evaluate(longTrade, StopGuardState("TIME_CHECK", "time"), spot = 25002.0)
        val tc2 = alerts.evaluate(longTrade, StopGuardState("TIME_CHECK", "time"), spot = 25001.0)
        assertEquals(listOf(TradeAlertState.TIME_CHECK), tc1.map { it.state })
        assertFalse(tc1[0].fullScreenAlarm)
        assertTrue(tc2.isEmpty())

        val tg1 = alerts.evaluate(longTrade, StopGuardState("OK", ""), spot = 25031.0)
        val tg2 = alerts.evaluate(longTrade, StopGuardState("OK", ""), spot = 25035.0)
        assertEquals(listOf(TradeAlertState.TARGET), tg1.map { it.state })
        assertFalse(tg1[0].fullScreenAlarm)
        assertTrue(tg2.isEmpty())
    }

    @Test
    fun resetsForNewTradeAndHandlesShortTarget() {
        val alerts = TradeWatchAlerts()
        alerts.evaluate(longTrade, StopGuardState("STOP_HIT", "hit"), spot = 24970.0)

        // New trade key resets dedupe state
        val shortTarget = alerts.evaluate(shortTrade, StopGuardState("OK", ""), spot = 24969.0)
        assertEquals(listOf(TradeAlertState.TARGET), shortTarget.map { it.state })
        assertFalse(alerts.stopGuardFired)
    }

    @Test
    fun restorePreservesSentStates() {
        val first = TradeWatchAlerts()
        first.evaluate(longTrade, StopGuardState("STOP_TOUCHED", "touched"), spot = 24979.0)

        val second = TradeWatchAlerts()
        second.restore(first.currentTradeKey(), first.snapshotSent(), first.lastExitState, first.stopGuardFired)

        assertTrue(second.evaluate(longTrade, StopGuardState("STOP_TOUCHED", "touched"), spot = 24979.0).isEmpty())
        assertTrue(second.stopGuardFired)
    }

    @Test
    fun journalDraftBuilder_mapsSideAndExitDriver() {
        val go = FirstGo(Side.SHORT, 25400.0, 25390.0, 25410.0, 25360.0, 1_798_087_020_000L, 1_798_087_080_000L, 1_798_087_260_000L, 25370.0, 1_798_090_680_000L)
        val draft = JournalDraftBuilder.build("2026-12-24", go, null, null, stopGuardFired = true, lastExitState = TradeAlertState.STOP_HIT)
        assertEquals("FADE", draft.setupType)
        assertTrue(draft.confirmed)
        assertEquals(25410.0, draft.stop!!, 0.0)
        assertEquals("PLAN", draft.exitDriver)
        assertTrue(draft.exitNote.contains("Stop guard fired"))
    }
}
