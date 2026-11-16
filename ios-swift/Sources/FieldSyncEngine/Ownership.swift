enum Ownership {
    /// May this operation be sent in the current session?
    static func mayHandle(_ op: Op, _ session: Session?) -> Bool {
        return session != nil
    }
}
