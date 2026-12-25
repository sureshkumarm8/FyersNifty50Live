package com.nifty50ops.watch.data

import android.content.Context
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKeys
import com.nifty50ops.watch.engine.istDate
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.longOrNull
import kotlinx.serialization.json.put
import java.io.File
import java.util.UUID
import java.util.zip.GZIPOutputStream
import kotlin.math.abs
import kotlin.random.Random

/**
 * Device sync v1 protocol client (single-threaded, best-effort, never throws to callers).
 * - Base URL = Prefs.DEFAULT_WEB (the sync hub is Vercel even when web screens point at the Mac)
 * - OPS key stored encrypted (EncryptedSharedPreferences, same as Paytm.kt, separate file)
 * - deviceId = random UUID saved once (plain SharedPreferences)
 * - All network calls on IO, never on watcher thread
 * - Track lastSyncAt, lastError for UI
 */
object Sync {
    private const val SECURE_FILE = "sync_secure"
    private const val PLAIN_FILE = "sync_prefs"
    private const val DEVICE_ID_KEY = "deviceId"
    private const val OPS_KEY_SECRET = "ops_key"
    private const val LAST_SYNC_KEY = "lastSyncAt"
    private const val LAST_ERROR_KEY = "lastError"
    private const val EVENTS_NEXT_KEY = "eventsNext"

    @Volatile var lastSyncAt = 0L; private set
    @Volatile var lastError: String? = null; private set
    private var appCtx: Context? = null
    private var cachedDeviceId: String? = null
    /** The key in memory: opening EncryptedSharedPreferences costs Keystore work on every call. */
    @Volatile private var cachedKey: String? = null
    @Volatile private var keyLoaded = false
    /** Event ids already returned today (the protocol's per-day dedupe; the cursor alone can repeat on a retry). */
    private val seenIds = HashSet<String>()
    private var seenDay: String? = null
    private const val TIMEOUT_MS = 8_000

    fun init(ctx: Context) {
        appCtx = ctx.applicationContext
        lastSyncAt = plainPrefs(ctx).getLong(LAST_SYNC_KEY, 0)
        lastError = plainPrefs(ctx).getString(LAST_ERROR_KEY, null)
    }

    private fun securePrefs(ctx: Context) = EncryptedSharedPreferences.create(
        SECURE_FILE, MasterKeys.getOrCreate(MasterKeys.AES256_GCM_SPEC), ctx,
        EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
        EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
    )

    private fun plainPrefs(ctx: Context) = ctx.getSharedPreferences(PLAIN_FILE, Context.MODE_PRIVATE)

    /** True if OPS key is configured and sync is ready. */
    fun configured(ctx: Context): Boolean = !getKey(ctx).isNullOrBlank()

    /**
     * Set the OPS key (called from settings when user enters it).
     * Returns true on success, false otherwise.
     */
    fun setKey(ctx: Context, key: String): Boolean {
        return try {
            securePrefs(ctx).edit().putString(OPS_KEY_SECRET, key).apply()
            cachedKey = key; keyLoaded = true
            true
        } catch (e: Exception) {
            false
        }
    }

    fun getKey(ctx: Context): String? {
        if (keyLoaded) return cachedKey
        return try {
            securePrefs(ctx).getString(OPS_KEY_SECRET, null).also { cachedKey = it; keyLoaded = true }
        } catch (e: Exception) {
            null
        }
    }

    /** Forget the key (settings → Clear). */
    fun clearKey(ctx: Context) {
        runCatching { securePrefs(ctx).edit().remove(OPS_KEY_SECRET).apply() }
        cachedKey = null; keyLoaded = true
    }

    /**
     * Test the saved key against the Vercel hub (one presence GET) and say what is wrong in plain words.
     * Blocking: call on IO. Never includes the key in the message.
     */
    fun verify(ctx: Context): Pair<Boolean, String> {
        val key = getKey(ctx) ?: return false to "No key saved."
        return try {
            val r = Net.get(Prefs.DEFAULT_WEB.trimEnd('/') + "/api/ops-remote?action=presence", mapOf("x-ops-key" to key), timeoutMs = TIMEOUT_MS)
            val err = runCatching { Json.parseToJsonElement(r.body).jsonObject["error"]?.jsonPrimitive?.content }.getOrNull()
            when {
                r.code == 200 -> { updateSync(); true to "Vercel accepts the key ✅ Sync is ready." }
                r.code == 503 -> false to "Saved. Vercel has no OPS_PUSH_KEY yet: add it in Vercel → Settings → Environment Variables, then Redeploy."
                r.code == 401 -> false to "Saved, but Vercel rejects this key: it must be exactly the Mac's OPS_PUSH_KEY (.env.local)."
                else -> false to "Saved. Vercel answered HTTP ${r.code}${err?.let { ": $it" } ?: ""}."
            }
        } catch (e: Exception) {
            false to "Saved. Could not reach Vercel (${e.javaClass.simpleName}); check the connection."
        }
    }

