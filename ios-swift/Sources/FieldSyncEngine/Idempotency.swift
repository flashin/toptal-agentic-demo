import Foundation

enum Idempotency {
    /// The Idempotency-Key header value sent with a request.
    static func keyFor(_ op: Op) -> String {
        return UUID().uuidString
    }
}
