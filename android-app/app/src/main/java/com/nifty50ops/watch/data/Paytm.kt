package com.nifty50ops.watch.data

import android.content.Context
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKeys
import com.nifty50ops.watch.engine.istDate
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import java.net.URLEncoder

/**
 * PAYTM MONEY — login and live quotes, READ ONLY.
 *
 * Login: you type the OTP on Paytm's own page inside the app. The request token it returns is
 * exchanged by the app's Vercel endpoint (api/paytm-generate.js), which holds the API secret,
 * so the secret never lives on the phone.
 *
 * Safety: only the READ access token is kept (encrypted, Android Keystore). The order-capable
 * access token is thrown away the moment it arrives, so nothing on this phone can place an
 * order even by mistake.
 */
object Paytm {
    private const val API = "https://developer.paytmmoney.com"
    private const val FILE = "paytm_secure"

    data class Session(val readToken: String, val day: String, val savedAt: Long)

    @Volatile var session: Session? = null; private set
    @Volatile var expired = false; private set

    private fun prefs(ctx: Context) = EncryptedSharedPreferences.create(
        FILE, MasterKeys.getOrCreate(MasterKeys.AES256_GCM_SPEC), ctx,
        EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV, EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
    )

    fun load(ctx: Context) {
        val p = prefs(ctx)
        val t = p.getString("read", null) ?: return
        session = Session(t, p.getString("day", "") ?: "", p.getLong("at", 0))
    }

    /** Logged in with a token from today (Paytm tokens are day-scoped). */
    fun loggedInToday(now: Long = Clock.now()) = session?.day == istDate(now) && !expired

    fun clear(ctx: Context) { prefs(ctx).edit().clear().apply(); session = null }

    /** Step 1: ask the Vercel endpoint for Paytm's login page. */
    fun initLogin(webBase: String): Pair<String, String> {
        val r = Net.postJson("${webBase.trimEnd('/')}/api/paytm-generate", """{"action":"init-session"}""")
        val o = Json.parseToJsonElement(r.body).jsonObject
        val url = o["loginUrl"]?.jsonPrimitive?.content ?: error(o["error"]?.jsonPrimitive?.content ?: "No login URL (HTTP ${r.code})")
        return (o["sessionId"]?.jsonPrimitive?.content ?: "") to url
    }

    /** Step 2: exchange the request token (from Paytm's redirect) for tokens; keep only the read token. */
    fun completeLogin(ctx: Context, webBase: String, sessionId: String, requestToken: String) {
        val body = buildJsonObject { put("action", "complete-auth"); put("sessionId", sessionId); put("requestToken", requestToken) }.toString()
        val r = Net.postJson("${webBase.trimEnd('/')}/api/paytm-generate", body)
        val o = Json.parseToJsonElement(r.body).jsonObject
        val tokens = (o["tokens"] as? JsonObject) ?: o
        val read = tokens["readAccessToken"]?.takeIf { it !is JsonNull }?.jsonPrimitive?.content
            ?: error(listOfNotNull(o["error"]?.jsonPrimitive?.content ?: "No read token in the reply (HTTP ${r.code})",
                o["details"]?.takeIf { it !is JsonNull }?.jsonPrimitive?.content).joinToString(": "))
        val now = Clock.now()
        prefs(ctx).edit().putString("read", read).putString("day", istDate(now)).putLong("at", now).apply()
        session = Session(read, istDate(now), now)
        expired = false
    }

    data class Quote(val id: String, val last: Double, val open: Double?, val oi: Double?, val found: Boolean)

    /** Live quotes, mode FULL. `prefs` like "NSE:13:INDEX", "NSE:3351:EQUITY", "NSE:55328:INDEX_OPT". */
    fun quotes(prefs: List<String>): List<Quote> {
        val token = session?.readToken ?: error("Not logged in")
        val url = "$API/data/v1/price/live?mode=FULL&pref=" + URLEncoder.encode(prefs.joinToString(","), "UTF-8")
        val r = Net.get(url, mapOf("x-jwt-token" to token))
        if (r.code == 401 || r.code == 403) { expired = true; error("Paytm login expired (HTTP ${r.code})") }
        if (r.code >= 400) error("Paytm HTTP ${r.code}: ${r.body.take(120)}")
        val data = Json.parseToJsonElement(r.body).jsonObject["data"] as? JsonArray ?: return emptyList()
        return data.map { e ->
            val q = e.jsonObject
            fun d(k: String) = q[k]?.takeIf { it !is JsonNull }?.jsonPrimitive?.doubleOrNull
            Quote(
                id = q["security_id"]?.jsonPrimitive?.content ?: "",
                last = d("last_price") ?: d("lp") ?: Double.NaN,
                open = (q["ohlc"] as? JsonObject)?.get("open")?.takeIf { it !is JsonNull }?.jsonPrimitive?.doubleOrNull,
                oi = d("oi"),
                found = q["found"]?.jsonPrimitive?.content != "false"
            )
        }
    }
}
