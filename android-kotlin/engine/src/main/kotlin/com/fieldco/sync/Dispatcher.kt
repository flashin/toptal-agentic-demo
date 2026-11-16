package com.fieldco.sync

object Dispatcher {
    /** Which queued operations should go on the wire right now? */
    fun nextBatch(ops: List<Op>, ctx: Ctx): List<Op> =
        ops.filter { !it.sending && it.nextAt <= ctx.now && Ownership.mayHandle(it, ctx.session) }
}
