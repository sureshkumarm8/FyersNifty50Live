package com.nifty50ops.watch.engine.manual

import com.nifty50ops.watch.engine.Side
import com.nifty50ops.watch.engine.Tick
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
import kotlinx.serialization.json.longOrNull
import org.junit.Assert.assertEquals
import org.junit.Test
import java.util.zip.GZIPInputStream

/**
 * The native Manual engine must reproduce the web Manual tab's TypeScript exactly:
 * every pipeline snapshot on 6 recorded days (golden-manual/<day>.json.gz) and every unit case
 * (golden-manual/units.json), all produced by scripts/exportManualGolden.ts from the real TS.
 */
class ManualGoldenTest {
    private fun res(p: String) = javaClass.getResourceAsStream(p) ?: error("missing $p — run scripts/exportManualGolden.ts")
    private fun gz(p: String) = GZIPInputStream(res(p)).bufferedReader().readText()
    private val JsonElement?.d get() = if (this == null || this is JsonNull) null else jsonPrimitive.doubleOrNull
    private val JsonElement?.l get() = if (this == null || this is JsonNull) null else jsonPrimitive.longOrNull
    private val JsonElement?.s get() = if (this == null || this is JsonNull) null else jsonPrimitive.content
    private val JsonElement?.i get() = if (this == null || this is JsonNull) null else jsonPrimitive.intOrNull
    private val JsonElement?.b get() = if (this == null || this is JsonNull) null else jsonPrimitive.booleanOrNull
    private fun side(e: JsonElement?) = e.s?.let { Side.valueOf(it) }

    private fun ticks(day: String): List<Tick> = gz("/golden/$day.ticks.jsonl.gz").lines().filter { it.isNotBlank() }.map {
        val o = Json.parseToJsonElement(it).jsonObject
        Tick(o["t"].l!!, o["spot"].d!!, o["oiLadder"].s, o["open"].d, o["adv"].d, o["dec"].d)
    }

    @Test
    fun pipelineMatchesTheWebManualTab() {
        val problems = ArrayList<String>()
        var total = 0
        for (day in listOf("2026-12-11", "2026-12-15", "2026-12-18", "2026-12-22", "2026-12-23", "2026-12-24")) {
            val g = Json.parseToJsonElement(gz("/golden-manual/$day.json.gz")).jsonObject
            val tk = ticks(day)
            var bad = 0
            for (snap in g["snaps"]!!.jsonArray) {
                total++
                val exp = snap.jsonObject
                val act = ManualEngine.snapshot(tk, exp["now"].l!!)
                val d = ManualJson.diff(exp, act?.let { ManualJson.j(it) })
                if (d != null) { if (bad++ == 0) problems += "$day @ ${com.nifty50ops.watch.engine.istClock(exp["now"].l!!, true)}: $d" }
            }
            println("$day: ${g["snaps"]!!.jsonArray.size} snapshots, ${if (bad == 0) "all identical ✓" else "$bad differ ✗"}")
        }
        println("Manual pipeline: $total snapshots compared")
        assertEquals("first mismatch per day:\n" + problems.joinToString("\n"), 0, problems.size)
    }