    /**
     * Re-read today's whole event log on the next poll. Called when live watching (re)starts: the engine
     * is rebuilt from the tick file, which does not contain a GO or trade adopted from the Mac; the merge
     * rules are idempotent, so applying today's events again restores them (review fix).
     */
    @Synchronized fun resetCursor(ctx: Context) {
        plainPrefs(ctx).edit().remove("${EVENTS_NEXT_KEY}_day").remove("${EVENTS_NEXT_KEY}_seq").apply()
        seenIds.clear(); seenDay = null
    }

    private fun getDeviceId(ctx: Context): String {
        cachedDeviceId?.let { return it }
        val p = plainPrefs(ctx)
        var id = p.getString(DEVICE_ID_KEY, null)
        if (id == null) {
            id = UUID.randomUUID().toString()
            p.edit().putString(DEVICE_ID_KEY, id).apply()
        }
        cachedDeviceId = id
        return id
    }

    /**
     * Post an event (GO, TRADE_OPEN, TRADE_CLOSE).
     * Returns the seq number on success, null on failure.
     * Never throws or logs the key.
     */
    fun postEvent(ctx: Context, type: String, data: JsonObject): Int? {
        return try {
            val key = getKey(ctx) ?: return null
            if (!configured(ctx)) return null
            val now = Clock.now()
            val day = istDate(now)
            val event = SyncWire.event(type, data, now, getDeviceId(ctx))
            val body = buildJsonObject { put("event", event) }.toString()
            if (body.length > 4000) return null  // reject oversized events
            val url = Prefs.DEFAULT_WEB.trimEnd('/') + "/api/ops-remote?action=event"
            val resp = Net.postJson(url, body, mapOf("x-ops-key" to key), timeoutMs = TIMEOUT_MS)
            if (resp.code != 200) {
                updateError("postEvent: HTTP ${resp.code}")
                return null
            }
            val reply = Json.parseToJsonElement(resp.body).jsonObject
            val seq = reply["seq"]?.jsonPrimitive?.longOrNull?.toInt()
            if (seq != null) updateSync()
            seq
        } catch (e: Exception) {
            updateError(e.javaClass.simpleName)
            null
        }
    }

    /**
     * Poll events from the server for today.
     * - Keeps per-day 'next' cursor persisted
     * - Resets on a new day
     * - Skips own deviceId
     * - Dedupes ids per day
     * - Returns events in order
     */
    fun pollEvents(ctx: Context): List<JsonObject> {
        return try {
            val key = getKey(ctx) ?: return emptyList()
            if (!configured(ctx)) return emptyList()
            val now = Clock.now()
            val day = istDate(now)
            val p = plainPrefs(ctx)
            val lastDay = p.getString("${EVENTS_NEXT_KEY}_day", null)
            val next = if (lastDay == day) p.getInt("${EVENTS_NEXT_KEY}_seq", 0) else 0
            val url = Prefs.DEFAULT_WEB.trimEnd('/') + "/api/ops-remote?action=events&day=$day&since=$next"
            val resp = Net.get(url, mapOf("x-ops-key" to key), timeoutMs = TIMEOUT_MS)
            if (resp.code != 200) {
                updateError("pollEvents: HTTP ${resp.code}")
                return emptyList()
            }
            val reply = Json.parseToJsonElement(resp.body).jsonObject
            val eventArray = reply["events"] as? kotlinx.serialization.json.JsonArray ?: return emptyList()
            val me = getDeviceId(ctx)
            val events = synchronized(this) {
                if (seenDay != day) { seenIds.clear(); seenDay = day }
                eventArray.mapNotNull { e ->
                    val ev = e as? JsonObject ?: return@mapNotNull null
                    val id = ev["id"]?.jsonPrimitive?.content ?: return@mapNotNull null
                    if (!seenIds.add(id)) return@mapNotNull null        // dedupe per day
                    if (ev["deviceId"]?.jsonPrimitive?.content == me) return@mapNotNull null // skip own
                    ev
                }
            }
            val newNext = reply["next"]?.jsonPrimitive?.longOrNull?.toInt() ?: (next + events.size)
            p.edit().putString("${EVENTS_NEXT_KEY}_day", day).putInt("${EVENTS_NEXT_KEY}_seq", newNext).apply()
            updateSync()
            events
        } catch (e: Exception) {
            updateError(e.javaClass.simpleName)
            emptyList()
        }
    }

