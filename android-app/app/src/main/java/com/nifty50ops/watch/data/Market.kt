package com.nifty50ops.watch.data

import android.content.Context
import com.nifty50ops.watch.engine.Tick
import com.nifty50ops.watch.engine.istDate
import com.nifty50ops.watch.engine.istMinutes
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.longOrNull
import kotlinx.serialization.json.put
import java.io.File
import java.math.BigDecimal
import java.math.RoundingMode
import java.net.URL

/** Nifty 50 constituents (assets/nifty50.json, from constants/paytmMappings — the same 48 the web app reads). */
object Stocks {
    @Volatile private var ids: List<String> = emptyList()
    fun ids(ctx: Context): List<String> {
        if (ids.isEmpty()) ids = Json.parseToJsonElement(ctx.assets.open("nifty50.json").bufferedReader().readText()).jsonArray.map { it.jsonObject["id"]!!.jsonPrimitive.content }
        return ids
    }
}

/**
 * Weekly NIFTY option contracts, found from Paytm's public scrip master (15 MB CSV, read once a
 * day and cached): rows whose symbol starts "NIFTY-" on NSE, nearest expiry that has not passed.
 * (The web cron's own parser reads the wrong CSV columns; this one reads them by header name.)
 */
object Options {
    data class Contract(val id: String, val strike: Double, val ce: Boolean)
    @Volatile var expiry: String? = null; private set
    @Volatile private var contracts: List<Contract> = emptyList()

    private fun cache(ctx: Context) = File(ctx.filesDir, "options-cache.json")

    fun ensure(ctx: Context, now: Long) {
        val today = istDate(now)
        if (contracts.isNotEmpty() && (expiry ?: "") >= today) return
        val f = cache(ctx)
        if (f.exists()) runCatching {
            val o = Json.parseToJsonElement(f.readText()).jsonObject
            val exp = o["expiry"]!!.jsonPrimitive.content
            if (o["day"]!!.jsonPrimitive.content == today && exp >= today) {
                expiry = exp
                contracts = o["c"]!!.jsonArray.map { it.jsonArray.let { a -> Contract(a[0].jsonPrimitive.content, a[1].jsonPrimitive.doubleOrNull!!, a[2].jsonPrimitive.content == "C") } }
                return
            }
        }
        download(ctx, today)
    }

    private fun download(ctx: Context, today: String) {
        val byExpiry = HashMap<String, MutableList<Contract>>()
        URL("https://developer.paytmmoney.com/data/v1/scrips/option_security_master.csv").openStream().bufferedReader().useLines { lines ->
            var idx: Map<String, Int>? = null
            for (line in lines) {
                val cols = line.split("\",\"").map { it.trim('"') }
                if (idx == null) { idx = cols.withIndex().associate { (i, c) -> c to i }; continue }
                val sym = cols.getOrNull(idx["symbol"] ?: 1) ?: continue
                if (!sym.startsWith("NIFTY-")) continue
                if (cols.getOrNull(idx["exchange"] ?: 8) != "NSE") continue
                val exp = cols.getOrNull(idx["expiry_date"] ?: 11)?.take(10) ?: continue
                if (exp < today) continue
                val strike = cols.getOrNull(idx["strike_price"] ?: 12)?.toDoubleOrNull() ?: continue
                val ce = sym.endsWith("-CE"); if (!ce && !sym.endsWith("-PE")) continue
                byExpiry.getOrPut(exp) { ArrayList() }.add(Contract(cols[0], strike, ce))
            }
        }
        val exp = byExpiry.keys.minOrNull() ?: error("No NIFTY options found in the scrip master")
        expiry = exp
        contracts = byExpiry[exp]!!.sortedBy { it.strike }
        cache(ctx).writeText(buildJsonObject {
            put("day", today); put("expiry", exp)
            put("c", buildJsonArray { contracts.forEach { c -> add(buildJsonArray { add(kotlinx.serialization.json.JsonPrimitive(c.id)); add(kotlinx.serialization.json.JsonPrimitive(c.strike)); add(kotlinx.serialization.json.JsonPrimitive(if (c.ce) "C" else "P")) }) } })
        }.toString())
    }

    /** ATM ± 20 strikes (± 1000 pts), as the web app fetches. */
    fun around(spot: Double): List<Contract> {
        val atm = Math.round(spot / 50) * 50.0
        return contracts.filter { Math.abs(it.strike - atm) <= 1000 }
    }

    fun count() = contracts.size
}

/**
 * services/oiWalls.ts computeOiWalls → the OI ladder string "strike:putOI/callOI;..." in lakh to one
 * decimal (JS toFixed(1): exact binary value, ties up), strikes within ±500 of ATM.
 */