    @Test
    fun unitCasesMatchTheTypeScript() {
        val u = Json.parseToJsonElement(res("/golden-manual/units.json").bufferedReader().readText()).jsonObject
        val problems = ArrayList<String>()
        fun check(kind: String, i: Int, exp: JsonElement?, act: Any?) { ManualJson.diff(exp, ManualJson.j(act))?.let { if (problems.count { p -> p.startsWith(kind) } < 3) problems += "$kind #$i: $it" } }
        fun arr(k: String) = u[k]!!.jsonArray

        arr("checkTicket").forEachIndexed { i, c ->
            val x = c.jsonObject["in"]!!.jsonObject
            val t = TicketInput(side(x["side"])!!, Product.valueOf(x["product"].s!!), x["entry"].d!!, x["stop"].d, x["target"].d, x["nextWall"].d, x["supportWall"].d,
                x["supportWallOIChangePct"].d, x["qty"].i!!, x["premiumPerPoint"].d, x["premium"].d, x["charges"].d!!, x["tradesToday"].i!!, x["maxTradesPerDay"].i!!, x["plannedPts"].d!!)
            check("checkTicket", i, c.jsonObject["out"], ManualEngine.checkTicket(t))
        }
        arr("leanWall").forEachIndexed { i, c -> val x = c.jsonObject["in"]!!.jsonObject; check("leanWall", i, c.jsonObject["out"], ManualEngine.leanWall(side(x["side"])!!, x["entry"].d, x["stop"].d)) }
        arr("quickPlan").forEachIndexed { i, c ->
            val x = c.jsonObject["in"]!!.jsonObject
            val bars = x["bars"]!!.jsonArray.map { it.jsonObject["h"].d!! to it.jsonObject["l"].d!! }
            check("quickPlan", i, c.jsonObject["out"], ManualEngine.quickPlan(side(x["side"])!!, x["spot"].d, bars, x["nextWall"].d))
        }
        arr("entryGate").forEachIndexed { i, c ->
            val x = c.jsonObject["in"]!!.jsonObject
            val ctx = x["context"]!!.jsonObject
            val context = ContextResult(ctx["checks"]!!.jsonArray.map { val o = it.jsonObject; ContextCheck(o["id"].s!!, o["question"].s!!, Lean.valueOf(o["lean"].s!!), o["detail"].s!!) },
                ctx["against"].i!!, ctx["forCount"].i!!, ctx["summary"].s!!)
            check("entryGate", i, c.jsonObject["out"], ManualEngine.entryGate(side(x["side"])!!, x["now"].l!!, x["entry"].d, x["stop"].d, x["target"].d, context, x["ladderNow"].s, x["ladderAgo"].s, emptyList()))
        }
        arr("stopGuard").forEachIndexed { i, c ->
            val x = c.jsonObject["in"]!!.jsonObject
            val w = (x["w"] as? JsonObject)?.let { WatchedTrade(side(it["side"])!!, it["entry"].d, it["stop"].d, it["target"].d, it["at"].l) }
            val bar = (x["bar"] as? JsonObject)?.let { it["t"].l!! to it["c"].d!! }
            check("stopGuard", i, c.jsonObject["out"], ManualEngine.stopGuard(w, bar, x["spot"].d, x["now"].l!!))
        }
        arr("dayLock").forEachIndexed { i, c ->
            val x = c.jsonObject["in"]!!.jsonObject
            val rec = (x["record"] as? JsonArray)?.map { val o = it.jsonObject; DayRecordTrade(o["date"].s!!, o["net"].d, o["gross"].d) }
            check("dayLock", i, c.jsonObject["out"], ManualEngine.dayLock(x["today"].s!!, rec, x["stopHit"].b!!))
        }
        arr("marketPhase").forEachIndexed { i, c -> val x = c.jsonObject["in"]!!.jsonObject; check("marketPhase", i, c.jsonObject["out"], ManualEngine.marketPhase(x["m"].i!!, x["wd"].i!!)) }
        arr("onTrack").forEachIndexed { i, c ->
            val trades = c.jsonObject["in"]!!.jsonObject["trades"]!!.jsonArray.map {
                val o = it.jsonObject
                RecordTrade(o["date"].s!!, side(o["side"]), o["net"].d, o["gross"].d, o["spotPts"].d, o["rulesKept"].i!!, o["rulesBroken"].i!!, (o["brokenRules"] as? JsonArray)?.map { r -> r.s!! }, o["exitDriver"].s)
            }
            check("onTrack", i, c.jsonObject["out"], ManualEngine.onTrack(trades))
        }
        val t24 = ticks("2026-12-24")
        arr("journal").forEachIndexed { i, c ->
            val o = c.jsonObject
            val fills = ManualEngine.parseExecutedOrders(o["in"]!!.jsonObject["text"].s!!)
            check("journal.fills", i, o["fills"], fills)
            val trips = ManualEngine.pairRoundTrips(fills)
            check("journal.trips", i, o["trips"], trips)
            o["per"]!!.jsonArray.forEachIndexed { k, pe ->
                val p = pe.jsonObject
                val trip = trips[k]
                val exc = ManualEngine.measureExcursion(trip, "2026-12-24", t24)
                check("journal.exc", i, p["exc"], exc)
                val stop = if (trip.view == Side.LONG) (exc.spotIn ?: 25400.0) - 25 else if (trip.view == Side.SHORT) (exc.spotIn ?: 25400.0) + 25 else null
                val rules = ManualEngine.scoreRules(trip, k + 1, stop, exc.spotIn, if (k % 2 == 0) true else null)
                check("journal.rules", i, p["rules"], rules)
                check("journal.rulesText", i, p["rulesText"], ManualEngine.rulesText(rules))
                check("journal.stopProblem", i, p["stopProblem"], listOf(
                    ManualEngine.stopProblem(trip.view, exc.spotIn, stop), ManualEngine.stopProblem(trip.view, exc.spotIn, null),
                    ManualEngine.stopProblem(trip.view, exc.spotIn, if (trip.view == Side.LONG) (exc.spotIn ?: 0.0) + 5 else (exc.spotIn ?: 0.0) - 5)))
                check("journal.rows", i, p["rows"], listOf(
                    ManualEngine.journalRow("2026-12-24", k + 1, trip, exc, JournalOpts(81.23, "FADE", stop, "PLAN", ManualEngine.rulesText(rules), "lesson $k", Feelings(2, if (k % 2 == 1) null else 4, 2, "calm"))),
                    ManualEngine.journalRow("2026-12-24", k + 1, trip, exc, JournalOpts(null, "", null, "", "", "", Feelings(null, null, null, "")))))
                check("journal.missing", i, p["missing"], listOf(
                    ManualEngine.missingFields(MissingInput(stop, "FADE", "PLAN", 2, 3, 2, "x", 81.23)),
                    ManualEngine.missingFields(MissingInput(null, "", "", null, null, null, "", null))))
            }
        }
        val counts = u.entries.joinToString(", ") { "${it.key} ${it.value.jsonArray.size}" }
        println("unit cases: $counts")
        assertEquals("unit mismatches:\n" + problems.joinToString("\n"), 0, problems.size)
    }
}
