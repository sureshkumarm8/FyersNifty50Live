package com.nifty50ops.watch.data

import android.content.Context
import com.nifty50ops.watch.engine.Tick
import com.nifty50ops.watch.trades.TradeEvent
import com.nifty50ops.watch.trades.TradeEventCodec
import com.nifty50ops.watch.trades.TradeLog
import com.nifty50ops.watch.trades.TradeRecord
import java.io.File

/**
 * Append-only per-day trade event log at `files/trades/<day>.jsonl` (shared format with iPhone).
 * Replay days are practice and must NEVER be written here.
 */
object TradeStore {
    private fun dir(ctx: Context): File = File(ctx.filesDir, "trades").apply { mkdirs() }
    private fun file(ctx: Context, day: String): File = File(dir(ctx), "$day.jsonl")

    @Synchronized
    fun append(ctx: Context, day: String, event: TradeEvent) {
        runCatching {
            file(ctx, day).appendText(TradeEventCodec.encodeLine(event) + "\n")
        }
    }

    fun read(ctx: Context, day: String): List<TradeEvent> {
        val f = file(ctx, day)
        if (!f.exists()) return emptyList()
        return runCatching { TradeEventCodec.decodeJsonl(f.readText()) }.getOrDefault(emptyList())
    }

    /** All days with a trade log, newest first. */
    fun days(ctx: Context): List<String> =
        dir(ctx).list()?.filter { it.endsWith(".jsonl") }
            ?.map { it.removeSuffix(".jsonl") }
            ?.sortedDescending()
            ?: emptyList()

    fun recordsForDay(
        ctx: Context,
        day: String,
        ticks: List<Tick>? = null,
        now: Long = Clock.now()
    ): List<TradeRecord> {
        val events = read(ctx, day)
        if (events.isEmpty()) return emptyList()
        val dayTicks = ticks ?: TickStore.read(ctx, day)
        return TradeLog.build(day, events, dayTicks, now)
    }

    /** Closed (and any leftover) trade records from past days, newest first. */
    fun history(ctx: Context, excludeDay: String? = null): List<TradeRecord> {
        val out = ArrayList<TradeRecord>()
        for (day in days(ctx)) {
            if (excludeDay != null && day == excludeDay) continue
            val records = recordsForDay(ctx, day)
            out.addAll(records.sortedByDescending { it.enteredAt })
        }
        return out
    }
}
