package com.nifty50ops.watch.engine

import com.nifty50ops.watch.data.Options
import com.nifty50ops.watch.data.oiLadder
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.boolean
import kotlinx.serialization.json.double
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Test

/** The phone's OI ladder must be byte-identical to services/oiWalls.ts computeOiWalls (400 generated cases, incl. toFixed ties). */
class OiLadderTest {
    @Test
    fun matchesTypeScriptComputeOiWalls() {
        val cases = Json.parseToJsonElement(javaClass.getResourceAsStream("/golden/ladder-cases.json")!!.bufferedReader().readText()).jsonArray
        var bad = 0
        for (c in cases) {
            val o = c.jsonObject
            val rows = o["rows"]!!.jsonArray.map { r -> val a = r.jsonArray
                Options.Contract("x", a[0].jsonPrimitive.double, a[1].jsonPrimitive.boolean) to (if (a[2] is JsonNull) null else a[2].jsonPrimitive.double) }
            val mine = oiLadder(rows, o["spot"]!!.jsonPrimitive.double)
            if (mine != o["ladder"]!!.jsonPrimitive.content) { if (bad++ < 3) println("expected ${o["ladder"]}\n     got $mine") }
        }
        assertEquals("ladder mismatches", 0, bad)
    }
}
