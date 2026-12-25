package com.nifty50ops.watch.agent

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDateTime
import java.time.ZoneId

class TradingCalendarTest {
    private val istZone = ZoneId.of("Asia/Kolkata")
    private fun istMs(isoLocal: String): Long =
        LocalDateTime.parse(isoLocal).atZone(istZone).toInstant().toEpochMilli()

    @Test
    fun tradingDay_weekendAndHolidayChecks() {
        // Thursday 2026-12-24: trading day
        assertTrue(TradingCalendar.isTradingDayMs(istMs("2026-12-24T10:00:00")))
        // Friday 2026-12-25: Christmas (NSE holiday)
        assertTrue(TradingCalendar.isHoliday("2026-12-25"))
        assertFalse(TradingCalendar.isTradingDayMs(istMs("2026-12-25T10:00:00")))
        // Saturday 2026-12-26 & Sunday 2026-12-27: weekend
        assertFalse(TradingCalendar.isTradingDayMs(istMs("2026-12-26T10:00:00")))
        assertFalse(TradingCalendar.isTradingDayMs(istMs("2026-12-27T10:00:00")))
        // Monday 2026-12-28: trading day
        assertTrue(TradingCalendar.isTradingDayMs(istMs("2026-12-28T10:00:00")))
    }

    @Test
    fun nextNineAmIst_beforeAndAfterNineAndOverHolidayWeekend() {
        // Before 09:00 on trading day -> same day 09:00
        assertEquals(
            istMs("2026-12-24T09:00:00"),
            TradingCalendar.nextNineAmIst(istMs("2026-12-24T08:30:00"))
        )
        // At/after 09:00 on Thu 24 Dec -> skips Fri 25 (holiday), Sat 26, Sun 27 -> Mon 28 Dec 09:00
        assertEquals(
            istMs("2026-12-28T09:00:00"),
            TradingCalendar.nextNineAmIst(istMs("2026-12-24T09:00:00"))
        )
        assertEquals(
            istMs("2026-12-28T09:00:00"),
            TradingCalendar.nextNineAmIst(istMs("2026-12-25T07:00:00"))
        )
    }

    @Test
    fun liveFeedWindow_boundaries() {
        assertFalse(TradingCalendar.isLiveFeedWindow(istMs("2026-12-24T09:14:59")))
        assertTrue(TradingCalendar.isLiveFeedWindow(istMs("2026-12-24T09:15:00")))
        assertTrue(TradingCalendar.isLiveFeedWindow(istMs("2026-12-24T15:30:59")))
        assertFalse(TradingCalendar.isLiveFeedWindow(istMs("2026-12-24T15:31:00")))
        // Holiday during market hours -> false
        assertFalse(TradingCalendar.isLiveFeedWindow(istMs("2026-12-25T11:00:00")))
    }
}
