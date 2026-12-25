package com.nifty50ops.watch

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.RingtoneManager
import android.os.Build
import androidx.core.app.NotificationCompat
import com.nifty50ops.watch.engine.AlertKind
import com.nifty50ops.watch.engine.DayDecision
import com.nifty50ops.watch.engine.DayState
import com.nifty50ops.watch.engine.WatchAlert
import com.nifty50ops.watch.engine.fmtIn
import com.nifty50ops.watch.engine.istClock

/**
 * Three channels:
 *   watching  — the silent ongoing notification of the foreground service (decision + price)
 *   alerts    — system live, window closed, feed stopped (normal sound)
 *   alarm     — GO and your trade's stop / target / trail / time exit: alarm sound (USAGE_ALARM),
 *               strong vibration, FLAG_INSISTENT (repeats until you respond), full-screen over
 *               the lock screen, and it expires with the GO window.
 */
object Notifier {
    const val CH_WATCH = "watching"
    const val CH_ALERTS = "alerts"
    const val CH_ALARM = "alarm_v1"
    const val ID_ONGOING = 1
    private var nextId = 100
    @Volatile private var alarmId = 0

    fun channels(ctx: Context) {
        val nm = ctx.getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(NotificationChannel(CH_WATCH, "Watching the market", NotificationManager.IMPORTANCE_LOW).apply {
            description = "Today's decision while the watcher runs"; setShowBadge(false)
        })
        nm.createNotificationChannel(NotificationChannel(CH_ALERTS, "Alerts", NotificationManager.IMPORTANCE_HIGH).apply {
            description = "System live, GO window closed, feed stopped"
        })
        nm.createNotificationChannel(NotificationChannel(CH_ALARM, "GO alarm and trade alarms", NotificationManager.IMPORTANCE_HIGH).apply {
            description = "Today's GO and your stop / target / time exit. Rings like an alarm."
            setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM), AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
            enableVibration(true); vibrationPattern = longArrayOf(0, 600, 250, 600, 250, 1200)
            lockscreenVisibility = Notification.VISIBILITY_PUBLIC
            setBypassDnd(true)
        })
    }

    private fun openApp(ctx: Context, req: Int = 0) = PendingIntent.getActivity(ctx, req, Intent(ctx, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)

    fun ongoing(ctx: Context, d: DayDecision?, status: String): Notification {
        val word = when (d?.state) { DayState.GO -> "GO"; DayState.WAITING -> "WAIT"; DayState.IN_TRADE -> "IN TRADE"; DayState.MISSED, DayState.NO_TRADE -> "NO TRADE"; DayState.DONE -> "DONE"; DayState.NO_DATA -> "NO DATA"; else -> "WATCH" }
        return NotificationCompat.Builder(ctx, CH_WATCH)
            .setSmallIcon(R.drawable.ic_stat_watch)
            .setContentTitle("$word · ${d?.title ?: "starting"}")
            .setContentText(status)
            .setOngoing(true).setOnlyAlertOnce(true).setSilent(true)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .setContentIntent(openApp(ctx))
            .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
            .build()
    }

    fun updateOngoing(ctx: Context, d: DayDecision?, status: String) {
        ctx.getSystemService(NotificationManager::class.java).notify(ID_ONGOING, ongoing(ctx, d, status))
    }

    /** Route a watcher alert. `replay` labels practice alerts so they are never mistaken for live ones. */
    fun alert(ctx: Context, a: WatchAlert, d: DayDecision?, replay: Boolean) {
        val nm = ctx.getSystemService(NotificationManager::class.java)
        // keep the shade short: only the newest informational alert stays (also avoids auto-grouping)
        if (!a.urgent) nm.activeNotifications.filter { it.id != ID_ONGOING && it.id != alarmId }.forEach { nm.cancel(it.tag, it.id) }
        val prefix = if (replay) "[REPLAY] " else ""
        when {
            a.kind == AlertKind.GO -> goAlarm(ctx, d, prefix)
            a.urgent -> alarm(ctx, prefix + a.title, a.body, timeoutMs = 3 * 60_000L)
            else -> {
                val n = NotificationCompat.Builder(ctx, CH_ALERTS).setSmallIcon(R.drawable.ic_stat_watch)
                    .setContentTitle(prefix + a.title).setContentText(a.body).setStyle(NotificationCompat.BigTextStyle().bigText(a.body))
                    .setAutoCancel(true).setContentIntent(openApp(ctx)).build()
                ctx.getSystemService(NotificationManager::class.java).notify(nextId++, n)
            }
        }
    }

    fun goAlarm(ctx: Context, d: DayDecision?, prefix: String = "") {
        val g = d?.go
        val title = prefix + (d?.title ?: "GO")
        val body = if (g != null) "${g.side} off ${fmtIn(g.wall)} · entry ${fmtIn(g.entry)} · stop ${fmtIn(g.stop)} · target ${fmtIn(g.target)}\nEnter only if Nifty ${if (g.side.name == "LONG") "≤" else "≥"} ${fmtIn(g.chaseLimit)} · act by ${istClock(g.validUntil, true)}"
                   else d?.lines?.joinToString("\n") ?: ""
        val left = (g?.validUntil ?: 0) - com.nifty50ops.watch.data.Clock.now()
        alarm(ctx, title, body, timeoutMs = if (left > 0) left + 15_000 else 3 * 60_000L, fullScreen = true)
    }

    /**
     * A fresh id per alarm (an update of an old one may not alert again), and the older informational
     * alerts are cleared first: with several of them Android auto-groups the app's notifications and
     * the grouped alarm came out SILENT without its full-screen page (emulator, 2026-12-25).
     */
    private fun alarm(ctx: Context, title: String, body: String, timeoutMs: Long, fullScreen: Boolean = true) {
        val nm = ctx.getSystemService(NotificationManager::class.java)
        nm.activeNotifications.filter { it.id != ID_ONGOING }.forEach { nm.cancel(it.tag, it.id) }
        val full = PendingIntent.getActivity(ctx, 7, Intent(ctx, GoAlarmActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val b = NotificationCompat.Builder(ctx, CH_ALARM).setSmallIcon(R.drawable.ic_stat_watch)
            .setContentTitle(title).setContentText(body.lineSequence().first()).setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setCategory(NotificationCompat.CATEGORY_ALARM).setPriority(NotificationCompat.PRIORITY_MAX)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setContentIntent(full).setAutoCancel(true).setTimeoutAfter(timeoutMs)
        if (fullScreen) b.setFullScreenIntent(full, true)
        b.setGroup("alarm-$nextId")
        val n = b.build().apply { flags = flags or Notification.FLAG_INSISTENT }
        alarmId = nextId++
        nm.notify(alarmId, n)
    }

    fun stopAlarm(ctx: Context) = ctx.getSystemService(NotificationManager::class.java).cancel(alarmId)

    fun canFullScreen(ctx: Context): Boolean =
        Build.VERSION.SDK_INT < 34 || ctx.getSystemService(NotificationManager::class.java).canUseFullScreenIntent()
}
