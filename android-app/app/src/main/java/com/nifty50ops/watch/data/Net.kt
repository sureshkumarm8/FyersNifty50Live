package com.nifty50ops.watch.data

import java.net.HttpURLConnection
import java.net.URL

/**
 * Minimal HTTP (no extra libraries) plus the EXCHANGE-SYNCED CLOCK.
 *
 * Every Paytm response carries a Date header. The offset between that server clock and the
 * phone clock (taken at the request midpoint, median of recent samples) makes the 3-minute GO
 * window and the 1-minute bar boundaries independent of a drifting phone clock.
 */
object Net {
    data class Resp(val code: Int, val body: String, val serverDate: Long?)

    fun get(url: String, headers: Map<String, String> = emptyMap(), timeoutMs: Int = 15_000): Resp = call("GET", url, headers, null, timeoutMs)
    fun postJson(url: String, json: String, headers: Map<String, String> = emptyMap(), timeoutMs: Int = 20_000): Resp =
        call("POST", url, headers + ("Content-Type" to "application/json"), json, timeoutMs)

    private fun call(method: String, url: String, headers: Map<String, String>, body: String?, timeoutMs: Int): Resp {
        val sent = System.currentTimeMillis()
        val c = URL(url).openConnection() as HttpURLConnection
        try {
            c.requestMethod = method
            c.connectTimeout = timeoutMs
            c.readTimeout = timeoutMs
            c.setRequestProperty("Accept", "application/json")
            headers.forEach { (k, v) -> c.setRequestProperty(k, v) }
            if (body != null) { c.doOutput = true; c.outputStream.use { it.write(body.toByteArray()) } }
            val code = c.responseCode
            val text = (if (code < 400) c.inputStream else c.errorStream)?.bufferedReader()?.use { it.readText() } ?: ""
            val recv = System.currentTimeMillis()
            val date = c.getHeaderFieldDate("Date", 0L).takeIf { it > 0 }
            if (date != null) Clock.sample(date, sent, recv)
            return Resp(code, text, date)
        } finally { c.disconnect() }
    }
}

object Clock {
    private val samples = ArrayDeque<Long>()
    @Volatile var offsetMs: Long = 0; private set
    @Volatile var synced = false; private set

    /** Date has 1-second resolution: the true server time is on average 500 ms after it. */
    @Synchronized fun sample(serverDate: Long, sent: Long, recv: Long) {
        if (recv - sent > 5_000) return // a slow round trip says little about the clock
        samples.addLast(serverDate + 500 - (sent + recv) / 2)
        while (samples.size > 15) samples.removeFirst()
        offsetMs = samples.sorted()[samples.size / 2]
        synced = true
    }

    fun now(): Long = System.currentTimeMillis() + offsetMs
}
