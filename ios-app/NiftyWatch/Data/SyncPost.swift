import Foundation

/// The transport for the journal's JOURNAL_TRADE event, so the live/sync layer can provide it.
protocol JournalTradePosting {
    /// `dataJSON` = the event's `data` object (SyncWire.journalTrade, v1.1) as JSON text.
    func postJournalTrade(dataJSON: String)
}

/**
 * Outgoing JOURNAL_TRADE from the Journal screen. The sync loop (owned by the live/sync layer) wires it by
 * setting `send` (or `poster`); until then nothing is posted — the TRADE row is still saved on the phone.
 *
 *     SyncPost.send = { dataJSON in /* POST type JOURNAL_TRADE, data = dataJSON, device "iphone" */ }
 */
enum SyncPost {
    static var send: ((String) -> Void)?
    static var poster: JournalTradePosting? {
        didSet { send = poster.map { p in { p.postJournalTrade(dataJSON: $0) } } }
    }

    /// Whether a sync key is stored (injectable for tests).
    static var isConfigured: () -> Bool = { SyncClient.shared.configured }

    /// Posts only when sync is configured, as Android's saveJournalTrade (`if (Sync.configured) postEvent`).
    static func journalTrade(dataJSON: String) {
        guard isConfigured() else { return }
        send?(dataJSON)
    }
}
