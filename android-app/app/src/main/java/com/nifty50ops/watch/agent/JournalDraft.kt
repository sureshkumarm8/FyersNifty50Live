package com.nifty50ops.watch.agent

import com.nifty50ops.watch.engine.FirstGo
import com.nifty50ops.watch.engine.OutcomeResult
import com.nifty50ops.watch.engine.Shadow
import com.nifty50ops.watch.engine.Side
import com.nifty50ops.watch.engine.TradeTicket
import com.nifty50ops.watch.engine.fmtIn
import com.nifty50ops.watch.engine.istClock

/**
 * Pure builder for the EOD journal draft pre-filled from what the app knows about today's Entered GO.
 */
data class JournalDraft(
    val day: String,
    val setupType: String,
    val setupNote: String,
    val confirmed: Boolean,
    val stop: Double?,
    val exitDriver: String,
    val exitNote: String
)

object JournalDraftBuilder {
    fun build(
        day: String,
        go: FirstGo,
        ticket: TradeTicket?,
        shadow: Shadow?,
        stopGuardFired: Boolean,
        lastExitState: TradeAlertState?
    ): JournalDraft {
        val setupType = if (go.side == Side.LONG) "BOUNCE" else "FADE"
        val setupNote = "GO ${go.side.name} off ${fmtIn(go.wall)} at ${istClock(go.confirmedAt)}"
        val stop = ticket?.stop ?: go.stop
        val exitDriver = when {
            lastExitState == TradeAlertState.STOP_HIT || lastExitState == TradeAlertState.TARGET -> "PLAN"
            lastExitState == TradeAlertState.TIME_CHECK -> "TIME"
            shadow?.result == OutcomeResult.STOP || shadow?.result == OutcomeResult.TARGET -> "PLAN"
            shadow?.result == OutcomeResult.TIME -> "TIME"
            else -> ""
        }
        val guardText = if (stopGuardFired) "Stop guard fired" else "Stop guard did not fire"
        val stateText = when (lastExitState) {
            TradeAlertState.STOP_HIT -> "STOP HIT alert"
            TradeAlertState.STOP_TOUCHED -> "STOP TOUCHED alert"
            TradeAlertState.TARGET -> "TARGET reached alert"
            TradeAlertState.TIME_CHECK -> "TIME CHECK alert"
            null -> when (shadow?.result) {
                OutcomeResult.STOP -> "system shadow hit STOP"
                OutcomeResult.TARGET -> "system shadow hit TARGET"
                OutcomeResult.TIME -> "system shadow hit TIME"
                null -> "no exit alert recorded"
            }
        }
        return JournalDraft(
            day = day,
            setupType = setupType,
            setupNote = setupNote,
            confirmed = true,
            stop = stop,
            exitDriver = exitDriver,
            exitNote = "$guardText · $stateText"
        )
    }
}
