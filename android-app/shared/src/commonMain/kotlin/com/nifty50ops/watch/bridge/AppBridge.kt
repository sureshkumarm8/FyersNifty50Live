package com.nifty50ops.watch.bridge

import com.nifty50ops.watch.engine.SetupParams
import com.nifty50ops.watch.engine.Tick
import com.nifty50ops.watch.engine.WatchAlert
import com.nifty50ops.watch.engine.Watcher
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.longOrNull
import kotlinx.serialization.json.put

/**
 * The small surface the iOS app calls (Swift can't use Kotlin default arguments or top-level
 * extension-heavy APIs comfortably). Everything here is the same code Android runs, so both phones
 * parse ticks, format numbers and drive the watcher identically.
 */
object AppBridge {
    /** A watcher with the production parameters (Android: `Watcher(onAlert = ...)`). */
    fun makeWatcher(onAlert: (WatchAlert) -> Unit): Watcher = Watcher(SetupParams(), onAlert)

    /** One ticks.jsonl line → Tick (null for a blank or malformed line). Same fields as the Mac's ticks.jsonl. */
    fun parseTick(line: String): Tick? {
        if (line.isBlank()) return null
        return runCatching {
            val o = Json.parseToJsonElement(line).jsonObject
            fun d(k: String) = o[k]?.takeIf { it !is JsonNull }?.jsonPrimitive?.doubleOrNull
            Tick(o["t"]!!.jsonPrimitive.longOrNull!!, d("spot")!!, o["oiLadder"]?.takeIf { it !is JsonNull }?.jsonPrimitive?.content, d("open"), d("adv"), d("dec"))
        }.getOrNull()
    }

    /** A whole ticks.jsonl text → ticks in file order. */
    fun parseTicks(text: String): List<Tick> = text.lineSequence().mapNotNull { parseTick(it) }.toList()

    /** Tick → one ticks.jsonl line (the phone's own tick file and the end-of-day upload). */
    fun tickLine(t: Tick): String = buildJsonObject {
        put("t", t.t); put("spot", t.spot)
        if (t.oiLadder != null) put("oiLadder", t.oiLadder)
        t.open?.let { put("open", it) }; t.adv?.let { put("adv", it) }; t.dec?.let { put("dec", it) }
    }.toString()

    fun istDate(t: Long): String = com.nifty50ops.watch.engine.istDate(t)
    fun istClock(t: Long, seconds: Boolean): String = com.nifty50ops.watch.engine.istClock(t, seconds)
    fun istDayLabel(t: Long): String = com.nifty50ops.watch.engine.istDayLabel(t)
    fun istMinutes(t: Long): Int = com.nifty50ops.watch.engine.istMinutes(t)
    fun isTradingDay(t: Long): Boolean = com.nifty50ops.watch.engine.isTradingDay(t)
    /** Indian grouping, as the web app (25,390.1). */
    fun fmtIn(n: Double?): String = com.nifty50ops.watch.engine.fmtIn(n)
    /** JS-style number text (25700, not 25700.0). */
    fun num(d: Double): String = com.nifty50ops.watch.engine.num(d)
}
