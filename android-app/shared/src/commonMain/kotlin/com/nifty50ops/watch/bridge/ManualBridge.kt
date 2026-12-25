package com.nifty50ops.watch.bridge

import com.nifty50ops.watch.engine.Side
import com.nifty50ops.watch.engine.istDate
import com.nifty50ops.watch.engine.manual.RecordTrade
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.doubleOrNull
import kotlin.math.abs
import kotlin.math.round

/** iOS ↔ Kotlin bridge for manual journal storage. JSON in/out for TICKET and TRADE rows. */
object ManualBridge {
    fun parseTradeRow(day: String, rowJson: String): RecordTrade? = runCatching {
        val r = Json.parseToJsonElement(rowJson).jsonObject
        val view = r.s("view")?.let { runCatching { Side.valueOf(it) }.getOrNull() }
        val ex = r["excursion"] as? JsonObject
        val spotIn = ex.d("spotIn")
        val spotOut = ex.d("spotOut")
        val spotPts = if (spotIn != null && spotOut != null && view != null) {
            round((if (view == Side.LONG) spotOut - spotIn else spotIn - spotOut) * 10) / 10.0
        } else null
        val gross = r.d("gross")
        val charges = r.d("charges")
        val rules = (r["rules"] as? JsonArray)?.mapNotNull { e ->
            val o = e.jsonObject
            val ok = o["ok"]?.takeIf { it !is JsonNull }?.jsonPrimitive?.booleanOrNull ?: false
            val rule = o.s("rule")
            Pair(ok, rule)
        } ?: emptyList()

        RecordTrade(
            date = day,
            side = view,
            net = if (gross != null && charges != null) round((gross - charges) * 100) / 100.0 else null,
            gross = if (charges == null) gross else null,
            spotPts = spotPts,
            rulesKept = rules.count { it.first },
            rulesBroken = rules.count { !it.first },
            brokenRules = rules.filter { !it.first }.mapNotNull { it.second },
            exitDriver = r.s("exitDriver")
        )
    }.getOrNull()

    private fun JsonObject?.s(k: String) = this?.get(k)?.takeIf { it !is JsonNull }?.jsonPrimitive?.content
    private fun JsonObject?.d(k: String) = this?.get(k)?.takeIf { it !is JsonNull }?.jsonPrimitive?.doubleOrNull
}


