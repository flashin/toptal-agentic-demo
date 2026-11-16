enum Retry {
    /// A request failed. Decide what happens to the operation: try again no earlier than some time
    /// (ms on the engine clock), or stop trying.
    /// `status` 0 means no answer. Header names are lower-case.
    static func decide(_ op: Op, _ status: Int, _ headers: [String: String], _ now: Int64) -> Decision {
        return .retry(nextAt: now)
    }
}
