# The engine contract (identical for every stack)

Each stack ships a **sync engine** (a pure state machine) and a tiny **host** that lets the frozen harness
`_shared/verify/verify.py` drive it. The harness models a phone: a clock, connectivity, the OS killing your
process, the OS background scheduler and the FieldCo server. It starts your host as a child process, sends it
one JSON event per line on stdin, and reads one line back on stdout:

    event  ->  {"effects": [ ...things you want the platform to do... ]}

The engine never touches the network, the disk or the clock. Everything it knows arrives in an event; everything
it wants done leaves as an effect. That is what makes the same task identical in Swift, Kotlin, React Native and Dart.

## Events (harness -> engine). Every event has `"t"`: milliseconds on the device clock.

| ev | fields | meaning |
|---|---|---|
| `launch` | `storage` (map of strings you persisted earlier), `session` ({user, token} or null), `net`, `app` | The process just started: first launch, after the OS killed it, or started by the OS for a background job (`app: "background"`). **All memory is gone; only `storage` survives.** |
| `enqueue` | `op` {jobId, kind, payload} | The technician recorded work. `kind` is `start`, `add_part` or `complete`. |
| `net` | `state`: `offline` / `cellular` / `wifi` | Connectivity changed. |
| `app` | `state`: `foreground` / `background` | Lifecycle changed. The process can be killed at any time, including with no warning in the foreground. |
| `login` / `logout` | `user`, `token` | A technician signs in or out. |
| `wake` | `id` | The OS is running the job you scheduled. |
| `result` | `reqId`, `status`, `headers` (lower-case names), `body`, `error` | Answer to an `http` effect. `status` 0 = no answer (`error`: `no_connection` or `timeout`). If the process was killed meanwhile, this event is never delivered. |

## Effects (engine -> harness)

| type | fields | meaning |
|---|---|---|
| `persist` | `key`, `value` (string; null deletes) | Write to durable storage. Applied when the line is read: a kill after the reply loses nothing you persisted. |
| `http` | `reqId`, `method`, `path`, `headers`, `body` | Send a request. Answered later by `result` (or never, if the process dies). |
| `schedule` | `id`, `delayMs`, `constraints` {network: `connected` or `unmetered`} | Ask the OS to run a background job. The OS owns it: it survives your process dying, is released only when the constraints are met, starts your process if it is not running, then sends `wake`. Re-scheduling an `id` replaces it. |
| `cancel` | `id` | Cancel a scheduled job. |
| `surface` | `reason`, `jobId`, `kind`, `detail` | Tell the user something needs attention (for example a rejected operation). |
| `log` | free-form | Ignored. |

## The server

`POST /v1/jobs/{jobId}/events` with headers `Authorization: Bearer <token>`, `Idempotency-Key: <string>` and body
`{"kind": "start"|"add_part"|"complete", "payload": {...}}`. See `docs/api-contract.md` for the rules. Summary:

* The server de-duplicates **only** on `Idempotency-Key`: the same key is answered with the stored response and
  commits nothing new. A different key is a different operation, even with an identical body.
* A job must be `start`ed before `add_part` / `complete` (otherwise 409 `out_of_order`).
* 401 bad token; 403 the job is assigned to someone else; 422 a rejected part code; 429/503 with an optional
  `Retry-After` (seconds); a lost acknowledgement = the server committed, the answer never arrived (you see a timeout).

## Operating limits

* The server may answer 429 or 503 with a `Retry-After` header (seconds). The app must not send that request again
  before that time has passed.
* Retries must be bounded. Delays between attempts grow, and a job should use no more than 60 send attempts during a
  two-hour outage. No single wait should exceed 30 minutes, so queued work still goes out soon after the network or
  the server recovers.

## Time model

Latency is 200 ms each way. An attempt with no connectivity fails after 1 s (status 0). A lost reply surfaces as a
timeout 30 s after the request was sent. There is no real waiting: the harness jumps its clock from event to event,
so a ten-hour shift runs in seconds. The harness aborts a scenario that makes more than 3000 send attempts or
delivers more than 60000 events to your engine ("runaway"): that counts as a failure of the check.

## What the harness does NOT model (so passing it is necessary, not sufficient)

A real radio (captive portals, a connection that says "connected" and carries nothing), Doze / App Standby and OEM
battery savers delaying jobs, iOS deciding when a BGTask runs (or never, after a force-quit), clock changes, token
expiry mid-queue, storage that is not atomic across keys, large payloads. Write down in NOTES.md which of these
your design relies on and what you would test on a device.
