package com.nifty50ops.watch.agent

/**
 * Pure, unit-testable self-check evaluator for the autonomous phone agent.
 * No Android imports: callers pass [SelfCheckFacts] collected from the device.
 */
enum class CheckSeverity { FAIL, WARN }

enum class CheckFixAction {
    REQUEST_NOTIFICATIONS,
    OPEN_FULL_SCREEN_INTENT_SETTINGS,
    OPEN_BATTERY_SETTINGS,
    OPEN_EXACT_ALARM_SETTINGS,
    OPEN_PAYTM_LOGIN,
    START_WATCHING,
    OPEN_SYNC_SETTINGS,
    OPEN_AUTOSTART_SETTINGS
}

data class SelfCheckItem(
    val id: String,
    val ok: Boolean,
    val severity: CheckSeverity,
    val message: String,
    val fixAction: CheckFixAction?
)

data class SelfCheckFacts(
    val sdkInt: Int,
    val notificationsAllowed: Boolean,
    val fullScreenIntentAllowed: Boolean,
    val batteryUnrestricted: Boolean,
    val exactAlarmsAllowed: Boolean,
    val paytmTokenPresent: Boolean,
    val paytmTokenValidToday: Boolean,
    val paytmTokenExpired: Boolean,
    val isTradingSession: Boolean,
    val lastTickAtMs: Long?,
    val nowMs: Long,
    val syncConfigured: Boolean,
    val lastSyncAtMs: Long,
    val lastSyncError: String?,
    val isXiaomiFamily: Boolean,
    val autostartAcknowledged: Boolean
)

object SelfCheck {
    const val FEED_MAX_AGE_MS = 90_000L

    fun evaluate(f: SelfCheckFacts): List<SelfCheckItem> = buildList {
        add(
            if (f.notificationsAllowed) {
                SelfCheckItem("notifications", true, CheckSeverity.FAIL, "Notifications allowed", null)
            } else {
                SelfCheckItem(
                    "notifications", false, CheckSeverity.FAIL,
                    "Notifications blocked — alarms cannot ring",
                    CheckFixAction.REQUEST_NOTIFICATIONS
                )
            }
        )

        val fullScreenOk = f.sdkInt < 34 || f.fullScreenIntentAllowed
        add(
            if (fullScreenOk) {
                SelfCheckItem("full_screen_intent", true, CheckSeverity.FAIL, "Full-screen alarm allowed", null)
            } else {
                SelfCheckItem(
                    "full_screen_intent", false, CheckSeverity.FAIL,
                    "Full-screen intent blocked — GO alarm cannot open over lock screen",
                    CheckFixAction.OPEN_FULL_SCREEN_INTENT_SETTINGS
                )
            }
        )

        add(
            if (f.batteryUnrestricted) {
                SelfCheckItem("battery", true, CheckSeverity.FAIL, "Battery unrestricted", null)
            } else {
                SelfCheckItem(
                    "battery", false, CheckSeverity.FAIL,
                    "Battery optimization enabled — OS may pause watching",
                    CheckFixAction.OPEN_BATTERY_SETTINGS
                )
            }
        )

        val exactOk = f.sdkInt < 31 || f.exactAlarmsAllowed
        add(
            if (exactOk) {
                SelfCheckItem("exact_alarm", true, CheckSeverity.FAIL, "Exact alarms allowed (09:00 runner)", null)
            } else {
                SelfCheckItem(
                    "exact_alarm", false, CheckSeverity.FAIL,
                    "Exact alarms not allowed — 09:00 start may be delayed",
                    CheckFixAction.OPEN_EXACT_ALARM_SETTINGS
                )
            }
        )

        val paytmOk = f.paytmTokenPresent && f.paytmTokenValidToday && !f.paytmTokenExpired
        val paytmMsg = when {
            paytmOk -> "Paytm read-only token ready for today"
            f.paytmTokenExpired -> "Paytm token expired — log in again"
            f.paytmTokenPresent && !f.paytmTokenValidToday -> "Paytm token is from a previous day — log in for today"
            else -> "Not logged in to Paytm — type OTP before 09:15"
        }
        add(
            SelfCheckItem(
                "paytm_token", paytmOk, CheckSeverity.FAIL, paytmMsg,
                if (paytmOk) null else CheckFixAction.OPEN_PAYTM_LOGIN
            )
        )

        if (!f.isTradingSession) {
            add(SelfCheckItem("live_feed", true, CheckSeverity.FAIL, "Outside trading hours (09:15–15:30 IST)", null))
        } else {
            val ageMs = f.lastTickAtMs?.let { maxOf(0L, f.nowMs - it) }
            val feedOk = ageMs != null && ageMs <= FEED_MAX_AGE_MS
            val feedMsg = when {
                feedOk -> "Live feed fresh (last tick ${ageMs!! / 1000}s ago)"
                ageMs == null -> "No live tick yet during market hours"
                else -> "Live feed stale (last tick ${ageMs / 1000}s ago > 90s)"
            }
            add(
                SelfCheckItem(
                    "live_feed", feedOk, CheckSeverity.FAIL, feedMsg,
                    if (feedOk) null else CheckFixAction.START_WATCHING
                )
            )
        }

        val syncOk = f.syncConfigured && f.lastSyncError == null && f.lastSyncAtMs > 0L
        val syncMsg = when {
            !f.syncConfigured -> "Sync not configured (OPS key missing) — phone watches alone"
            f.lastSyncError != null -> "Last sync failed: ${f.lastSyncError}"
            f.lastSyncAtMs <= 0L -> "Sync configured, waiting for first successful call"
            else -> "Sync configured and last call OK"
        }
        add(
            SelfCheckItem(
                "sync", syncOk, CheckSeverity.WARN, syncMsg,
                if (syncOk) null else CheckFixAction.OPEN_SYNC_SETTINGS
            )
        )

        if (f.isXiaomiFamily) {
            add(
                if (f.autostartAcknowledged) {
                    SelfCheckItem("autostart", true, CheckSeverity.WARN, "MIUI/HyperOS Autostart confirmed", null)
                } else {
                    SelfCheckItem(
                        "autostart", false, CheckSeverity.WARN,
                        "Xiaomi/Redmi/POCO: turn on Autostart for Nifty50 Watch",
                        CheckFixAction.OPEN_AUTOSTART_SETTINGS
                    )
                }
            )
        }
    }

    fun failures(items: List<SelfCheckItem>): List<SelfCheckItem> = items.filter { !it.ok }

    fun isXiaomiManufacturer(manufacturer: String?, brand: String?): Boolean {
        val m = (manufacturer ?: "").lowercase()
        val b = (brand ?: "").lowercase()
        return listOf("xiaomi", "redmi", "poco").any { it in m || it in b }
    }
}
