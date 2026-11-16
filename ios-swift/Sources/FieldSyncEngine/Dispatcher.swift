enum Dispatcher {
    /// Which queued operations should go on the wire right now?
    static func nextBatch(_ ops: [Op], _ ctx: Ctx) -> [Op] {
        return ops.filter { !$0.sending && $0.nextAt <= ctx.now && Ownership.mayHandle($0, ctx.session) }
    }
}
