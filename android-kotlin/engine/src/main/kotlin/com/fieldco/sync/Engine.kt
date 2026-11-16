package com.fieldco.sync

import java.util.UUID

/**
 * The sync engine: a pure state machine. It never touches the network, the disk or the clock.
 * It receives events (see _shared/CONTRACT.md) and returns "effects" for the platform layer.
 */
class Engine {
    private var session: Session? = null
    private var net = "offline"
    private var app = "foreground"
    private var ops = mutableListOf<Op>()
    private var dead = mutableListOf<Op>()
    private var reqs = HashMap<String, Op>()
    private var n = 0

    private fun ctx(now: Long) = Ctx(now, session, net, ops)

    @Suppress("UNCHECKED_CAST")
    fun handle(ev: Json): List<Json> {
        val fx = ArrayList<Json>()
        val t = (ev["t"] as Number).toLong()
        when (ev["ev"] as String) {
            "launch" -> {
                session = (ev["session"] as? Json)?.let { Session(it["user"] as String, it["token"] as String) }
                net = (ev["net"] as? String) ?: "offline"
                app = (ev["app"] as? String) ?: "foreground"
                val storage = ((ev["storage"] as? Json) ?: emptyMap()).mapValues { it.value as String }
                val restored = Outbox.restore(storage)
                ops = restored.ops
                dead = restored.dead
                reqs = HashMap()
                ops.forEach { it.sending = false }
                pump(t, fx)
            }
            "enqueue" -> {
                val o = ev["op"] as Json
                ops.add(Op(
                    jobId = o["jobId"] as String, kind = o["kind"] as String,
                    payload = (o["payload"] as? Json) ?: emptyMap(),
                    owner = session?.user, key = UUID.randomUUID().toString(),
                ))
                fx.addAll(Outbox.save(ops, dead, "enqueue"))
                pump(t, fx)
            }
            "net" -> { net = ev["state"] as String; pump(t, fx) }
            "app" -> {
                app = ev["state"] as String
                fx.addAll(Outbox.save(ops, dead, "app:$app"))
            }
            "login" -> { session = Session(ev["user"] as String, ev["token"] as String); pump(t, fx) }
            "logout" -> { session = null; fx.addAll(Scheduler.plan(ctx(t))) }
            "wake" -> pump(t, fx)
            "result" -> onResult(t, ev, fx)
        }
        return fx
    }

    private fun pump(t: Long, fx: MutableList<Json>) {
        val s = session
        if (s != null && net != "offline") {
            for (op in Dispatcher.nextBatch(ops, ctx(t))) send(s, op, fx)
        }
        fx.addAll(Scheduler.plan(ctx(t)))
    }

    private fun send(s: Session, op: Op, fx: MutableList<Json>) {
        val reqId = "r${++n}"
        op.attempts += 1
        op.sending = true
        reqs[reqId] = op
        fx.add(linkedMapOf(
            "type" to "http", "reqId" to reqId, "method" to "POST", "path" to "/v1/jobs/${op.jobId}/events",
            "headers" to linkedMapOf("Authorization" to "Bearer ${s.token}", "Idempotency-Key" to Idempotency.keyFor(op)),
            "body" to linkedMapOf("kind" to op.kind, "payload" to op.payload),
        ))
    }

    @Suppress("UNCHECKED_CAST")
    private fun onResult(t: Long, ev: Json, fx: MutableList<Json>) {
        val op = reqs.remove(ev["reqId"] as String)
        if (op == null) return pump(t, fx)
        op.sending = false
        val status = (ev["status"] as Number).toInt()
        if (status in 200..299) {
            ops.remove(op)
            fx.addAll(Outbox.save(ops, dead, "result"))
            return pump(t, fx)
        }
        val headers = ((ev["headers"] as? Json) ?: emptyMap()).mapValues { it.value.toString() }
        when (val d = Retry.decide(op, status, headers, t)) {
            is Decision.Dead -> {
                ops.remove(op)
                dead.add(op)
                fx.add(linkedMapOf("type" to "surface", "reason" to "rejected", "jobId" to op.jobId,
                    "kind" to op.kind, "detail" to "HTTP $status"))
            }
            is Decision.Retry -> op.nextAt = d.nextAt
        }
        fx.addAll(Outbox.save(ops, dead, "result"))
        pump(t, fx)
    }
}