fun oiLadder(rows: List<Pair<Options.Contract, Double?>>, spot: Double, reach: Double = 500.0, step: Double = 50.0): String {
    val byStrike = java.util.TreeMap<Double, DoubleArray>() // [putOI, callOI]
    for ((c, oi) in rows) {
        val r = byStrike.getOrPut(c.strike) { DoubleArray(2) }
        if (c.ce) r[1] += oi ?: 0.0 else r[0] += oi ?: 0.0
    }
    val atm = Math.round(spot / step) * step
    fun lakh(v: Double) = BigDecimal(v / 1e5).setScale(1, RoundingMode.HALF_UP).toPlainString()
    fun strikeText(s: Double) = if (s == Math.floor(s)) s.toLong().toString() else s.toString()
    return byStrike.entries.filter { Math.abs(it.key - atm) <= reach }.joinToString(";") { "${strikeText(it.key)}:${lakh(it.value[0])}/${lakh(it.value[1])}" }
}

/** Today's readings on disk (files/ticks/<date>.jsonl, the same fields as ~/TradingJournal ticks.jsonl). */
object TickStore {
    private fun file(ctx: Context, day: String) = File(File(ctx.filesDir, "ticks").apply { mkdirs() }, "$day.jsonl")

    fun append(ctx: Context, t: Tick) {
        val line = buildJsonObject {
            put("t", t.t); put("spot", t.spot); put("oiLadder", t.oiLadder)
            t.open?.let { put("open", it) }; t.adv?.let { put("adv", it) }; t.dec?.let { put("dec", it) }
        }.toString()
        file(ctx, istDate(t.t)).appendText(line + "\n")
    }

    fun read(ctx: Context, day: String): List<Tick> {
        val f = file(ctx, day); if (!f.exists()) return emptyList()
        return f.readLines().mapNotNull { l ->
            runCatching {
                val o = Json.parseToJsonElement(l).jsonObject
                fun d(k: String) = o[k]?.takeIf { it !is JsonNull }?.jsonPrimitive?.doubleOrNull
                Tick(o["t"]!!.jsonPrimitive.longOrNull!!, d("spot")!!, o["oiLadder"]?.takeIf { it !is JsonNull }?.jsonPrimitive?.content, d("open"), d("adv"), d("dec"))
            }.getOrNull()
        }
    }

    fun days(ctx: Context): List<String> = File(ctx.filesDir, "ticks").list()?.filter { it.endsWith(".jsonl") }?.map { it.removeSuffix(".jsonl") }?.sorted() ?: emptyList()
}

/**
 * ONE READING: Nifty + 48 stocks (breadth) + options around ATM (OI ladder), two parallel-safe calls.
 * open  = the index's official open (only from 09:15, as dayOpen.ts rememberNiftyOpen)
 * adv/dec = constituents above / below their own official open ("since the open", independent of
 *           when the app was started; the web counts against its first reading of the session)
 */
object LiveFeed {
    data class Result(val tick: Tick?, val error: String?, val ms: Long)

    fun read(ctx: Context): Result {
        val started = System.currentTimeMillis()
        return try {
            val now = Clock.now()
            Options.ensure(ctx, now)
            val stockIds = Stocks.ids(ctx)
            val base = Paytm.quotes(listOf("NSE:13:INDEX") + stockIds.map { "NSE:$it:EQUITY" })
            val idx = base.firstOrNull { it.id == "13" } ?: error("No Nifty quote")
            val spot = idx.last
            if (!(spot > 0)) error("Nifty price missing")
            var adv = 0; var dec = 0
            for (q in base) if (q.id != "13" && q.found && q.open != null && q.open > 0 && q.last > 0) { if (q.last > q.open) adv++ else if (q.last < q.open) dec++ }
            val opts = Options.around(spot)
            val oq: Map<String, Paytm.Quote> = if (opts.isEmpty()) emptyMap() else Paytm.quotes(opts.map { "NSE:${it.id}:INDEX_OPT" }).associateBy { it.id }
            val ladder = if (oq.isEmpty()) null else oiLadder(opts.map { it to oq[it.id]?.oi }, spot).ifEmpty { null }
            val open = idx.open?.takeIf { it > 0 && istMinutes(now) >= 9 * 60 + 15 }
            Result(Tick(now, spot, ladder, open, adv.toDouble(), dec.toDouble()), null, System.currentTimeMillis() - started)
        } catch (e: Exception) {
            Result(null, e.message ?: e.javaClass.simpleName, System.currentTimeMillis() - started)
        }
    }
}
