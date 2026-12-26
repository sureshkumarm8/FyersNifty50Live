package com.nifty50ops.watch.data

import com.nifty50ops.watch.engine.Side
import com.nifty50ops.watch.engine.Watcher
import com.nifty50ops.watch.engine.istDate
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.longOrNull
import kotlinx.serialization.json.put
import kotlin.random.Random

/**
 * THE WIRE FORMAT of SYNC_PROTOCOL.md v1, in one pure place (no Android, no network), so it can be
 * tested against the real Vercel handler: SyncWireContractTest writes these payloads to
 * build/sync-contract/android.json and ml/syncContract.test.ts feeds them to api/_opsRemote.js;
 * the Mac's events come back the other way (mac.json) and are applied here with [apply].
 */
object SyncWire {
    fun event(type: String, data: JsonObject, at: Long, deviceId: String, rnd: Random = Random.Default): JsonObject = buildJsonObject {
        put("id", "$at-phone-${rnd.nextInt(0, 46656).toString(36).padStart(4, '0')}") // 36^4 = 46656
        put("v", 1)
        put("day", istDate(at))
        put("at", at)
        put("device", "phone")
        put("deviceId", deviceId)
        put("type", type)
        put("data", data)
    }

    fun go(side: Side, wall: Double, entry: Double, stop: Double, target: Double, barAt: Long): JsonObject = buildJsonObject {
        put("side", side.name); put("wall", wall); put("entry", entry); put("stop", stop); put("target", target); put("barAt", barAt)
    }

    fun tradeOpen(side: Side, entry: Double?, stop: Double?, target: Double?, loggedAt: Long): JsonObject = buildJsonObject {
        put("side", side.name); put("entry", entry); put("stop", stop); put("target", target); put("loggedAt", loggedAt)
    }

    fun tradeClose(loggedAt: Long, closedAt: Long): JsonObject = buildJsonObject { put("loggedAt", loggedAt); put("closedAt", closedAt) }

    /** v1.2 GO_SKIP: trader tapped Skip on today's GO. reason is <= 200 chars or null. */
    fun goSkip(side: Side, barAt: Long, reason: String? = null): JsonObject = buildJsonObject {
        put("side", side.name)
        put("barAt", barAt)
        if (reason == null) put("reason", JsonNull) else put("reason", reason.take(200))
    }

    fun feed(live: Boolean, lastTickAt: Long?, ticks: Int): JsonObject = buildJsonObject { put("live", live); put("lastTickAt", lastTickAt); put("ticks", ticks) }

    fun decision(state: String, title: String): JsonObject = buildJsonObject { put("state", state); put("title", title) }

    /** The server accepts decision null or {state,title}; a missing key is rejected (400). */
    fun presence(deviceId: String, at: Long, feed: JsonObject, decision: JsonObject?, app: String = "android"): JsonObject = buildJsonObject {
        put("device", "phone"); put("deviceId", deviceId); put("at", at); put("feed", feed)
        put("decision", decision ?: JsonNull); put("app", app)
    }

    fun ticks(day: String, count: Int, gzipBase64: String): JsonObject = buildJsonObject {
        put("day", day); put("device", "phone"); put("encoding", "gzip-base64"); put("count", count); put("body", gzipBase64)
    }

    /**
     * v1.1 JOURNAL_TRADE: a journal trade saved on the phone, in the fields of the Mac's own manual.jsonl
     * TRADE row (the Mac writes it as {event:'TRADE', ...data, source:'phone'}).
     */
    fun journalTrade(
        trip: com.nifty50ops.watch.engine.manual.RoundTrip, ex: com.nifty50ops.watch.engine.manual.Excursion,
        charges: Double?, stop: Double?, feelings: com.nifty50ops.watch.engine.manual.Feelings,
        setupType: String?, setup: String?, confirmed: Boolean?, exitDriver: String?, exitNote: String?,
        rules: List<com.nifty50ops.watch.engine.manual.RuleCheck>, lesson: String?, row: String
    ): JsonObject = buildJsonObject {
        put("instrument", trip.instrument); put("strike", trip.strike); put("optionType", trip.optionType); put("view", trip.view?.name)
        put("product", trip.product); put("qty", trip.qty); put("entryTime", trip.entryTime); put("exitTime", trip.exitTime)
        put("entryPrice", trip.entryPrice); put("exitPrice", trip.exitPrice); put("gross", trip.gross); put("heldSec", trip.heldSec)
        put("excursion", buildJsonObject { put("spotIn", ex.spotIn); put("spotOut", ex.spotOut); put("mfe", ex.mfe); put("mae", ex.mae); put("samples", ex.samples) })
        put("charges", charges); put("stop", stop)
        put("feelings", buildJsonObject { put("before", feelings.before); put("worst", feelings.worst); put("after", feelings.after); put("words", feelings.words) })
        put("setupType", setupType); put("setup", setup); put("confirmed", confirmed); put("exitDriver", exitDriver); put("exitNote", exitNote)
        put("rules", kotlinx.serialization.json.buildJsonArray { rules.forEach { r -> add(buildJsonObject { put("rule", r.rule); put("ok", r.ok); put("note", r.note) }) } })
        put("lesson", lesson); put("row", row.take(2000))
    }

    enum class Applied { NONE, GO, TICKET, SKIP }

    /** Merge rules 1–3 (+ v1.2 GO_SKIP) for one incoming event. A malformed event is skipped (NONE), never throwing. */
    fun apply(w: Watcher, ev: JsonObject, now: Long): Applied {
        val type = ev["type"]?.jsonPrimitive?.content ?: return Applied.NONE
        val data = ev["data"] as? JsonObject ?: return Applied.NONE
        fun num(k: String) = data[k]?.takeIf { it !is JsonNull }?.jsonPrimitive?.doubleOrNull
        fun long(k: String) = data[k]?.takeIf { it !is JsonNull }?.jsonPrimitive?.longOrNull
        val side = data["side"]?.jsonPrimitive?.content?.let { s -> runCatching { Side.valueOf(s) }.getOrNull() }
        return when (type) {
            "GO" -> {
                if (side == null) return Applied.NONE
                val ok = w.adoptGo(side, num("wall") ?: return Applied.NONE, num("entry") ?: return Applied.NONE,
                    num("stop") ?: return Applied.NONE, num("target") ?: return Applied.NONE, long("barAt") ?: return Applied.NONE, now)
                if (ok) Applied.GO else Applied.NONE
            }
            "TRADE_OPEN" -> {
                if (side == null) return Applied.NONE
                if (w.adoptTicket(side, num("entry"), num("stop"), num("target"), long("loggedAt") ?: return Applied.NONE)) Applied.TICKET else Applied.NONE
            }
            "TRADE_CLOSE" -> if (w.closeTicketAt(long("loggedAt") ?: return Applied.NONE)) Applied.TICKET else Applied.NONE
            "GO_SKIP" -> {
                val barAt = long("barAt") ?: return Applied.NONE
                if (w.skipGo(barAt)) Applied.SKIP else Applied.NONE
            }
            else -> Applied.NONE
        }
    }
}
