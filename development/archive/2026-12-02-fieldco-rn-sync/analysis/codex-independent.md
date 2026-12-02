# Independent review of the FieldCo React Native starter

The starter can double-bill after a lost response, dispatch later work before earlier operations settle, and wake repeatedly while offline. It also loses the outbox on process death, sends queued work under another technician’s session, and immediately retries every failure. The host is a JSON-lines adapter with no sync policy. The production fixes belong in the engine.

## Evidence and scope

I reviewed the task brief, engine contract, incident, server API and AI recommendation against the React Native starter, then reviewed the draft acceptance criteria. I did not consult other analysis or findings. I used in-memory Node event probes for the findings below. The recorded baseline shows 4/4 given tests and 0/3 verify checks, including duplicate commits, 295 out-of-order rejects, 716 offline wakes and 1,195 wakes total. It also shows zero offline sends, timely reconnect delivery and J6 progress during J5 failure in those scenarios. The probes check emitted effects. Server outcomes and wake delivery come from the API contract and recorded baseline. I did not rerun verify.

## Acceptance criteria review

| Criterion | Solid | Missing or needs correction |
|---|---|---|
| AC1 — Idempotency | Stable keys across attempts, distinct keys for distinct work and server-side exactly-once evidence are the right checks. | Require both eventual delivery and exactly one commit in the replay window. “A later successful sync” could pass with the original operation silently lost. Cover timeout with a live process, death after send before result, and repeated identical payloads from distinct enqueues. The API remembers keys for 24 hours. An ambiguous send retried after that window has no documented exactly-once guarantee. |
| AC2 — Recorded order | Per-job isolation and avoiding server ordering rejects are correct. | A start-only gate allows consecutive parts or a part and completion to overtake each other. Require FIFO for all recorded operations, with only the unresolved eligible head dispatched per job. Test a retry-delayed or in-flight middle operation and verify another job can progress. A launch may contain work for a job whose start already succeeded and left the queue. A local start record cannot be mandatory. Define what successors do when a required start is permanently rejected. “Normal scenarios we care about” leaves that failure path open. |
| AC3 — Wake and retry limits | The offline send guard, reconnect deadline and wake budget are testable. It correctly identifies retry limits beyond verify. | Explicitly assert zero delivered offline wakes and no recurring sync wake when no actionable work exists. Exercise a job scheduled before connectivity drops and recovery through a constrained OS wake after process death. Recorded verify output uses at most four wakes over its specific ten-hour shift. The contract sets at most 60 attempts per job during a two-hour outage, growing delay, at most 30 minutes per wait and a mandatory Retry-After floor for 429/503. Keep the ten-minute reconnect check for eligible work with a responding server. A later Retry-After deadline remains binding. |
| AC4 — Durability | Relaunch with persisted state and missing results is the right model. | Require the enqueue, owner and stable key to be durable before the first HTTP effect. Cut over to a fresh engine after enqueue, after a send reply without a result, after a retry result, and after success. Apply actual persist effects and verify pending order, retry eligibility, completion removal and recovered in-flight work. Also test a kill during an outage so recovery does not reset the attempt budget. |
| AC5 — Beyond verify | Calls for independent review and dispositions for findings. | State observable behavior for owner isolation, 401 pause and credential recovery, and permanent rejections leaving the retry loop with appropriate user feedback. Cover a late result after account switch. Specify at least three new regression cases and 3/3 verify plus green given tests from a fresh clone. NOTES.md needs every effect’s platform mapping and model difference, plus physical-device tests. Include completed AI_WORKFLOW.md and unsquashed Git history in the hand-in checks. |

## Evaluation of the original AI recommendations

