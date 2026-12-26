package com.nifty50ops.watch.bridge

import com.nifty50ops.watch.engine.Side
import com.nifty50ops.watch.trades.TradeAlertKind
import com.nifty50ops.watch.trades.TradeEvent
import com.nifty50ops.watch.trades.TradeEventCodec
import com.nifty50ops.watch.trades.TradeLog
import com.nifty50ops.watch.trades.TradeRecord

/**
 * JSON-string bridge over [TradeLog] and [TradeEventCodec] for Swift on iOS.
 * Uses only primitives and JSON strings so both Android and iPhone read/write the same
 * `trades/<day>.jsonl` format and derive identical [TradeRecord]s.
 */
object TradesBridge {
    fun records(day: String, eventsJsonl: String, ticksJsonl: String, now: Long): String {
        val events = TradeEventCodec.decodeJsonl(eventsJsonl)
        val ticks = AppBridge.parseTicks(ticksJsonl)
        return TradeEventCodec.encodeRecords(TradeLog.build(day, events, ticks, now))
    }

    fun recordJson(record: TradeRecord): String = TradeEventCodec.encodeRecord(record).toString()

    fun parseEvent(line: String): TradeEvent? = TradeEventCodec.decodeLine(line)

    fun parseEvents(eventsJsonl: String): List<TradeEvent> = TradeEventCodec.decodeJsonl(eventsJsonl)

    fun encodeEventLine(event: TradeEvent): String = TradeEventCodec.encodeLine(event)

    fun goEventLine(
        at: Long,
        barAt: Long,
        side: Side,
        wall: Double,
        entry: Double,
        stop: Double,
        target: Double,
        validUntil: Long
    ): String = TradeEventCodec.encodeLine(
        TradeEvent.Go(at, barAt, side, wall, entry, stop, target, validUntil)
    )

    fun skipEventLine(at: Long, barAt: Long, side: Side, reason: String?): String =
        TradeEventCodec.encodeLine(TradeEvent.Skip(at, barAt, side, reason))

    fun enteredEventLine(
        at: Long,
        side: Side,
        entry: Double?,
        stop: Double?,
        target: Double?,
        goBarAt: Long?,
        onPlan: Boolean
    ): String = TradeEventCodec.encodeLine(
        TradeEvent.Entered(at, side, entry, stop, target, goBarAt, onPlan)
    )

    fun alertEventLine(at: Long, kind: TradeAlertKind, spot: Double?, text: String): String =
        TradeEventCodec.encodeLine(TradeEvent.Alert(at, kind, spot, text))

    fun exitEventLine(at: Long, spot: Double?, reason: String): String =
        TradeEventCodec.encodeLine(TradeEvent.Exit(at, spot, reason))
}
