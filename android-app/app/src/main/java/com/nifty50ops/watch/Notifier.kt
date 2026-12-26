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
import com.nifty50ops.watch.agent.GoActionReceiver
import com.nifty50ops.watch.agent.SelfCheckItem
import com.nifty50ops.watch.agent.TradeAlertEvent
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
    /** Without Do Not Disturb access: alarms ring through DND only if DND allows alarms (the default). */
    const val CH_ALARM = "alarm_v1"
    /**
     * With DND access. Android honours setBypassDnd only for apps with that access, and only when the
     * channel is created, so granting it needs a new channel id (goal audit 2026-12-26).
     */
    const val CH_ALARM_DND = "alarm_dnd_v1"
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
        val id = alarmChannelId(ctx)
        nm.createNotificationChannel(NotificationChannel(id, "GO alarm and trade alarms", NotificationManager.IMPORTANCE_HIGH).apply {
            description = "Today's GO and your stop / target / time exit. Rings like an alarm."
            setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM), AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
            enableVibration(true); vibrationPattern = longArrayOf(0, 600, 250, 600, 250, 1200)
            lockscreenVisibility = Notification.VISIBILITY_PUBLIC
            setBypassDnd(true)
        })
        // one alarm channel in the phone's settings
        val other = if (id == CH_ALARM_DND) CH_ALARM else CH_ALARM_DND
        if (nm.getNotificationChannel(other) != null) nm.deleteNotificationChannel(other)
    }

    fun dndAccess(ctx: Context): Boolean = ctx.getSystemService(NotificationManager::class.java).isNotificationPolicyAccessGranted

    private fun alarmChannelId(ctx: Context) = if (dndAccess(ctx)) CH_ALARM_DND else CH_ALARM

    /** True when the GO alarm rings through Do Not Disturb: the channel bypasses DND, or DND is off / lets alarms through. */
    fun ringsThroughDnd(ctx: Context): Boolean {
        val nm = ctx.getSystemService(NotificationManager::class.java)
        if (nm.getNotificationChannel(alarmChannelId(ctx))?.canBypassDnd() == true) return true
        val p = nm.notificationPolicy ?: return false
        return p.priorityCategories and NotificationManager.Policy.PRIORITY_CATEGORY_ALARMS != 0
    }

    /** Notifications enabled for the app and the alarm channel not muted by the user. */
    fun alarmsAllowed(ctx: Context): Boolean {
        val nm = ctx.getSystemService(NotificationManager::class.java)
        if (!nm.areNotificationsEnabled()) return false
        return nm.getNotificationChannel(alarmChannelId(ctx))?.importance?.let { it != NotificationManager.IMPORTANCE_NONE } ?: true
    }

    /**
     * Clears what a user choice made stale: the GO alarm and older informational alerts (e.g. "GO window
     * closed" while in a trade). The ongoing watcher notification stays.
     */
    fun clearStale(ctx: Context) {
        val nm = ctx.getSystemService(NotificationManager::class.java)
        nm.activeNotifications.filter { it.id != ID_ONGOING }.forEach { nm.cancel(it.tag, it.id) }
    }

    /** Watch setup's test: the real alarm channel and full-screen page, with plain test words. */
    fun testAlarm(ctx: Context) {
        channels(ctx)
        alarm(ctx, "TEST · GO alarm works", "If this rang and showed over the lock screen, today's GO will too. Tap OK to stop it.", timeoutMs = 60_000L, fullScreen = true)
    }

    private fun openApp(ctx: Context, req: Int = 0, dest: String? = null): PendingIntent {
        val intent = Intent(ctx, MainActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
        if (dest != null) intent.putExtra("dest", dest)
        return PendingIntent.getActivity(ctx, req, intent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    }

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
            a.kind == AlertKind.GO -> goAlarm(ctx, d, prefix, replay = replay)
            a.urgent -> alarm(ctx, prefix + a.title, a.body, timeoutMs = 3 * 60_000L)
            else -> {
                val n = NotificationCompat.Builder(ctx, CH_ALERTS).setSmallIcon(R.drawable.ic_stat_watch)
                    .setContentTitle(prefix + a.title).setContentText(a.body).setStyle(NotificationCompat.BigTextStyle().bigText(a.body))
                    .setAutoCancel(true).setContentIntent(openApp(ctx)).build()
                ctx.getSystemService(NotificationManager::class.java).notify(nextId++, n)
            }
        }
    }

    fun goAlarm(ctx: Context, d: DayDecision?, prefix: String = "", replay: Boolean = false) {
        val g = d?.go
        val title = prefix + (d?.title ?: "GO")
        // the first line is what a collapsed heads-up shows: keep it short (in / SL / T / act by)
        val body = if (g != null) "In ${if (g.side.name == "LONG") "≤" else "≥"} ${fmtIn(g.chaseLimit)} · SL ${fmtIn(g.stop)} · T ${fmtIn(g.target)} · by ${istClock(g.validUntil)}\n" +
                       "${g.side} off ${fmtIn(g.wall)} · entry ${fmtIn(g.entry)} · act by ${istClock(g.validUntil, true)}"
                   else d?.lines?.joinToString("\n") ?: ""
        val left = (g?.validUntil ?: 0) - com.nifty50ops.watch.data.Clock.now()
        val actions = if (g != null) {
            val enteredIntent = Intent(ctx, GoActionReceiver::class.java).apply {
                action = GoActionReceiver.ACTION_ENTERED
                putExtra(GoActionReceiver.EXTRA_SIDE, g.side.name)
                putExtra(GoActionReceiver.EXTRA_ENTRY, g.entry)
                putExtra(GoActionReceiver.EXTRA_STOP, g.stop)
                putExtra(GoActionReceiver.EXTRA_TARGET, g.target)
                putExtra(GoActionReceiver.EXTRA_WALL, g.wall)
                putExtra(GoActionReceiver.EXTRA_BAR_AT, g.barAt)
                putExtra(GoActionReceiver.EXTRA_CONFIRMED_AT, g.confirmedAt)
                putExtra(GoActionReceiver.EXTRA_REPLAY, replay)
            }
            val skippedIntent = Intent(ctx, GoActionReceiver::class.java).apply {
                action = GoActionReceiver.ACTION_SKIPPED
                putExtra(GoActionReceiver.EXTRA_SIDE, g.side.name)
                putExtra(GoActionReceiver.EXTRA_BAR_AT, g.barAt)
                putExtra(GoActionReceiver.EXTRA_REPLAY, replay)
            }
            val enteredPi = PendingIntent.getBroadcast(ctx, 21, enteredIntent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
            val skippedPi = PendingIntent.getBroadcast(ctx, 22, skippedIntent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
            listOf(
                NotificationCompat.Action.Builder(0, "I entered", enteredPi).build(),
                NotificationCompat.Action.Builder(0, "Skip", skippedPi).build()
            )
        } else emptyList()
        alarm(ctx, title, body, timeoutMs = if (left > 0) left + 15_000 else 3 * 60_000L, fullScreen = true, actions = actions)
    }

    /** Route a TradeWatchAlerts transition: STOP_HIT rings the full-screen alarm; others use CH_ALERTS. */
    fun tradeGuardAlert(ctx: Context, ev: TradeAlertEvent, replay: Boolean) {
        val prefix = if (replay) "[REPLAY] " else ""
        if (ev.fullScreenAlarm) {
            alarm(ctx, prefix + ev.title, ev.body, timeoutMs = 3 * 60_000L, fullScreen = true)
        } else {
            val n = NotificationCompat.Builder(ctx, CH_ALERTS).setSmallIcon(R.drawable.ic_stat_watch)
                .setContentTitle(prefix + ev.title)
                .setContentText(ev.body)
                .setStyle(NotificationCompat.BigTextStyle().bigText(ev.body))
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setAutoCancel(true)
                .setContentIntent(openApp(ctx, req = 30, dest = "decision"))
                .build()
            ctx.getSystemService(NotificationManager::class.java).notify(nextId++, n)
        }
    }

    /** High-priority 09:00 notification when Paytm login is missing or expired. */
    fun notifyLoginNeeded(ctx: Context, body: String = "Open Nifty50 Watch to type your OTP before the 09:15 open.") {
        channels(ctx)
        val n = NotificationCompat.Builder(ctx, CH_ALERTS).setSmallIcon(R.drawable.ic_stat_watch)
            .setContentTitle("Log in to Paytm before 09:15")
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setContentIntent(openApp(ctx, req = 40, dest = "login"))
            .build()
        ctx.getSystemService(NotificationManager::class.java).notify(nextId++, n)
    }

    /** High-priority 09:10 notification listing every failing self-check item. */
    fun notifySelfCheckFailures(ctx: Context, failures: List<SelfCheckItem>) {
        if (failures.isEmpty()) return
        channels(ctx)
        val summary = failures.joinToString("\n") { "• ${it.message}" }
        val n = NotificationCompat.Builder(ctx, CH_ALERTS).setSmallIcon(R.drawable.ic_stat_watch)
            .setContentTitle("Morning check: ${failures.size} issue${if (failures.size == 1) "" else "s"} to fix")
            .setContentText(failures.first().message)
            .setStyle(NotificationCompat.BigTextStyle().bigText(summary))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setContentIntent(openApp(ctx, req = 41, dest = "agent"))
            .build()
        ctx.getSystemService(NotificationManager::class.java).notify(nextId++, n)
    }

    /** High-priority 15:35 notification on a day with an Entered GO. */
    fun notifyJournalDraftReady(ctx: Context) {
        channels(ctx)
        val body = "Pre-filled from today's GO. Paste Kite fills and add feelings + lesson."
        val n = NotificationCompat.Builder(ctx, CH_ALERTS).setSmallIcon(R.drawable.ic_stat_watch)
            .setContentTitle("Journal draft ready")
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setContentIntent(openApp(ctx, req = 42, dest = "journal"))
            .build()
        ctx.getSystemService(NotificationManager::class.java).notify(nextId++, n)
    }

    /**
     * A fresh id per alarm (an update of an old one may not alert again), and the older informational
     * alerts are cleared first: with several of them Android auto-groups the app's notifications and
     * the grouped alarm came out SILENT without its full-screen page (emulator, 2026-12-25).
     */
    private fun alarm(ctx: Context, title: String, body: String, timeoutMs: Long, fullScreen: Boolean = true, actions: List<NotificationCompat.Action> = emptyList()) {
        val nm = ctx.getSystemService(NotificationManager::class.java)
        nm.activeNotifications.filter { it.id != ID_ONGOING }.forEach { nm.cancel(it.tag, it.id) }
        val full = PendingIntent.getActivity(ctx, 7, Intent(ctx, GoAlarmActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        channels(ctx)
        val b = NotificationCompat.Builder(ctx, alarmChannelId(ctx)).setSmallIcon(R.drawable.ic_stat_watch)
            .setContentTitle(title).setContentText(body.lineSequence().first()).setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setCategory(NotificationCompat.CATEGORY_ALARM).setPriority(NotificationCompat.PRIORITY_MAX)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setContentIntent(full).setAutoCancel(true).setTimeoutAfter(timeoutMs)
        if (fullScreen) b.setFullScreenIntent(full, true)
        actions.forEach { b.addAction(it) }
        b.setGroup("alarm-$nextId")
        val n = b.build().apply { flags = flags or Notification.FLAG_INSISTENT }
        alarmId = nextId++
        nm.notify(alarmId, n)
    }

    fun stopAlarm(ctx: Context) = ctx.getSystemService(NotificationManager::class.java).cancel(alarmId)

    fun canFullScreen(ctx: Context): Boolean =
        Build.VERSION.SDK_INT < 34 || ctx.getSystemService(NotificationManager::class.java).canUseFullScreenIntent()
}