1. **Send every ready operation in parallel.** Parallelism between jobs supports throughput and isolation. Readiness also depends on earlier unsettled work for that job. HTTP issue order alone cannot guarantee server arrival or commit order, particularly when one request backs off or loses its reply. Stable Wi-Fi and sequential technician input give earlier operations time to finish, and the given tests send one operation at a time. The incident reports completion reaching the server ahead of start, and a separate report of one job impeding others. The latter is a requirement to test, but starter verify demonstrates progress for J6 while J5 fails.
2. **Attach a fresh UUID to every request.** Sending the header and generating a unique ID are sound. Generate the ID once per recorded operation and reuse it across every attempt and relaunch. The server uses the key as its only deduplication identity and a second completion with a different key invoices again. Stable simulator Wi-Fi rarely exercises committed-but-unacknowledged sends and the given test only checks header presence. The incident identifies 14 duplicate completions after lost responses.
3. **Sync unconditionally every 30 seconds.** The desire for timely catch-up is sound. A periodic tick spends wake budget even with an empty queue, and an in-process timer cannot provide reliable background execution after suspension or death. The starter expresses the same cadence through repeated unconstrained OS schedules. Use event-driven foreground progress and OS-owned one-shot work with a connected constraint when queued work needs a future opportunity. Simulator QA on stable Wi-Fi misses the cost of repeated background wakes and physical radio activity. The pilot recorded 30-second wake activity and phones at 38% by midday.

## Confirmed defects

### D1 — Different idempotency key on retry

- **What / where** — engine.js:48 generates an operation key, but engine.js:96 calls idempotency.js:5–7, which generates another UUID on every send.
- **Why / reproduce** — Send a complete on an already started job. Let the server commit it and return status 0 with a timeout after 30 seconds. The probe observed a different key immediately on retry.
- **Impact / fix direction** — The retry can commit again and invoice twice. Send the operation’s original key every time and preserve it durably before the first send.
- **Verify** — Model a server with a key ledger, drop a completion response and assert eventual acknowledgement, identical keys and one commit. Repeat across process death. Enqueue two identical part records and assert distinct keys and two commits.

### D2 — Queue and retry state disappear on launch

- **What / where** — outbox.js:5–11 restores empty arrays and emits no writes. engine.js:31–40, 50 and 108–119 depend on those functions.
- **Why / reproduce** — Enqueue offline, apply returned persistence effects and start a fresh engine online with the resulting storage. The probe found zero persist effects and zero recovered sends.
- **Impact / fix direction** — A normal OS kill can lose unsubmitted work or leave an ambiguous commit with no replay path. Durably record the ordered queue, operation identity, ownership, retry state and terminal changes. Recover transient in-flight work as eligible according to its durable retry state.
- **Verify** — Test cut points before first send, between send and response, between failure and retry, and after success. Assert recovery of queued work, stable identity, correct retry deadline and no resurrection after success.

### D3 — Same-job operations are simultaneously eligible

- **What / where** — dispatcher.js:4–5 filters each operation independently. engine.js:82–85 sends the entire result.
- **Why / reproduce** — Queue start, part and complete for one job offline, then reconnect. All three are sent in one reply. Make start return 503 without committing. A later request can reach the server with no accepted start. A delayed part can also be overtaken after start succeeds.
- **Impact / fix direction** — Server rejects or accepts against recorded order. Select the FIFO head per job before filtering for in-flight state or retry delay. Release the next operation after the head’s outcome permits it. Preserve independent progress for other jobs.
- **Verify** — Assert send effects and server commit order through start failure, lost response and delayed middle operation. Include an independent job that commits while the first head is waiting.

### D4 — Unconditional unconstrained scheduling

- **What / where** — scheduler.js:6–8 always emits a 30-second schedule with empty constraints. engine.js:70–71 and 82–86 rearm it on a wake.
- **Why / reproduce** — Launch empty with offline connectivity. The probe emitted a schedule despite no work or network. A delivered wake would return the same schedule. The recorded verify run observed 716 offline wakes.
- **Impact / fix direction** — Idle and offline wakes waste battery and exceed the shift budget. Cancel stale schedules when no eligible work needs future execution. Schedule one-shot connected work for useful retry or recovery opportunities. Avoid indefinitely postponing an earlier due wake when unrelated events refresh the plan.
- **Verify** — Simulate idle, offline and reconnect periods with OS schedule replacement and constraint enforcement. Assert zero offline sends and wakes, no recurring idle wake, and recovery while the process is absent as well as when it receives a live net event.

