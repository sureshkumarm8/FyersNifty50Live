package com.nifty50ops.watch.agent

import android.Manifest
import android.annotation.SuppressLint
import android.app.AlarmManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import androidx.core.content.ContextCompat
import com.nifty50ops.watch.Notifier
import com.nifty50ops.watch.WatchService
import com.nifty50ops.watch.data.Clock
import com.nifty50ops.watch.data.Paytm
import com.nifty50ops.watch.data.Prefs
import com.nifty50ops.watch.data.Sync
import com.nifty50ops.watch.data.WatchRepository
import com.nifty50ops.watch.data.WatchUi

/**
 * Android collector and fix-action dispatcher for [SelfCheck].
 */
object SelfCheckCollector {
    const val READY_PREFS = "ready"
    const val KEY_AUTOSTART = "autostart"

    fun canScheduleExactAlarms(ctx: Context): Boolean {
        if (Build.VERSION.SDK_INT < 31) return true
        val am = ctx.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return false
        return am.canScheduleExactAlarms()
    }

    fun collect(ctx: Context, nowMs: Long = Clock.now()): SelfCheckFacts {
        Prefs.load(ctx)
        Paytm.load(ctx)
        Sync.init(ctx)
        val notifOk = Build.VERSION.SDK_INT < 33 ||
            ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
        val fullScreenOk = Notifier.canFullScreen(ctx)
        val batteryOk = (ctx.getSystemService(Context.POWER_SERVICE) as? PowerManager)
            ?.isIgnoringBatteryOptimizations(ctx.packageName) ?: false
        val exactOk = canScheduleExactAlarms(ctx)
        val tokenPresent = Paytm.session != null
        val tokenValidToday = Paytm.loggedInToday(nowMs)
        val tokenExpired = Paytm.expired
        val ui = WatchRepository.ui.value
        val lastTickAt = if (ui.mode is WatchUi.Mode.Live || WatchService.running) {
            WatchRepository.lastLiveTickAtMs ?: ui.decision?.dataAgeSec?.let { nowMs - it * 1000L }
        } else {
            WatchRepository.lastLiveTickAtMs
        }
        val readyPrefs = ctx.getSharedPreferences(READY_PREFS, Context.MODE_PRIVATE)
        val autostartAck = readyPrefs.getBoolean(KEY_AUTOSTART, false)
        return SelfCheckFacts(
            sdkInt = Build.VERSION.SDK_INT,
            notificationsAllowed = notifOk,
            fullScreenIntentAllowed = fullScreenOk,
            batteryUnrestricted = batteryOk,
            exactAlarmsAllowed = exactOk,
            paytmTokenPresent = tokenPresent,
            paytmTokenValidToday = tokenValidToday,
            paytmTokenExpired = tokenExpired,
            isTradingSession = TradingCalendar.isLiveFeedWindow(nowMs),
            lastTickAtMs = lastTickAt,
            nowMs = nowMs,
            syncConfigured = Sync.configured(ctx),
            lastSyncAtMs = Sync.lastSyncAt,
            lastSyncError = Sync.lastError,
            isXiaomiFamily = SelfCheck.isXiaomiManufacturer(Build.MANUFACTURER, Build.BRAND),
            autostartAcknowledged = autostartAck
        )
    }

    fun evaluate(ctx: Context, nowMs: Long = Clock.now()): List<SelfCheckItem> =
        SelfCheck.evaluate(collect(ctx, nowMs))

    fun openAutostart(ctx: Context) {
        val tries = listOf(
            Intent().setComponent(ComponentName("com.miui.securitycenter", "com.miui.permcenter.autostart.AutoStartManagementActivity")),
            Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${ctx.packageName}"))
        )
        for (i in tries) {
            if (runCatching { ctx.startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }.isSuccess) return
        }
    }

    fun openExactAlarmSettings(ctx: Context) {
        if (Build.VERSION.SDK_INT >= 31) {
            val tries = listOf(
                Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:${ctx.packageName}")),
                Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${ctx.packageName}"))
            )
            for (i in tries) {
                if (runCatching { ctx.startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }.isSuccess) return
            }
        }
    }

    @SuppressLint("BatteryLife")
    fun executeFix(
        ctx: Context,
        action: CheckFixAction,
        onNavigate: (String) -> Unit,
        onRequestNotifications: (() -> Unit)? = null
    ) {
        when (action) {
            CheckFixAction.REQUEST_NOTIFICATIONS -> {
                if (Build.VERSION.SDK_INT >= 33 && onRequestNotifications != null) {
                    onRequestNotifications()
                } else {
                    val i = Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                        .putExtra(Settings.EXTRA_APP_PACKAGE, ctx.packageName)
                        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    runCatching { ctx.startActivity(i) }
                }
            }
            CheckFixAction.OPEN_FULL_SCREEN_INTENT_SETTINGS -> {
                if (Build.VERSION.SDK_INT >= 34) {
                    val i = Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, Uri.parse("package:${ctx.packageName}"))
                        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    runCatching { ctx.startActivity(i) }
                }
            }
            CheckFixAction.OPEN_BATTERY_SETTINGS -> {
                val i = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:${ctx.packageName}"))
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                runCatching { ctx.startActivity(i) }
            }
            CheckFixAction.OPEN_EXACT_ALARM_SETTINGS -> openExactAlarmSettings(ctx)
            CheckFixAction.OPEN_PAYTM_LOGIN -> onNavigate("login")
            CheckFixAction.START_WATCHING -> WatchService.start(ctx)
            CheckFixAction.OPEN_SYNC_SETTINGS -> onNavigate("appsettings")
            CheckFixAction.OPEN_AUTOSTART_SETTINGS -> {
                openAutostart(ctx)
                ctx.getSharedPreferences(READY_PREFS, Context.MODE_PRIVATE).edit().putBoolean(KEY_AUTOSTART, true).apply()
            }
        }
    }
}
