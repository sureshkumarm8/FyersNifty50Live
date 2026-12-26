package com.nifty50ops.watch.agent

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import com.nifty50ops.watch.Notifier
import com.nifty50ops.watch.data.Clock
import com.nifty50ops.watch.data.Paytm
import com.nifty50ops.watch.data.Prefs
import com.nifty50ops.watch.data.Sync
import com.nifty50ops.watch.data.WatchRepository
import com.nifty50ops.watch.engine.Side

/**
 * Handles Entered / Skipped action buttons tapped directly on the GO alarm notification.
 * Registered with exported=false so only this app's PendingIntents can invoke it.
 */
class GoActionReceiver : BroadcastReceiver() {
    companion object {
        const val ACTION_ENTERED = "com.nifty50ops.watch.action.GO_ENTERED"
        const val ACTION_SKIPPED = "com.nifty50ops.watch.action.GO_SKIPPED"
        const val EXTRA_SIDE = "side"
        const val EXTRA_ENTRY = "entry"
        const val EXTRA_STOP = "stop"
        const val EXTRA_TARGET = "target"
        const val EXTRA_WALL = "wall"
        const val EXTRA_BAR_AT = "barAt"
        const val EXTRA_CONFIRMED_AT = "confirmedAt"
        const val EXTRA_REPLAY = "replay"
    }

    override fun onReceive(ctx: Context, intent: Intent?) {
        val action = intent?.action ?: return
        Prefs.load(ctx)
        Paytm.load(ctx)
        Sync.init(ctx)
        WatchRepository.attach(ctx)
        Notifier.stopAlarm(ctx)

        val side = intent.getStringExtra(EXTRA_SIDE)?.let { runCatching { Side.valueOf(it) }.getOrNull() } ?: return
        val barAt = intent.getLongExtra(EXTRA_BAR_AT, 0L).takeIf { it > 0L } ?: return
        val replay = intent.getBooleanExtra(EXTRA_REPLAY, false)

        val pending = goAsync()
        val done = { runCatching { pending.finish() }; Unit }
        when (action) {
            ACTION_ENTERED -> {
                val entry = if (intent.hasExtra(EXTRA_ENTRY)) intent.getDoubleExtra(EXTRA_ENTRY, 0.0) else null
                val stop = if (intent.hasExtra(EXTRA_STOP)) intent.getDoubleExtra(EXTRA_STOP, 0.0) else null
                val target = if (intent.hasExtra(EXTRA_TARGET)) intent.getDoubleExtra(EXTRA_TARGET, 0.0) else null
                val wall = if (intent.hasExtra(EXTRA_WALL)) intent.getDoubleExtra(EXTRA_WALL, 0.0) else 0.0
                val confirmedAt = intent.getLongExtra(EXTRA_CONFIRMED_AT, barAt + 60_000L)
                WatchRepository.enterGoFromAction(ctx, side, entry, stop, target, wall, barAt, confirmedAt, replay, Clock.now())
                    .invokeOnCompletion { done() }
            }
            ACTION_SKIPPED -> {
                WatchRepository.skipGoFromAction(ctx, side, barAt, replay)
                    .invokeOnCompletion { done() }
            }
            else -> done()
        }
    }
}
