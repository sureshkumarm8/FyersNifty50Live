package com.nifty50ops.watch.agent

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import com.nifty50ops.watch.Notifier
import com.nifty50ops.watch.WatchService
import com.nifty50ops.watch.data.Clock
import com.nifty50ops.watch.data.Paytm
import com.nifty50ops.watch.data.Prefs
import com.nifty50ops.watch.data.Sync
import com.nifty50ops.watch.data.WatchRepository
import com.nifty50ops.watch.engine.istDate

/**
 * Schedules and handles daily NSE trading-day alarms:
 *   09:00 IST — start live watching if valid Paytm token exists, else notify to log in.
 *   09:10 IST — run SelfCheck; notify if any check fails.
 *   15:35 IST — finalize paper twin and, if today had an Entered GO, notify "Journal draft ready".
 *
 * Uses exact alarms (`setExactAndAllowWhileIdle`) when allowed on API 31+; otherwise falls back
 * gracefully to `setAndAllowWhileIdle` and SelfCheck guides the user to grant exact alarms.
 */
object DayRunner {
    const val ACTION_NINE_AM = "com.nifty50ops.watch.action.NINE_AM"
    const val ACTION_NINE_TEN = "com.nifty50ops.watch.action.NINE_TEN"
    const val ACTION_JOURNAL_DRAFT = "com.nifty50ops.watch.action.JOURNAL_DRAFT"

    private const val REQ_NINE_AM = 9001
    private const val REQ_NINE_TEN = 9002
    private const val REQ_JOURNAL_DRAFT = 9003

    private fun pendingIntent(ctx: Context, action: String, req: Int): PendingIntent {
        val intent = Intent(ctx, DayRunnerReceiver::class.java).setAction(action)
        return PendingIntent.getBroadcast(
            ctx, req, intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
    }

    private fun scheduleAt(ctx: Context, am: AlarmManager, action: String, req: Int, triggerAtMs: Long) {
        val pi = pendingIntent(ctx, action, req)
        val canExact = Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms()
        try {
            if (canExact) {
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi)
            } else {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi)
            }
        } catch (_: SecurityException) {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi)
        }
    }

    private fun cancel(ctx: Context, am: AlarmManager, action: String, req: Int) {
        am.cancel(pendingIntent(ctx, action, req))
    }

    /** Reconcile alarms with user preferences and current IST time. */
    fun syncSchedule(ctx: Context, nowMs: Long = Clock.now()) {
        Prefs.load(ctx)
        val am = ctx.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
        if (Prefs.settings.value.autoStartNineAm) {
            scheduleAt(ctx, am, ACTION_NINE_AM, REQ_NINE_AM, TradingCalendar.nextNineAmIst(nowMs))
            scheduleAt(ctx, am, ACTION_NINE_TEN, REQ_NINE_TEN, TradingCalendar.nextNineTenIst(nowMs))
        } else {
            cancel(ctx, am, ACTION_NINE_AM, REQ_NINE_AM)
            cancel(ctx, am, ACTION_NINE_TEN, REQ_NINE_TEN)
        }
        // EOD journal draft alarm runs on trading days and only notifies if an Entered GO exists today.
        scheduleAt(ctx, am, ACTION_JOURNAL_DRAFT, REQ_JOURNAL_DRAFT, TradingCalendar.nextJournalDraftIst(nowMs))
    }
}

/** Internal receiver (exported=false) for scheduled DayRunner alarms. */
class DayRunnerReceiver : BroadcastReceiver() {
    override fun onReceive(ctx: Context, intent: Intent?) {
        val action = intent?.action ?: return
        Prefs.load(ctx)
        Paytm.load(ctx)
        Sync.init(ctx)
        Notifier.channels(ctx)
        val now = Clock.now()

        when (action) {
            DayRunner.ACTION_NINE_AM -> {
                DayRunner.syncSchedule(ctx, now)
                if (!TradingCalendar.isTradingDayMs(now)) return
                if (!Prefs.settings.value.autoStartNineAm) return
                // Run self-check silently at 09:00 so state is warm
                SelfCheckCollector.evaluate(ctx, now)
                if (Paytm.loggedInToday(now)) {
                    runCatching { WatchService.start(ctx) }
                        .onFailure {
                            Notifier.notifyLoginNeeded(ctx, "Open Nifty50 Watch to start live watching")
                        }
                } else {
                    Notifier.notifyLoginNeeded(ctx)
                }
            }
            DayRunner.ACTION_NINE_TEN -> {
                DayRunner.syncSchedule(ctx, now)
                if (!TradingCalendar.isTradingDayMs(now)) return
                val failures = SelfCheck.failures(SelfCheckCollector.evaluate(ctx, now))
                if (failures.isNotEmpty()) {
                    Notifier.notifySelfCheckFailures(ctx, failures)
                }
            }
            DayRunner.ACTION_JOURNAL_DRAFT -> {
                DayRunner.syncSchedule(ctx, now)
                if (!TradingCalendar.isTradingDayMs(now)) return
                val today = istDate(now)
                WatchRepository.finalizePaperTwin(ctx, today)
                if (WatchRepository.hasEnteredGoToday(ctx, today)) {
                    Notifier.notifyJournalDraftReady(ctx)
                }
            }
        }
    }
}

/** System broadcast receiver for reboot & app updates only. */
class BootReceiver : BroadcastReceiver() {
    override fun onReceive(ctx: Context, intent: Intent?) {
        when (intent?.action) {
            Intent.ACTION_BOOT_COMPLETED, Intent.ACTION_MY_PACKAGE_REPLACED -> {
                DayRunner.syncSchedule(ctx)
            }
        }
    }
}
