package com.nifty50ops.watch.data

import android.content.Context
import com.nifty50ops.watch.engine.Side
import com.nifty50ops.watch.engine.istDate
import com.nifty50ops.watch.engine.manual.RecordTrade
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import java.io.File

/**
 * THE PHONE'S MANUAL JOURNAL — files/journal/<day>.manual.jsonl, the same row shapes as the Mac's
 * ~/TradingJournal/<day>/manual.jsonl: TICKET rows (Plan the trade) and TRADE rows (journal form:
 * Kite fills + review). Works with no Mac; with sync on, TRADE rows also go to the Mac (JOURNAL_TRADE)
 * and the Mac's own trades come back in the 'journal' report, merged here for "On track?".
 */
object ManualStore {
    private fun dir(ctx: Context) = File(ctx.filesDir, "journal").apply { mkdirs() }
    private fun file(ctx: Context, day: String) = File(dir(ctx), "$day.manual.jsonl")

    @Synchronized fun append(ctx: Context, day: String, row: JsonObject) { file(ctx, day).appendText(row.toString() + "\n") }

    fun rows(ctx: Context, day: String): List<JsonObject> {
        val f = file(ctx, day); if (!f.exists()) return emptyList()
        return f.readLines().mapNotNull { runCatching { Json.parseToJsonElement(it).jsonObject }.getOrNull() }
    }

    fun ticketsToday(ctx: Context, now: Long = Clock.now()) = rows(ctx, istDate(now)).count { it.s("event") == "TICKET" }

    /** Every TRADE row on the phone as a RecordTrade (newest day first). */
    fun phoneRecord(ctx: Context): List<RecordTrade> =
        (dir(ctx).list()?.filter { it.endsWith(".manual.jsonl") }?.sortedDescending() ?: emptyList()).flatMap { name ->
            val day = name.removeSuffix(".manual.jsonl")
            rows(ctx, day).filter { it.s("event") == "TRADE" }.map { r -> fromTradeRow(day, r) }
        }

    /** A manual.jsonl TRADE row → RecordTrade (as ops/manualRecord.mjs reads the Mac's). */
    fun fromTradeRow(day: String, r: JsonObject): RecordTrade {
        val view = r.s("view")?.let { runCatching { Side.valueOf(it) }.getOrNull() }
        val ex = r["excursion"] as? JsonObject
        val spotIn = ex.d("spotIn"); val spotOut = ex.d("spotOut")
        val spotPts = if (spotIn != null && spotOut != null && view != null) Math.round((if (view == Side.LONG) spotOut - spotIn else spotIn - spotOut) * 10) / 10.0 else null
        val gross = r.d("gross"); val charges = r.d("charges")
        val rules = (r["rules"] as? JsonArray)?.map { it.jsonObject } ?: emptyList()
        return RecordTrade(
            date = day, side = view, net = if (gross != null && charges != null) Math.round((gross - charges) * 100) / 100.0 else null,
            gross = if (charges == null) gross else null, spotPts = spotPts,
            rulesKept = rules.count { it["ok"]?.takeIf { e -> e !is JsonNull }?.jsonPrimitive?.booleanOrNull == true },
            rulesBroken = rules.count { it["ok"]?.takeIf { e -> e !is JsonNull }?.jsonPrimitive?.booleanOrNull == false },
            brokenRules = rules.filter { it["ok"]?.takeIf { e -> e !is JsonNull }?.jsonPrimitive?.booleanOrNull == false }.mapNotNull { it.s("rule") },
            exitDriver = r.s("exitDriver")
        )
    }

    /** The Mac's 'journal' report (ops/manualRecord.mjs rows) → RecordTrade. */
    fun macRecord(reportBody: String?): List<Pair<String, RecordTrade>> = runCatching {
        Json.parseToJsonElement(reportBody ?: "[]").jsonArray.map { e ->
            val o = e.jsonObject
            val key = "${o.s("date")} ${(o.s("entryTime") ?: "").take(5)}"
            key to RecordTrade(
                o.s("date") ?: "", o.s("side")?.let { runCatching { Side.valueOf(it) }.getOrNull() }, o.d("net"), o.d("gross"), o.d("spotPts"),
                o["rulesKept"]?.takeIf { it !is JsonNull }?.jsonPrimitive?.intOrNull ?: 0, o["rulesBroken"]?.takeIf { it !is JsonNull }?.jsonPrimitive?.intOrNull ?: 0,
                (o["brokenRules"] as? JsonArray)?.mapNotNull { it.takeIf { x -> x !is JsonNull }?.jsonPrimitive?.content }, o.s("exitDriver")
            )
        }
    }.getOrDefault(emptyList())

    /** Phone + Mac trades, one per (date, entry HH:MM); the Mac's copy wins (it is the journal of record). */
    fun mergedRecord(ctx: Context, macReportBody: String?): List<RecordTrade> {
        val mac = macRecord(macReportBody)
        val keys = mac.map { it.first }.toSet()
        val phone = dir(ctx).list()?.filter { it.endsWith(".manual.jsonl") }?.flatMap { name ->
            val day = name.removeSuffix(".manual.jsonl")
            rows(ctx, day).filter { it.s("event") == "TRADE" }.map { r -> "$day ${(r.s("entryTime") ?: "").take(5)}" to fromTradeRow(day, r) }
        } ?: emptyList()
        return (mac.map { it.second } + phone.filter { it.first !in keys }.map { it.second }).sortedByDescending { it.date }
    }

    private fun JsonObject?.s(k: String) = this?.get(k)?.takeIf { it !is JsonNull }?.jsonPrimitive?.content
    private fun JsonObject?.d(k: String) = this?.get(k)?.takeIf { it !is JsonNull }?.jsonPrimitive?.doubleOrNull
    @Suppress("unused") private fun JsonElement.i() = jsonPrimitive.intOrNull
}