    /**
     * Post presence: { device, deviceId, at, feed, decision, app }.
     * Returns true on success.
     */
    fun postPresence(ctx: Context, feed: JsonObject, decision: JsonObject? = null, app: String = "android"): Boolean {
        return try {
            val key = getKey(ctx) ?: return false
            if (!configured(ctx)) return false
            val now = Clock.now()
            val body = SyncWire.presence(getDeviceId(ctx), now, feed, decision, app).toString()
            val url = Prefs.DEFAULT_WEB.trimEnd('/') + "/api/ops-remote?action=presence"
            val resp = Net.postJson(url, body, mapOf("x-ops-key" to key), timeoutMs = TIMEOUT_MS)
            if (resp.code == 200) {
                updateSync()
                return true
            }
            updateError("postPresence: HTTP ${resp.code}")
            return false
        } catch (e: Exception) {
            updateError(e.javaClass.simpleName)
            false
        }
    }

    /**
     * Get presence: returns { mac, phone, serverNow } or null on error.
     */
    data class PresenceInfo(val mac: JsonObject?, val phone: JsonObject?, val serverNow: Long)

    fun getPresence(ctx: Context): PresenceInfo? {
        return try {
            val key = getKey(ctx) ?: return null
            if (!configured(ctx)) return null
            val url = Prefs.DEFAULT_WEB.trimEnd('/') + "/api/ops-remote?action=presence"
            val resp = Net.get(url, mapOf("x-ops-key" to key), timeoutMs = TIMEOUT_MS)
            if (resp.code != 200) {
                updateError("getPresence: HTTP ${resp.code}")
                return null
            }
            val reply = Json.parseToJsonElement(resp.body).jsonObject
            val mac = (reply["mac"] as? JsonObject)?.takeIf { it != JsonNull }
            val phone = (reply["phone"] as? JsonObject)?.takeIf { it != JsonNull }
            val serverNow = reply["serverNow"]?.jsonPrimitive?.longOrNull ?: Clock.now()
            updateSync()
            PresenceInfo(mac, phone, serverNow)
        } catch (e: Exception) {
            updateError(e.javaClass.simpleName)
            null
        }
    }

    /**
     * Get a report (premarket, eod, journal).
     * Returns { name, day, at, contentType, body } or null.
     */
    fun getReport(ctx: Context, name: String): JsonObject? {
        return try {
            val key = getKey(ctx) ?: return null
            if (!configured(ctx)) return null
            val url = Prefs.DEFAULT_WEB.trimEnd('/') + "/api/ops-remote?action=report&name=$name"
            val resp = Net.get(url, mapOf("x-ops-key" to key), timeoutMs = TIMEOUT_MS)
            if (resp.code != 200) {
                updateError("getReport: HTTP ${resp.code}")
                return null
            }
            val reply = Json.parseToJsonElement(resp.body).jsonObject
            val report = (reply["report"] as? JsonObject)?.takeIf { it != JsonNull }
            if (report != null) updateSync()
            report
        } catch (e: Exception) {
            updateError(e.javaClass.simpleName)
            null
        }
    }

    /**
     * Upload today's ticks as gzip-base64.
     * Returns true on success.
     */
    fun uploadTicks(ctx: Context, day: String): Boolean {
        return try {
            val key = getKey(ctx) ?: return false
            if (!configured(ctx)) return false
            val ticks = TickStore.read(ctx, day)
            if (ticks.isEmpty()) return true  // nothing to upload
            val jsonl = ticks.joinToString("\n") { tick ->
                buildJsonObject {
                    put("t", tick.t)
                    put("spot", tick.spot)
                    tick.oiLadder?.let { put("oiLadder", it) }
                    tick.open?.let { put("open", it) }
                    tick.adv?.let { put("adv", it) }
                    tick.dec?.let { put("dec", it) }
                }.toString()
            } + "\n"
            // gzip
            val compressed = java.io.ByteArrayOutputStream()
            GZIPOutputStream(compressed).use { gzip ->
                gzip.write(jsonl.toByteArray(Charsets.UTF_8))
            }
            val base64Body = java.util.Base64.getEncoder().encodeToString(compressed.toByteArray())
            if (base64Body.length > 900_000) {  // 900 KB max
                updateError("ticks too large")
                return false
            }
            val body = SyncWire.ticks(day, ticks.size, base64Body).toString()
            val url = Prefs.DEFAULT_WEB.trimEnd('/') + "/api/ops-remote?action=ticks"
            val resp = Net.postJson(url, body, mapOf("x-ops-key" to key), timeoutMs = 30_000)
            if (resp.code == 200) {
                updateSync()
                return true
            }
            updateError("uploadTicks: HTTP ${resp.code}")
            return false
        } catch (e: Exception) {
            updateError(e.javaClass.simpleName)
            false
        }
    }

    private fun updateSync() {
        appCtx?.let { ctx ->
            lastSyncAt = Clock.now()
            lastError = null
            plainPrefs(ctx).edit().putLong(LAST_SYNC_KEY, lastSyncAt).remove(LAST_ERROR_KEY).apply()
        }
    }

    private fun updateError(msg: String) {
        lastError = msg
        appCtx?.let { ctx ->
            plainPrefs(ctx).edit().putString(LAST_ERROR_KEY, msg).apply()
        }
    }
}

