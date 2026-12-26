package com.nifty50ops.watch.agent

import com.nifty50ops.watch.engine.Math

import com.nifty50ops.watch.engine.NSE_HOLIDAYS
import com.nifty50ops.watch.engine.isTradingDay
import com.nifty50ops.watch.engine.istDate
import com.nifty50ops.watch.engine.istMinutes

/**
 * Pure IST trading-day calendar helpers for scheduling the 09:00 day runner,
 * 09:10 self-check, and 15:35 EOD journal draft.
 * Reuses [isTradingDay] and [NSE_HOLIDAYS] from engine/DayDecision.kt.
 */
object TradingCalendar {
    private const val IST_OFFSET_MS = 330 * 60_000L
    private const val DAY_MS = 86_400_000L
    const val NINE_AM_MIN = 9 * 60
    const val NINE_TEN_MIN = 9 * 60 + 10
    const val SESSION_CHECK_FROM_MIN = 9 * 60 + 15
    const val SESSION_CHECK_TO_MIN = 15 * 60 + 30
    const val JOURNAL_DRAFT_MIN = 15 * 60 + 35

    fun isHoliday(istDay: String): Boolean = istDay in NSE_HOLIDAYS

    fun isTradingDayMs(epochMs: Long): Boolean = isTradingDay(epochMs)

    /** True on an NSE trading day during 09:15–15:30 IST. */
    fun isLiveFeedWindow(epochMs: Long): Boolean {
        if (!isTradingDay(epochMs)) return false
        val m = istMinutes(epochMs)
        return m in SESSION_CHECK_FROM_MIN..SESSION_CHECK_TO_MIN
    }

    /** Epoch ms of [minuteOfDay] IST on the same IST calendar day as [epochMs]. */
    fun istTimeOnSameDay(epochMs: Long, minuteOfDay: Int): Long {
        val shifted = epochMs + IST_OFFSET_MS
        val startOfDayShifted = Math.floorDiv(shifted, DAY_MS) * DAY_MS
        return startOfDayShifted + minuteOfDay * 60_000L - IST_OFFSET_MS
    }

    /**
     * Next epoch ms strictly after [nowMs] matching [minuteOfDay] IST on an NSE trading day.
     * Skips weekends and [NSE_HOLIDAYS].
     */
    fun nextTradingTime(nowMs: Long, minuteOfDay: Int): Long {
        var candidate = istTimeOnSameDay(nowMs, minuteOfDay)
        if (candidate <= nowMs) candidate += DAY_MS
        var guard = 0
        while (!isTradingDay(candidate) && guard < 30) {
            candidate += DAY_MS
            guard++
        }
        return candidate
    }

    fun nextNineAmIst(nowMs: Long): Long = nextTradingTime(nowMs, NINE_AM_MIN)
    fun nextNineTenIst(nowMs: Long): Long = nextTradingTime(nowMs, NINE_TEN_MIN)
    fun nextJournalDraftIst(nowMs: Long): Long = nextTradingTime(nowMs, JOURNAL_DRAFT_MIN)

    fun dayString(epochMs: Long): String = istDate(epochMs)
}
