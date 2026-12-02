# Architect independent analysis (React Native starter)

Analysed against `TASK_BRIEF.md`, `_shared/CONTRACT.md`, `_shared/docs/*`, and `react-native/src/engine/*`.  
Baseline: given tests 4/4 green; `npm run verify` **0/3** (`baseline/`).  
This note was prepared from the code and assessment docs; Codex’s report was not used as an input to the defect list below.

## Original AI recommendations (independent evaluation)

| # | Recommendation | Judgment | Why (contract / platform / field) |
|---|---|---|---|
| 1 | Send every pending op ASAP **in parallel** | **Unsound for same job**; cross-job concurrency can be OK | Server requires `start` before later kinds (`409 out_of_order`). Parallel send of one job’s queue races the network. Simulators with one-at-a-time tests hide this. Incident: complete before start; also “one job holds up others” is a *different* failure mode to avoid when fixing ordering. |
| 2 | Fresh UUID **per request** as Idempotency-Key | **Unsound** for retries of the same logical op | Server dedupes **only** on key; lost ack + new key ⇒ second commit / double invoice. Simulator rarely loses acks. Incident: 14 double completes. Generating a key once per op and reusing it is the contract-aligned approach. |
| 3 | Unconditional sync every **30 s** | **Unsound** as stated | Task brief: no wakes while offline, no polling, handful of wakes / 10h. Unconstrained repeating schedule burns battery; OS `schedule` should be constrained and purposeful. Simulator Wi‑Fi hides radio cost. Incident: 38% by noon, 30s wakes. |

## Confirmed defects (code)

### A1 — Idempotency key regenerated every send
- **Where:** `idempotency.js` `keyFor` always `randomUUID()`; `engine.js` also sets `op.key` on enqueue but send uses `idempotency.keyFor(op)` instead of that stable key.
- **Why:** Each attempt looks like a new operation to the server.
- **Reproduce:** Enqueue `complete` online → `http` with key K1 → `result` status 0 timeout → pump/retry → new `http` with K2 ≠ K1.
- **Impact:** Double invoice after lost ack (verify check 1).
- **Fix direction:** Persist one key per op; send that key on every attempt.
- **Verify:** Own test + verify check 1.

### A2 — Outbox not persisted / not restored
- **Where:** `outbox.js` `restore` → empty; `save` → `[]` (no `persist` effects).
- **Why:** Kill + `launch` drops queue, keys, retry state.
- **Reproduce:** Offline enqueue → inspect effects (no persist) → new `Engine` + `launch` with any storage → ops gone.
- **Impact:** Lost work; cannot safely replay after ambiguous commit.
- **Fix direction:** Serialize ops/dead (incl. key, attempts, nextAt, owner) via `persist`; restore on `launch`.
- **Verify:** Kill/relaunch regression tests.

### A3 — No per-job FIFO dispatch
- **Where:** `dispatcher.nextBatch` returns **all** ops with `!sending && nextAt <= now` (any job).
- **Why:** One pump can emit start+add_part+complete together for one jobId.
- **Reproduce:** Offline enqueue start, add_part, complete → `net: wifi` → multiple `http` in one reply for J1.
- **Impact:** Out-of-order server rejects / wrong commit order (verify check 2).
- **Fix direction:** At most one in-flight / eligible head per jobId; allow other jobs’ heads in parallel.
- **Verify:** Ordering + isolation tests + verify check 2.

### A4 — Unconditional 30s schedule, empty constraints
- **Where:** `scheduler.plan` always `{ schedule, id:'sync', delayMs:30000, constraints:{} }`; rearmed on every `pump`/`wake`.
- **Why:** Wakes even with empty queue / offline; no `connected` constraint.
- **Reproduce:** `launch` offline, empty storage → still get `schedule` 30s; wake → schedule again.
- **Impact:** Battery / verify check 3 (716 offline wakes, 1195 total in baseline).
- **Fix direction:** Schedule only when useful; use network constraints; `cancel` when idle; avoid polling loop.
- **Verify:** Offline/idle wake assertions + verify check 3.

### A5 — Retry policy is immediate forever
- **Where:** `retry.decide` always `{ action:'retry', nextAt: now }`. Engine has a `dead` path but starter policy never returns `dead`.
- **Why:** Ignores `Retry-After`, backoff, attempt budget, permanent errors (422/401/…).
- **Reproduce:** `result` 503 with `retry-after: 120` → immediate another `http` in same turn.
- **Impact:** Contract violations; runaway risk; useless retries of permanent failures.
- **Fix direction:** Honour Retry-After; exponential/bounded backoff; mark terminal failures dead + `surface`.
- **Verify:** Unit/regression for 429/503/422/401; watch attempt counts.

### A6 — Ownership check ignores recorded owner
- **Where:** `ownership.mayHandle` only `session != null`; enqueue stores `owner` but dispatch does not compare.
- **Why:** After logout/login as another user, prior user’s ops send with new token.
- **Reproduce:** Alice enqueue offline → logout → Bob login → net wifi → Alice’s op sent as Bob.
- **Impact:** Wrong account / 403 / possible cross-user data send.
- **Fix direction:** Only send ops owned by current session user (define ownerless policy).
- **Verify:** Session-switch regression.

## Potential risks / assumptions (not fully proven here)

- Behaviour of `409 already_started` on retry of our own start (treat as success vs surface) — product/contract nuance.
- 24h idempotency key retention on server — very long offline after first attempt.
- Whether `constraints: {}` is treated as unconstrained by harness (baseline suggests wakes still fire offline).
- Host/`rnAdapter` out of scope; Node `crypto.randomUUID` vs RN runtime for production app (tests run under Node).

## Gaps in given tests

Given tests never cover: lost ack + retry key stability, persistence across launch, multi-op same job, multi-job isolation, scheduler wake budget, Retry-After/backoff, owner switch, permanent 422.
