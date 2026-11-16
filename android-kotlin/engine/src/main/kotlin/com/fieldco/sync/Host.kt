package com.fieldco.sync

/**
 * Process host: speaks the JSON-lines protocol in _shared/CONTRACT.md over stdin/stdout.
 * One line in (an event), one line out ({"effects": [...]}). Do not put engine logic here.
 */
fun main() {
    val engine = Engine()
    val out = System.out
    while (true) {
        val line = readLine() ?: break
        if (line.isBlank()) continue
        @Suppress("UNCHECKED_CAST")
        val fx = engine.handle(JsonCodec.parse(line) as Json)
        out.println(JsonCodec.write(linkedMapOf("effects" to fx)))
        out.flush()
    }
}
