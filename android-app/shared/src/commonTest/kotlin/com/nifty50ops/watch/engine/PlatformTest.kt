package com.nifty50ops.watch.engine

import kotlin.test.Test
import kotlin.test.assertEquals

/** The common replacements for java.lang.Math / java.time / BigDecimal, on every platform (JVM and iOS). */
class PlatformTest {
    @Test fun roundIsJavaMathRound() {
        assertEquals(3L, Math.round(2.5)); assertEquals(-2L, Math.round(-2.5)); assertEquals(-3L, Math.round(-2.51))
        assertEquals(0L, Math.round(0.49999999999999994)); assertEquals(0L, Math.round(-0.5)); assertEquals(25700L, Math.round(25699.5))
        assertEquals(0L, Math.round(Double.NaN)); assertEquals(Long.MAX_VALUE, Math.round(1e300))
    }
    @Test fun floorDivMod() {
        assertEquals(-1L, Math.floorDiv(-1, 60_000)); assertEquals(59_999L, Math.floorMod(-1, 60_000))
    }
    @Test fun dates() {
        val t = istEpochMs("2026-12-24", "09:29:00")
        assertEquals(1_798_084_740_000L, t)
        assertEquals("2026-12-24", istDate(t)); assertEquals("Thu 24 Dec 2026", istDayLabel(t))
        assertEquals("2026-12-25", istDate(istEpochMs("2026-12-24", "23:59:59") + 1000))
        assertEquals(6, isoWeekday(istEpochMs("2026-12-26", "10:00:00") + IST_OFFSET_MS)) // Saturday
        assertEquals("2024-02-29", istDate(istEpochMs("2024-02-29", "12:00:00")))
        assertEquals("1970-01-01", isoDate(0)); assertEquals("1969-12-31", isoDate(-1))
    }
    @Test fun toFixedRoundsTheExactBinaryValue() {
        assertEquals("1.00", toFixedExact(1.005, 2))   // 1.005 is 1.00499999999999989… in binary (JS gives "1.00")
        assertEquals("1.13", toFixedExact(1.125, 2))   // exact tie → half up
        assertEquals("-1.13", toFixedExact(-1.125, 2))
        assertEquals("0.00", toFixedExact(-0.001, 2))  // BigDecimal: no negative zero
        assertEquals("1234.50", toFixedExact(1234.5, 2)); assertEquals("0.07", toFixedExact(0.07, 2))
        assertEquals("-587.37", toFixedExact(-587.3699999999999, 2)); assertEquals("43", toFixedExact(42.5, 0))
    }
}