### D5 — Every error immediately resends

- **What / where** — retry.js:7–8 always returns nextAt equal to now. engine.js:111–120 immediately pumps again and cannot reach its terminal-rejection branch with the starter policy.
- **Why / reproduce** — Return 503 with retry-after 120, or 422 for a discontinued part. The probe emitted a new HTTP effect in the same reply in both cases. A 401 behaves the same with the rejected token. With 400 ms round trips and continuous responses, a single operation can exceed 60 attempts in about 24 seconds.
- **Impact / fix direction** — Throttle violations, load and battery drain, prolonged auth failure, repeated permanent rejection and possible verify runaway. Classify transient errors and use durable growing backoff with the server deadline as a floor. Suspend invalid credentials pending recovery. Stop retrying known permanent failures and surface them with enough context for action. Use API error details where status alone is ambiguous.
- **Verify** — Drive 429/503 with and without Retry-After, timeout, 401 and 422. Assert first permitted resend time, attempts per job across two hours and a restart, no repeated bad-token sends, and a user-visible terminal rejection with independent work still progressing.

### D6 — Queued work crosses session owners

- **What / where** — engine.js:47 records the owner, but ownership.js:4–5 admits any session. engine.js:95–96 uses the current token.
- **Why / reproduce** — Alice queues offline, logs out, Bob logs in and the phone reconnects. The probe sent Alice’s job event with Bob’s bearer token.
- **Impact / fix direction** — Another account transmits the queued payload. A 403 does not undo that disclosure, and assignment changes could permit a commit. Bind pending work to its original owner and apply that policy to dispatch and scheduling. Define ownerless handling explicitly.
- **Verify** — Exercise Alice → logout → Bob → Alice, including process death and an Alice result arriving while Bob is active. Bob’s requests must contain only Bob’s eligible work. Alice’s pending work must still be available when she returns, unless its own earlier request was acknowledged.

## Potential risks and assumptions

- **Replay window.** The 24-hour key lifetime is a documented bound on deduplication. No reconciliation endpoint is documented. An ambiguous request beyond that window requires an explicit product decision, since automatic resend can duplicate a committed operation and withholding it can strand uncommitted work. Pending operations that have never been attempted present a different case.
- **Conflicting time limits.** Retry-After can exceed 30 minutes or the reconnect deadline, and no maximum server value is documented. Preserve the explicit server prohibition on early resend and record the conflict. Confirm whether the assessment’s timing checks assume shorter server deadlines.
- **Blocked job policy.** A permanently rejected start can make successors invalid. A rejected part followed by completion raises a product question about finishing with missing work. The server contract does not define whether such successors should be held, surfaced or individually resolved. Likewise, 409 already_started alone does not establish that the specific operation committed.
- **Session policy.** Enqueue without a session has no documented owner assignment. Automatically claiming such work risks exposing it to an unrelated account. In-flight responses need correlation to their originating operation and credentials so a stale 401 cannot suspend a fresh session. The effect protocol offers no means to abort HTTP already issued.
- **Recovery and scheduling.** Scheduling belongs to the OS and survives process death. Test launch plus wake at the same timestamp, repeated schedule replacement, cancellation of stale work, and a last outstanding request whose process dies before any result. Assume a known connectivity signal describes what the engine may attempt. Captive portals can still leave a connected phone unable to reach the server.
- **Device boundaries.** The harness applies persistence at reply time and runs on Node. React Native needs durable-write ordering despite asynchronous storage and a supported secure UUID source in place of assuming Node crypto is available. Device checks should cover clock jumps, flaky radios, token changes, force-quit and OS-specific scheduling delays. The ten-minute model target cannot guarantee hardware wake timing on every device.
- **Host scope.** host.js:7–13 delegates documented JSON events to the engine and emits one response line. Malformed input handling is outside the documented event contract. No host change is indicated.
