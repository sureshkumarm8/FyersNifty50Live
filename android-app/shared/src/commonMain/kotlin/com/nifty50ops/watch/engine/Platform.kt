package com.nifty50ops.watch.engine

import kotlin.math.ceil as kCeil
import kotlin.math.floor as kFloor

/**
 * java.lang.Math, in common Kotlin, with the JVM's exact semantics — so the engine compiles for iOS and
 * stays bit-identical to the Android build (and to the TypeScript co-pilot, which the golden tests check
 * on both platforms). Same-package declarations win over the JVM's default java.lang import, so engine
 * code keeps reading `Math.round(...)`.
 */
internal object Math {
    /** Java's Math.round(double): the closest long, ties toward +∞ (as JS Math.round). NaN → 0. */
    fun round(x: Double): Long {
        if (x.isNaN()) return 0L
        val f = kFloor(x)
        // x - floor(x) is exact for |x| < 2^52, so this is a true "fraction ≥ 0.5" test (no x + 0.5 rounding)
        val r = if (x - f >= 0.5) f + 1.0 else f
        return when {
            r >= Long.MAX_VALUE.toDouble() -> Long.MAX_VALUE
            r <= Long.MIN_VALUE.toDouble() -> Long.MIN_VALUE
            else -> r.toLong()
        }
    }
    fun abs(x: Double): Double = kotlin.math.abs(x)
    fun abs(x: Long): Long = kotlin.math.abs(x)
    fun abs(x: Int): Int = kotlin.math.abs(x)
    fun floor(x: Double): Double = kFloor(x)
    fun ceil(x: Double): Double = kCeil(x)
    fun floorDiv(x: Long, y: Long): Long = x.floorDiv(y)
    fun floorMod(x: Long, y: Long): Long = x.mod(y)
}

private const val DAY_MS = 86_400_000L

/** Days since 1970-01-01 → (year, month 1–12, day 1–31), proleptic Gregorian (H. Hinnant's civil_from_days). */
internal fun civilFromDays(days: Long): Triple<Int, Int, Int> {
    val z = days + 719_468
    val era = (if (z >= 0) z else z - 146_096) / 146_097
    val doe = z - era * 146_097
    val yoe = (doe - doe / 1_460 + doe / 36_524 - doe / 146_096) / 365
    val doy = doe - (365 * yoe + yoe / 4 - yoe / 100)
    val mp = (5 * doy + 2) / 153
    val d = (doy - (153 * mp + 2) / 5 + 1).toInt()
    val m = (if (mp < 10) mp + 3 else mp - 9).toInt()
    val y = (yoe + era * 400 + (if (m <= 2) 1 else 0)).toInt()
    return Triple(y, m, d)
}

/** (year, month, day) → days since 1970-01-01 (H. Hinnant's days_from_civil). */
internal fun daysFromCivil(y0: Int, m: Int, d: Int): Long {
    val y = (if (m <= 2) y0 - 1 else y0).toLong()
    val era = (if (y >= 0) y else y - 399) / 400
    val yoe = y - era * 400
    val doy = (153 * (if (m > 2) m - 3 else m + 9) + 2) / 5 + d - 1
    val doe = yoe * 365 + yoe / 4 - yoe / 100 + doy
    return era * 146_097 + doe - 719_468
}

/** ISO weekday of a UTC-shifted instant: 1 = Monday … 7 = Sunday (java.time.DayOfWeek.value). */
internal fun isoWeekday(shiftedMs: Long): Int = ((shiftedMs.floorDiv(DAY_MS) + 3).mod(7L) + 1).toInt()

private fun pad2(n: Int) = if (n < 10) "0$n" else "$n"
private fun pad4(n: Int) = n.toString().padStart(4, '0')

/** "YYYY-MM-DD" of a UTC-shifted instant (what Instant.toString().substring(0, 10) gave for years 0–9999). */
internal fun isoDate(shiftedMs: Long): String {
    val (y, m, d) = civilFromDays(shiftedMs.floorDiv(DAY_MS))
    return "${pad4(y)}-${pad2(m)}-${pad2(d)}"
}

/** Epoch ms of "YYYY-MM-DD" + "HH:MM:SS" in IST (OffsetDateTime.parse("…T…+05:30")). Throws on a malformed input. */
internal fun istEpochMs(day: String, hms: String): Long {
    require(day.length == 10 && day[4] == '-' && day[7] == '-') { "bad day: $day" }
    require(hms.length == 8 && hms[2] == ':' && hms[5] == ':') { "bad time: $hms" }
    val y = day.substring(0, 4).toInt(); val mo = day.substring(5, 7).toInt(); val d = day.substring(8, 10).toInt()
    val h = hms.substring(0, 2).toInt(); val mi = hms.substring(3, 5).toInt(); val s = hms.substring(6, 8).toInt()
    require(mo in 1..12 && d in 1..31 && h in 0..23 && mi in 0..59 && s in 0..59) { "bad date-time: $day $hms" }
    return (daysFromCivil(y, mo, d) * DAY_MS) + ((h * 3600 + mi * 60 + s) * 1000L) - IST_OFFSET_MS
}

private val WEEKDAY_SHORT = arrayOf("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun")
private val MONTH_SHORT = arrayOf("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")

/** "EEE d MMM yyyy" (English) of a UTC-shifted instant, e.g. "Thu 24 Dec 2026". */
internal fun dayLabel(shiftedMs: Long): String {
    val (y, m, d) = civilFromDays(shiftedMs.floorDiv(DAY_MS))
    return "${WEEKDAY_SHORT[isoWeekday(shiftedMs) - 1]} $d ${MONTH_SHORT[m - 1]} $y"
}

/**
 * JS Number.prototype.toFixed(n) for n in 0..3 (as BigDecimal(d).setScale(n, HALF_UP)): rounds the EXACT
 * binary value of d, half away from zero. Exact integer arithmetic: d = mant · 2^exp, so
 * d · 10^n = mant · 10^n / 2^-exp; mant < 2^53 and 10^n ≤ 1000 < 2^10 keep the product inside a Long.
 */
internal fun toFixedExact(d: Double, n: Int): String {
    require(n in 0..3) { "toFixedExact supports 0–3 digits" }
    require(d.isFinite() && kotlin.math.abs(d) < 1e15) { "toFixedExact: out of range $d" }
    val neg = d < 0 || (d == 0.0 && 1.0 / d < 0)
    val bits = kotlin.math.abs(d).toRawBits()
    val biased = ((bits ushr 52) and 0x7FF).toInt()
    val frac = bits and 0xF_FFFF_FFFF_FFFFL
    val mant = if (biased == 0) frac else frac or (1L shl 52)
    val exp = (if (biased == 0) -1074 else biased - 1075)
    var p = 1L; repeat(n) { p *= 10 }
    // |d| < 1e15 < 2^50 → exp < 0 always
    val k = -exp
    val prod = mant * p
    val scaled: Long = when {
        k >= 64 -> 0L                                   // prod < 2^63 ≤ 2^(k-1): below one half
        k == 63 -> if (prod >= (1L shl 62)) 1L else 0L  // half-up against 2^62
        else -> {
            val q = prod ushr k
            val rem = prod - (q shl k)
            if (rem >= (1L shl (k - 1))) q + 1 else q    // rem / 2^k ≥ 1/2
        }
    }
    val digits = scaled.toString().padStart(n + 1, '0')
    val body = if (n == 0) digits else digits.substring(0, digits.length - n) + "." + digits.substring(digits.length - n)
    // BigDecimal has no negative zero: -0.001 → "0.00"
    return if (neg && scaled != 0L) "-$body" else body
}
