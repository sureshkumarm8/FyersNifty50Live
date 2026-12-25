import Foundation

/// Protocol-backed hook for journal trade syncing. The sync/live engineer can wire this by setting
/// `SyncPost.send` to post JOURNAL_TRADE rows to the sync hub after journal form submission.
struct SyncPost {
    /// Set this to handle outgoing JOURNAL_TRADE JSON posts to the sync hub.
    /// Example: SyncPost.send = { json in SyncClient.shared.post(...) }
    static var send: ((String) -> Void)?
}
