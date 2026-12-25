package com.nifty50ops.watch.agent

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class SelfCheckTest {
    private val now = 1_798_087_020_000L

    private fun healthyFacts(
        sdkInt: Int = 34,
        isXiaomi: Boolean = false,
        autostartAck: Boolean = false
    ) = SelfCheckFacts(
        sdkInt = sdkInt,
        notificationsAllowed = true,
        fullScreenIntentAllowed = true,
        batteryUnrestricted = true,
        exactAlarmsAllowed = true,
        paytmTokenPresent = true,
        paytmTokenValidToday = true,
        paytmTokenExpired = false,
        isTradingSession = true,
        lastTickAtMs = now - 30_000L,
        nowMs = now,
        syncConfigured = true,
        lastSyncAtMs = now - 15_000L,
        lastSyncError = null,
        isXiaomiFamily = isXiaomi,
        autostartAcknowledged = autostartAck
    )

    private fun byId(items: List<SelfCheckItem>, id: String) = items.first { it.id == id }

    @Test
    fun allChecksPass_onHealthyNonXiaomi() {
        val items = SelfCheck.evaluate(healthyFacts())
        assertTrue(SelfCheck.failures(items).isEmpty())
        assertNull(items.firstOrNull { it.id == "autostart" })
    }

    @Test
    fun notificationsCheck_passAndFail() {
        val pass = byId(SelfCheck.evaluate(healthyFacts()), "notifications")
        assertTrue(pass.ok)
        val fail = byId(SelfCheck.evaluate(healthyFacts().copy(notificationsAllowed = false)), "notifications")
        assertFalse(fail.ok)
        assertEquals(CheckSeverity.FAIL, fail.severity)
        assertEquals(CheckFixAction.REQUEST_NOTIFICATIONS, fail.fixAction)
    }

    @Test
    fun fullScreenIntent_requiredApi34PlusOnly() {
        val api34Fail = byId(SelfCheck.evaluate(healthyFacts(sdkInt = 34).copy(fullScreenIntentAllowed = false)), "full_screen_intent")
        assertFalse(api34Fail.ok)
        assertEquals(CheckFixAction.OPEN_FULL_SCREEN_INTENT_SETTINGS, api34Fail.fixAction)

        val api33Ok = byId(SelfCheck.evaluate(healthyFacts(sdkInt = 33).copy(fullScreenIntentAllowed = false)), "full_screen_intent")
        assertTrue(api33Ok.ok)
    }

    @Test
    fun batteryOptimization_passAndFail() {
        val fail = byId(SelfCheck.evaluate(healthyFacts().copy(batteryUnrestricted = false)), "battery")
        assertFalse(fail.ok)
        assertEquals(CheckFixAction.OPEN_BATTERY_SETTINGS, fail.fixAction)
    }

    @Test
    fun exactAlarm_requiredApi31PlusOnly() {
        val api31Fail = byId(SelfCheck.evaluate(healthyFacts(sdkInt = 31).copy(exactAlarmsAllowed = false)), "exact_alarm")
        assertFalse(api31Fail.ok)
        assertEquals(CheckFixAction.OPEN_EXACT_ALARM_SETTINGS, api31Fail.fixAction)

        val api30Ok = byId(SelfCheck.evaluate(healthyFacts(sdkInt = 30).copy(exactAlarmsAllowed = false)), "exact_alarm")
        assertTrue(api30Ok.ok)
    }

    @Test
    fun paytmToken_cases() {
        val missing = byId(SelfCheck.evaluate(healthyFacts().copy(paytmTokenPresent = false, paytmTokenValidToday = false)), "paytm_token")
        assertFalse(missing.ok)
        assertEquals(CheckFixAction.OPEN_PAYTM_LOGIN, missing.fixAction)

        val oldDay = byId(SelfCheck.evaluate(healthyFacts().copy(paytmTokenPresent = true, paytmTokenValidToday = false)), "paytm_token")
        assertFalse(oldDay.ok)
        assertTrue(oldDay.message.contains("previous day"))

        val expired = byId(SelfCheck.evaluate(healthyFacts().copy(paytmTokenExpired = true)), "paytm_token")
        assertFalse(expired.ok)
        assertTrue(expired.message.contains("expired"))
    }

    @Test
    fun liveFeed_freshnessAndSessionWindow() {
        val exact90s = byId(SelfCheck.evaluate(healthyFacts().copy(lastTickAtMs = now - 90_000L)), "live_feed")
        assertTrue(exact90s.ok)

        val stale91s = byId(SelfCheck.evaluate(healthyFacts().copy(lastTickAtMs = now - 91_000L)), "live_feed")
        assertFalse(stale91s.ok)
        assertEquals(CheckFixAction.START_WATCHING, stale91s.fixAction)

        val none = byId(SelfCheck.evaluate(healthyFacts().copy(lastTickAtMs = null)), "live_feed")
        assertFalse(none.ok)

        val outside = byId(SelfCheck.evaluate(healthyFacts().copy(isTradingSession = false, lastTickAtMs = null)), "live_feed")
        assertTrue(outside.ok)
    }

    @Test
    fun syncCheck_cases() {
        val notConfigured = byId(SelfCheck.evaluate(healthyFacts().copy(syncConfigured = false)), "sync")
        assertFalse(notConfigured.ok)
        assertEquals(CheckSeverity.WARN, notConfigured.severity)

        val err = byId(SelfCheck.evaluate(healthyFacts().copy(lastSyncError = "HTTP 401")), "sync")
        assertFalse(err.ok)
        assertTrue(err.message.contains("HTTP 401"))

        val neverSynced = byId(SelfCheck.evaluate(healthyFacts().copy(lastSyncAtMs = 0L)), "sync")
        assertFalse(neverSynced.ok)
    }

    @Test
    fun xiaomiAutostart_shownOnceUntilAcknowledged() {
        assertTrue(SelfCheck.isXiaomiManufacturer("Xiaomi", "Redmi"))
        assertTrue(SelfCheck.isXiaomiManufacturer("Xiaomi", "POCO"))
        assertFalse(SelfCheck.isXiaomiManufacturer("Google", "google"))

        val warn = byId(SelfCheck.evaluate(healthyFacts(isXiaomi = true, autostartAck = false)), "autostart")
        assertNotNull(warn)
        assertFalse(warn.ok)
        assertEquals(CheckSeverity.WARN, warn.severity)
        assertEquals(CheckFixAction.OPEN_AUTOSTART_SETTINGS, warn.fixAction)

        val acked = byId(SelfCheck.evaluate(healthyFacts(isXiaomi = true, autostartAck = true)), "autostart")
        assertTrue(acked.ok)
    }
}
