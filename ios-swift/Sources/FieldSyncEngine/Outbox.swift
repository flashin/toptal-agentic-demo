import Foundation

/// The outbox: operations waiting to be delivered.
enum Outbox {
    /// Rebuild the outbox from what the platform has stored. Called on every process start.
    static func restore(_ storage: [String: String]) -> (ops: [Op], dead: [Op]) {
        return ([], [])
    }

    /// Called whenever the outbox changes or the app changes state. `reason` says which.
    static func save(_ ops: [Op], _ dead: [Op], _ reason: String) -> [JSON] {
        return []
    }
}
