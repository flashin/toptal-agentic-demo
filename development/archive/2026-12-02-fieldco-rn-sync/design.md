# Implementation design (Phase 3)

**Stack:** `react-native/src/engine/` (plain JS). Host/protocol unchanged.  
**Goal:** Green `npm test` (given + regression) and `npm run verify` 3/3.  
**Style:** Fix existing modules in place. No new frameworks.

Lead decisions: U1–U5; **AC2.3** (any permanent head failure blocks that owner’s job); **401 = session/owner auth pause (Option B, session-level)** — see below.

## Op + engine state

Queued op fields: `jobId`, `kind`, `payload`, `owner` (user at enqueue or `null`), `key` (stable Idempotency-Key), `attempts`, `nextAt`, `sending` (cleared on `launch`).

Also persist:

- `dead[]` — permanently failed head ops (removed from active FIFO head)
- `blockedJobs: { [owner + '\0' + jobId]: { owner, jobId, reason, at } }` — permanent head failure for **that owner’s** job; successors stay in `ops` (**AC2.3**, **U3/U4**)
- `authPause: { [user]: { tokenFp: string } }` — **401 handling**: owner paused while current usable token is still the rejected one (see below)
- `sendTimestamps: { [jobId]: number[] }` — rolling send times; max **60** in any preceding 2h (contract)

## Persistence (F2)

One storage key (e.g. `outbox`) → JSON of `{ ops, dead, blockedJobs, authPause, sendTimestamps }`.

- Persist on queue/block/auth-pause/retry changes and in the **same reply** as each `http` send.
- In-flight without result: keep op in `ops`; clear `sending` on `launch`; resend with same `key` when eligible.
- In-flight map also remembers a **non-secret token fingerprint** for the credential used on that send (e.g. short hash of token—not the raw bearer in storage if avoidable; fingerprint may live only in memory for the live process, and in `authPause.tokenFp` when a 401 is recorded).

## Module changes

### `idempotency.js` (F1)
`keyFor(op) => op.key` only.

### `ownership.js` (F6/U5)
`mayHandle(op, session)` ↔ session present ∧ `op.owner != null` ∧ `op.owner === session.user`.  
Never auto-assign owner on login.

### `dispatcher.js` (F3) — head first **per (owner, jobId)**
For each `(owner, jobId)` group in `ops`:

1. `head` = oldest op in the group.
2. If that owner is auth-paused **for the current session token** (see 401 rules) → skip group.
3. If `blockedJobs` has that owner+jobId → skip group.
4. If head not dispatchable (`sending`, `now < nextAt`, `!mayHandle`) → skip group.
5. Else head may be sent.

Multi-group OK (Alice and Bob independent). Same rule for scheduling eligibility.

### `retry.js` + engine `onResult`

**2xx:** remove op from `ops`; persist; pump.

**401 — auth pause (Lead Option B, owner/session level), not job block:**

`401` means the **credential used for that request** is invalid. Tie the pause to that credential so a **late** 401 cannot freeze a newer login.

1. On send: remember `reqId → { op, tokenFp }` for the token actually used.
2. On `401`: compare `tokenFp` from that request to the pause logic:
   - Record `authPause[op.owner] = { tokenFp }` for the **rejected** fingerprint; `surface` auth problem **only if** that fingerprint is still the current session token for that owner (or no newer token is active for them).
   - If the owner has **already** logged in with a **different** token than `tokenFp`, **do not** pause the new session and **do not** surface as if the new token failed—just release the old in-flight req and keep ops queued.
3. Clear `sending` on that op; **do not** treat as normal backoff/`nextAt` retry; **do not** set `blockedJobs` for 401 alone.
4. Preserve all pending ops and keys.
5. While `session.user === U` and `authPause[U].tokenFp` matches current token fingerprint: do not send U’s ops; do not schedule retries for U’s work. Other owners unaffected.
6. On `login` U with token T: if `authPause[U]` exists and `fp(T) !== authPause[U].tokenFp`, **clear** the pause (new credential). If `fp(T) === authPause[U].tokenFp`, keep paused (same bad token). Never clear `blockedJobs` on login.
7. Relaunch with a still-rejected credential keeps the pause; eligible resume only after a different token for that owner.

If Bob is active when Alice’s old request returns `401`, record/reject for Alice’s credential only; Bob keeps syncing.

**Permanent head failure** → `failHeadPermanently(op, detail)` (**AC2.3**):

- `surface`; move failed head to `dead` (or equivalent); set `blockedJobs[owner+jobId]`; **do not** retry head; leave successors in `ops`.
- Triggers: `403`/`404`/`422`/`400` on any head kind; `409 already_started` on `start` (**U4**). Not used for `401`.

**Retryable:** `429`/`503` with `nextAt = max(now+clientBackoff, now+retryAfterMs)` when `Retry-After` parses; malformed/missing → client backoff only. Never shrink valid `Retry-After`. `status===0` and rare `409 out_of_order` → client backoff.

Client backoff: `min(30*60_000, 1000 * 2^min(attempts, 10))`.

**Attempt budget:** before each send, prune timestamps to 2h; if ≥60 → `failHeadPermanently` (budget); else append `now`, persist, then `http`.

### `scheduler.js` (F4) + in-flight recovery

- No 30s polling. Schedules use `constraints: { network: 'connected' }`.
- Idle: `cancel` `sync`.
- Offline / `nextAt` waits: one-shot delay (min 1s if needed).
- **Skip scheduling retries for auth-paused owners’ work.** Still allow schedules that only serve other owners or non-auth recovery needs.
- In-flight recovery: while awaiting results, arm `sync` with **positive** delay (~30s). Same-process `wake`: do not duplicate live `reqs`; only refresh schedule. After process death `launch`: clear `sending`; resend eligible heads with same keys.
- Cancel when nothing left to send/recover for non-paused work.

### `engine.js` wiring

- `reqId → op`; apply `result` even after logout/switch.
- Logout: stop sends for everyone in this process session; keep queues; apply in-flight results.
- Login clears **only** that user’s auth pause (if any).

## Regression coverage to add (Phase 4 / amend suite)

1. Current-token `401` → surface; that owner stops sending; ops+keys preserved; no retry schedule for them; unrelated `blockedJobs` unchanged; pause survives relaunch with same token.
2. Same owner logs in with a **different** token → eligible ops send with **same** keys; permanent job blocks still blocked; same-token login does not resume.
3. Owner A auth-paused → owner B still sends.
4. **Ordering race:** send with token A → login with token B → delayed `401` for token A arrives → must **not** pause token B; can still send with original keys.

## Out of scope
Host, verify.py, other stacks, platform sketch, server reconcile (**U1** → NOTES).

## Validation
`npm test` → green; `npm run verify` → 3/3.

## Alternatives rejected
Global single-flight queue; `already_started` as success; clamping `Retry-After`; treating `401` as per-job permanent block (Lead chose session/owner pause instead).
