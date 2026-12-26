package com.nifty50ops.watch.bridge

import com.nifty50ops.watch.data.SyncWire
import com.nifty50ops.watch.engine.Side
import com.nifty50ops.watch.engine.Watcher
import com.nifty50ops.watch.engine.istDate
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.longOrNull
import kotlinx.serialization.json.put
import kotlin.random.Random

/**
 * JSON-string bridge over [SyncWire] for Swift (which cannot construct Kotlin [JsonObject]s or
 * use Kotlin default arguments). Every wire shape reuses [SyncWire] so iOS, Android and the Mac
 * share one contract (SYNC_PROTOCOL.md v1.2).
 */
object SyncBridge {
    private val json = Json { ignoreUnknownKeys = true }

    fun goDataJson(
        side: Side,
        wall: Double,
        entry: Double,
        stop: Double,
        target: Double,
        barAt: Long
    ): String = SyncWire.go(side, wall, entry, stop, target, barAt).toString()

    fun tradeOpenDataJson(
        side: Side,
        entry: Double?,
        stop: Double?,
        target: Double?,
        loggedAt: Long
    ): String = SyncWire.tradeOpen(side, entry, stop, target, loggedAt).toString()

    fun tradeCloseDataJson(loggedAt: Long, closedAt: Long): String =
        SyncWire.tradeClose(loggedAt, closedAt).toString()

    fun goSkipDataJson(side: Side, barAt: Long, reason: String?): String =
        SyncWire.goSkip(side, barAt, reason).toString()

    fun feedJson(live: Boolean, lastTickAt: Long?, ticks: Int): String =
        SyncWire.feed(live, lastTickAt, ticks).toString()

    fun decisionJson(state: String, title: String): String =
        SyncWire.decision(state, title).toString()

    /**
     * Build a sync event JSON string with an explicit device tag (e.g. `"iphone"` for v1.2).
     * Reuses [SyncWire.event] for schema and timestamp rules, swapping `id` / `device` when needed.
     */
    fun eventJson(
        type: String,
        dataJson: String,
        at: Long,
        device: String,
        deviceId: String
    ): String = eventJsonSeeded(type, dataJson, at, device, deviceId, null)

    internal fun eventJsonSeeded(
        type: String,
        dataJson: String,
        at: Long,
        device: String,
        deviceId: String,
        seed: Int?
    ): String {
        val dataObj = json.parseToJsonElement(dataJson).jsonObject
        val rnd = if (seed != null) Random(seed) else Random.Default
        val base = SyncWire.event(type, dataObj, at, deviceId, rnd)
        if (device == "phone") return base.toString()
        val idSuffix = base["id"]!!.jsonPrimitive.content.substringAfterLast('-')
        return buildJsonObject {
            for ((k, v) in base) {
                when (k) {
                    "id" -> put("id", "$at-$device-$idSuffix")
                    "device" -> put("device", device)
                    else -> put(k, v)
                }
            }
        }.toString()
    }

    /** Wrap an event JSON string in the POST `?action=event` envelope `{ "event": ... }`. */
    fun eventEnvelopeJson(eventJson: String): String {
        val evObj = json.parseToJsonElement(eventJson).jsonObject
        return buildJsonObject { put("event", evObj) }.toString()
    }

    /**
     * Build a presence payload JSON string with an explicit device tag (e.g. `"iphone"`).
     * `decisionJson` may be null (serialized as JSON `null`, as required by the server).
     */
    fun presenceJson(
        device: String,
        deviceId: String,
        at: Long,
        feedJson: String,
        decisionJson: String?,
        app: String
    ): String {
        val feedObj = json.parseToJsonElement(feedJson).jsonObject
        val decObj = decisionJson?.takeIf { it.isNotBlank() }
            ?.let { runCatching { json.parseToJsonElement(it) as? JsonObject }.getOrNull() }
        val base = SyncWire.presence(deviceId, at, feedObj, decObj, app)
        if (device == "phone") return base.toString()
        return buildJsonObject {
            for ((k, v) in base) {
                if (k == "device") put("device", device) else put(k, v)
            }
        }.toString()
    }

    /**
     * Build the POST `?action=ticks` payload for the iPhone (`"device": "iphone"`, protocol v1.2): stored
     * apart from the Android phone's upload, so neither overwrites the other.
     */
    fun ticksJson(day: String, count: Int, gzipBase64: String): String = buildJsonObject {
        for ((k, v) in SyncWire.ticks(day, count, gzipBase64)) {
            if (k == "device") put("device", "iphone") else put(k, v)
        }
    }.toString()

    /**
     * Apply one incoming event JSON string to [watcher] using [SyncWire.apply].
     * Returns `"NONE"`, `"GO"`, `"TICKET"`, or `"SKIP"`. Never throws on malformed JSON.
     */
    fun applyEvent(watcher: Watcher, eventJson: String, now: Long): String {
        val evObj = runCatching { json.parseToJsonElement(eventJson).jsonObject }.getOrNull()
            ?: return SyncWire.Applied.NONE.name
        return SyncWire.apply(watcher, evObj, now).name
    }

    /** Extract the `id` field from an event JSON string, or null if absent. */
    fun eventId(eventJson: String): String? = runCatching {
        json.parseToJsonElement(eventJson).jsonObject["id"]?.takeIf { it !is JsonNull }?.jsonPrimitive?.content
    }.getOrNull()

    /** Extract the `deviceId` field from an event JSON string, or null if absent. */
    fun eventDeviceId(eventJson: String): String? = runCatching {
        json.parseToJsonElement(eventJson).jsonObject["deviceId"]?.takeIf { it !is JsonNull }?.jsonPrimitive?.content
    }.getOrNull()

    /** Extract `day` matching the IST calendar date of [at]. */
    fun dayFor(at: Long): String = istDate(at)

    /** Evaluate whether a presence object counts as live (serverNow - at <= 90 s && feed.live). */
    fun isPresenceLive(presenceObjectJson: String?, serverNow: Long): Boolean {
        if (presenceObjectJson.isNullOrBlank()) return false
        val o = runCatching { json.parseToJsonElement(presenceObjectJson).jsonObject }.getOrNull() ?: return false
        val at = o["at"]?.takeIf { it !is JsonNull }?.jsonPrimitive?.longOrNull ?: return false
        val feedLive = (o["feed"] as? JsonObject)?.get("live")?.jsonPrimitive?.content == "true"
        return serverNow - at <= 90_000L && feedLive
    }

    /** Extract the `at` epoch ms from a presence object JSON string, or null. */
    fun presenceAt(presenceObjectJson: String?): Long? {
        if (presenceObjectJson.isNullOrBlank()) return null
        return runCatching {
            json.parseToJsonElement(presenceObjectJson).jsonObject["at"]
                ?.takeIf { it !is JsonNull }?.jsonPrimitive?.longOrNull
        }.getOrNull()
    }
}
