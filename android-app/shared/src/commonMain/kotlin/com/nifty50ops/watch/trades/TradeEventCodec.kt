package com.nifty50ops.watch.trades

import com.nifty50ops.watch.engine.Side
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.longOrNull
import kotlinx.serialization.json.put

/**
 * JSONL codec for [TradeEvent] (one JSON object per line) and JSON serializer for [TradeRecord].
 * Pure Kotlin (kotlinx.serialization.json only, no java.*), so Android and iPhone share the exact
 * same `trades/<day>.jsonl` format.
 */
object TradeEventCodec {
    private val json = Json { ignoreUnknownKeys = true }

    fun encode(event: TradeEvent): JsonObject = buildJsonObject {
        put("type", event.type.name)
        put("at", event.at)
        when (event) {
            is TradeEvent.Go -> {
                put("barAt", event.barAt)
                put("side", event.side.name)
                put("wall", event.wall)
                put("entry", event.entry)
                put("stop", event.stop)
                put("target", event.target)
                put("validUntil", event.validUntil)
            }
            is TradeEvent.Skip -> {
                put("barAt", event.barAt)
                put("side", event.side.name)
                if (event.reason != null) put("reason", event.reason)
            }
            is TradeEvent.Entered -> {
                put("side", event.side.name)
                if (event.entry != null) put("entry", event.entry) else put("entry", JsonNull)
                if (event.stop != null) put("stop", event.stop) else put("stop", JsonNull)
                if (event.target != null) put("target", event.target) else put("target", JsonNull)
                if (event.goBarAt != null) put("goBarAt", event.goBarAt) else put("goBarAt", JsonNull)
                put("onPlan", event.onPlan)
            }
            is TradeEvent.Alert -> {
                put("kind", event.kind.name)
                if (event.spot != null) put("spot", event.spot) else put("spot", JsonNull)
                put("text", event.text)
            }
            is TradeEvent.Exit -> {
                if (event.spot != null) put("spot", event.spot) else put("spot", JsonNull)
                put("reason", event.reason)
            }
        }
    }

    fun encodeLine(event: TradeEvent): String = encode(event).toString()

    fun decodeLine(line: String): TradeEvent? {
        if (line.isBlank()) return null
        return runCatching {
            val o = json.parseToJsonElement(line).jsonObject
            decode(o)
        }.getOrNull()
    }

    fun decode(o: JsonObject): TradeEvent? {
        val typeStr = o["type"]?.takeIf { it !is JsonNull }?.jsonPrimitive?.content ?: return null
        val type = runCatching { TradeEventType.valueOf(typeStr) }.getOrNull() ?: return null
        val at = o["at"]?.takeIf { it !is JsonNull }?.jsonPrimitive?.longOrNull ?: return null
        fun dbl(k: String): Double? = o[k]?.takeIf { it !is JsonNull }?.jsonPrimitive?.doubleOrNull
        fun lng(k: String): Long? = o[k]?.takeIf { it !is JsonNull }?.jsonPrimitive?.longOrNull
        fun str(k: String): String? = o[k]?.takeIf { it !is JsonNull }?.jsonPrimitive?.content
        fun side(): Side? = str("side")?.let { runCatching { Side.valueOf(it) }.getOrNull() }

        return when (type) {
            TradeEventType.GO -> TradeEvent.Go(
                at = at,
                barAt = lng("barAt") ?: return null,
                side = side() ?: return null,
                wall = dbl("wall") ?: return null,
                entry = dbl("entry") ?: return null,
                stop = dbl("stop") ?: return null,
                target = dbl("target") ?: return null,
                validUntil = lng("validUntil") ?: return null
            )
            TradeEventType.SKIP -> TradeEvent.Skip(
                at = at,
                barAt = lng("barAt") ?: return null,
                side = side() ?: return null,
                reason = str("reason")
            )
            TradeEventType.ENTERED -> TradeEvent.Entered(
                at = at,
                side = side() ?: return null,
                entry = dbl("entry"),
                stop = dbl("stop"),
                target = dbl("target"),
                goBarAt = lng("goBarAt"),
                onPlan = o["onPlan"]?.takeIf { it !is JsonNull }?.jsonPrimitive?.booleanOrNull ?: false
            )
            TradeEventType.ALERT -> {
                val kind = str("kind")?.let { runCatching { TradeAlertKind.valueOf(it) }.getOrNull() } ?: return null
                TradeEvent.Alert(
                    at = at,
                    kind = kind,
                    spot = dbl("spot"),
                    text = str("text") ?: ""
                )
            }
            TradeEventType.EXIT -> TradeEvent.Exit(
                at = at,
                spot = dbl("spot"),
                reason = str("reason") ?: "USER"
            )
        }
    }

    fun decodeJsonl(text: String): List<TradeEvent> =
        text.lineSequence().mapNotNull { decodeLine(it) }.toList()

    fun encodeRecord(r: TradeRecord): JsonObject = buildJsonObject {
        put("day", r.day)
        put("side", r.side.name)
        if (r.entry != null) put("entry", r.entry) else put("entry", JsonNull)
        if (r.stop != null) put("stop", r.stop) else put("stop", JsonNull)
        if (r.target != null) put("target", r.target) else put("target", JsonNull)
        if (r.goBarAt != null) put("goBarAt", r.goBarAt) else put("goBarAt", JsonNull)
        put("enteredAt", r.enteredAt)
        if (r.exitedAt != null) put("exitedAt", r.exitedAt) else put("exitedAt", JsonNull)
        if (r.exitSpot != null) put("exitSpot", r.exitSpot) else put("exitSpot", JsonNull)
        if (r.exitReason != null) put("exitReason", r.exitReason) else put("exitReason", JsonNull)
        if (r.pts != null) put("pts", r.pts) else put("pts", JsonNull)
        if (r.livePts != null) put("livePts", r.livePts) else put("livePts", JsonNull)
        put("result", r.result.name)
        put("heldMin", r.heldMin)
        if (r.mfe != null) put("mfe", r.mfe) else put("mfe", JsonNull)
        if (r.mae != null) put("mae", r.mae) else put("mae", JsonNull)
        put("followedPlan", buildJsonObject {
            if (r.followedPlan.inWindow != null) put("inWindow", r.followedPlan.inWindow) else put("inWindow", JsonNull)
            if (r.followedPlan.stopKept != null) put("stopKept", r.followedPlan.stopKept) else put("stopKept", JsonNull)
            put("oneTradeADay", r.followedPlan.oneTradeADay)
            put("allKept", r.followedPlan.allKept)
        })
        put("timeline", buildJsonArray {
            for (step in r.timeline) {
                add(buildJsonObject {
                    put("at", step.at)
                    put("kind", step.kind.name)
                    put("label", step.label)
                    put("text", step.text)
                    if (step.spot != null) put("spot", step.spot) else put("spot", JsonNull)
                    if (step.alertKind != null) put("alertKind", step.alertKind.name) else put("alertKind", JsonNull)
                })
            }
        })
    }

    fun encodeRecords(records: List<TradeRecord>): String = buildJsonArray {
        for (r in records) add(encodeRecord(r))
    }.toString()
}
