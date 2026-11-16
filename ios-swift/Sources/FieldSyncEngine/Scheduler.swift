enum Scheduler {
    /// Tell the OS when to wake the app to sync (BGTaskScheduler on iOS). Returns effects:
    ///   ["type": "schedule", "id", "delayMs", "constraints": ["network": "connected" | "unmetered"]]
    ///   ["type": "cancel", "id"]
    static func plan(_ ctx: Ctx) -> [JSON] {
        return [["type": "schedule", "id": "sync", "delayMs": 30000, "constraints": [String: Any]()]]
    }
}
