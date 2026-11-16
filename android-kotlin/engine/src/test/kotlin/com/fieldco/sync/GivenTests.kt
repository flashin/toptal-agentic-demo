package com.fieldco.sync

// The given tests: the basic send path. Port them to JUnit if you prefer; they are plain main() so
// they run without a test framework.

private var failures = 0
private fun check(name: String, ok: Boolean) {
    println((if (ok) "ok   " else "FAIL ") + name)
    if (!ok) failures++
}

private fun launch(e: Engine, net: String = "wifi") =
    e.handle(mapOf("ev" to "launch", "t" to 0L, "storage" to emptyMap<String, Any?>(),
        "session" to mapOf("user" to "alice", "token" to "tok-alice"), "net" to net, "app" to "foreground"))

private fun enqueue(e: Engine, t: Long, kind: String) =
    e.handle(mapOf("ev" to "enqueue", "t" to t, "op" to mapOf("jobId" to "J1", "kind" to kind, "payload" to emptyMap<String, Any?>())))

fun main() {
    run {
        val e = Engine(); launch(e)
        val fx = enqueue(e, 1000, "start")
        check("online: an enqueued operation is sent", fx.any { it["type"] == "http" })
    }
    run {
        val e = Engine(); launch(e, "offline")
        val fx = enqueue(e, 1000, "start")
        check("offline: nothing is sent", fx.none { it["type"] == "http" })
    }
    run {
        val e = Engine(); launch(e)
        val http = enqueue(e, 1000, "start").first { it["type"] == "http" }
        val fx = e.handle(mapOf("ev" to "result", "t" to 1400L, "reqId" to http["reqId"], "status" to 200L, "headers" to emptyMap<String, Any?>()))
        check("a 200 clears the operation (no further requests)", fx.none { it["type"] == "http" })
    }
    run {
        val e = Engine(); launch(e)
        val http = enqueue(e, 1000, "start").first { it["type"] == "http" }
        @Suppress("UNCHECKED_CAST")
        val h = http["headers"] as Map<String, Any?>
        check("requests carry a bearer token and an Idempotency-Key", h["Authorization"] == "Bearer tok-alice" && (h["Idempotency-Key"] as? String).orEmpty().isNotEmpty())
    }
    if (failures > 0) { println("$failures failing"); System.exit(1) }
    println("all given tests passed")
}
