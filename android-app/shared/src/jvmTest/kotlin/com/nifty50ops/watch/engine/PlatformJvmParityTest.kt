package com.nifty50ops.watch.engine

import java.math.BigDecimal
import java.math.RoundingMode
import kotlin.random.Random
import kotlin.test.Test
import kotlin.test.assertEquals

/** The common shims against the JVM originals they replaced, on a large random sample. */
class PlatformJvmParityTest {
    private val rnd = Random(20261225)

    @Test fun roundMatchesJavaLangMath() {
        repeat(300_000) {
            val x = when (it % 3) { 0 -> rnd.nextDouble(-1e6, 1e6); 1 -> (rnd.nextInt(-200_000, 200_000)) / 2.0; else -> rnd.nextDouble(-2.0, 2.0) }
            assertEquals(java.lang.Math.round(x), Math.round(x), "x=$x")
        }
    }
    @Test fun toFixedMatchesBigDecimal() {
        repeat(300_000) {
            val x = when (it % 3) { 0 -> rnd.nextDouble(-1e6, 1e6); 1 -> rnd.nextInt(-2_000_000, 2_000_000) / 1000.0; else -> rnd.nextInt(-20_000, 20_000) / 8.0 }
            for (n in 0..3) assertEquals(BigDecimal(x).setScale(n, RoundingMode.HALF_UP).toPlainString(), toFixedExact(x, n), "x=$x n=$n")
        }
    }
    @Test fun datesMatchJavaTime() {
        repeat(100_000) {
            val t = rnd.nextLong(0L, 4_102_444_800_000L) // 1970 … 2100
            assertEquals(java.time.Instant.ofEpochMilli(t + IST_OFFSET_MS).toString().substring(0, 10), istDate(t))
            assertEquals(java.time.Instant.ofEpochMilli(t).atZone(java.time.ZoneId.of("Asia/Kolkata"))
                .format(java.time.format.DateTimeFormatter.ofPattern("EEE d MMM yyyy", java.util.Locale.ENGLISH)), istDayLabel(t))
            assertEquals(java.time.Instant.ofEpochMilli(t + IST_OFFSET_MS).atZone(java.time.ZoneOffset.UTC).dayOfWeek.value, isoWeekday(t + IST_OFFSET_MS))
            val ld = java.time.Instant.ofEpochMilli(t).atZone(java.time.ZoneId.of("Asia/Kolkata"))
            val hms = "%02d:%02d:%02d".format(ld.hour, ld.minute, ld.second)
            assertEquals(java.time.OffsetDateTime.parse("${ld.toLocalDate()}T$hms+05:30").toInstant().toEpochMilli(), istEpochMs(ld.toLocalDate().toString(), hms))
        }
    }
}
