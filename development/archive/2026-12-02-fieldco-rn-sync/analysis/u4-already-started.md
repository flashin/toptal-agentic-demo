# U4 investigation — `409 already_started` (no code changes)

Question from Lead: if we treat `409 already_started` as success, could later `add_part` / `complete` run twice after an upgrade from the unstable-key app? Also: when can `409` happen after an idempotency fix, and does the contract support treating it as success?

## What the API and harness actually do

Order of checks in `_shared/verify/verify.py` (model of the server):

1. If `Idempotency-Key` was seen before → return **stored response** with `idempotent-replay: true` (no new commit).
2. Else if `kind == start` and job already started → **`409 already_started`** (no new commit).
3. Else if not started and kind is `add_part`/`complete` → `409 out_of_order`.
4. Else commit and remember the key for 24h.

So:

- **Same key again** → you should get the **old success (or old error)**, not `already_started`.
- **`409 already_started` means:** this request’s key is **new to the server**, but the job is **already started** (by some earlier commit that used a **different** key, or by another client).

`_shared/docs/api-contract.md` lists `409 already_started` as its own case. It does **not** say the client should treat it as success. The documented safe replay path is: **resend the same Idempotency-Key**.

## What the current React Native starter does

| Piece | Behaviour |
|---|---|
| `engine.js` enqueue | Stores `op.key = randomUUID()` on the op object |
| `idempotency.js` `keyFor` | Ignores `op.key`; returns a **new** UUID on **every send** |
| Wire header | Uses `idempotency.keyFor(op)`, so the key that hit the server is **not** the stored `op.key` |
| `outbox.js` | `save` → no persist effects; `restore` → empty queue |
| `onResult` | Only HTTP 2xx clears an op; `409` goes to `retry.decide` → starter always retries immediately |

Important consequence: even the in-memory `op.key` is **not** what was sent. After a lost ack, the starter cannot resend the key the server already saw, because that wire key was never kept.

## Lead’s upgrade scenario (old app → fixed app)

Story:

1. Old app sends `start`, `add_part`, `complete` with **unstable** keys; some replies are lost; server may already have committed some/all of them.
2. App is updated to a build that uses stable keys and better persistence.
3. If we treat `409 already_started` on `start` as “done” and then send later ops with **new** stable keys…

### Against current persistence

Today, after process death / cold start, `outbox.restore` returns **empty**. So a normal upgrade that restarts the process **does not keep** the old in-memory queue at all. The dangerous path is not “resume same op objects,” it is:

- user/app **re-creates** the same logical work as **new** enqueue(s), or  
- some future persistence fix restores ops but **without** the keys that were actually on the wire under the old `keyFor` behaviour.

### If queue/ops somehow survive into the new logic

Assume we later persist ops and change `keyFor` to return `op.key`:

1. Old send used wire key `W1` (random, not stored as the send key). Server committed `start` under `W1`. Reply lost.
2. New code sends `start` with stored `op.key` = `L1` ≠ `W1`.
3. Idempotency map misses `L1` → server returns **`409 already_started`**.
4. If client treats that as success and drops `start`, it then sends `add_part` / `complete` with keys `L2` / `L3`.
5. If those kinds were **already committed** under old wire keys `W2`/`W3`, the new keys are **different** → API rule: **new keys = new commits** → **double `add_part` / double `complete` / double invoice**.

So **yes: the Lead’s concern is valid** for “server already has the events under other keys + client continues the queue with new keys.” Treating `409 already_started` as success **increases** that danger by clearing the gate and allowing later ops to send.

If later ops were **never** committed under the old app, sending them after a true server-side start can be correct—but `409` alone does **not** tell you whether later events already exist. The contract has **no** “list events for job” API.

## When can `409 already_started` still happen **after** we fix idempotency properly?

Assume fix: one key per logical op, that key is what we send, and we persist it before/with the first send.

| Situation | Likely server response |
|---|---|
| Retry same `start` after lost ack / kill | **200 (or stored error) + `idempotent-replay`**, because same key hit first |
| Two different `start` enqueues for same job (two logical ops, two keys) | First commits; second → **`409 already_started`** |
| Another device/session already started the job; we send our own `start` with a new key | **`409 already_started`** |
| Migration / bug where wire key ≠ stored key (old app or bad persist) | **`409 already_started`** on retry |
| `start` never reached server; job not started | Normal **200** (or other errors), not `already_started` |

So after a correct fix, **our own lost-ack retry should not need `409`-as-success**. The healthy path is idempotent replay on the same key.

## Is treating `409 already_started` as success supported by the contract?

**No.** The contract supports:

- dedupe by **same** Idempotency-Key, and  
- `409 already_started` as a **conflict** when a **new** start is attempted on an already-started job.

It does **not** define `already_started` as “acknowledge this client op as complete.” Codex’s earlier note matches this: `409 already_started` alone does not prove *this* operation’s key committed.

## Revised recommendation for U4 (for Lead)

1. **Do not** treat `409 already_started` as automatic success.  
2. Prefer: **surface** (and stop retrying that `start` as a quiet success)—e.g. mark dead / needs attention—so we do **not** blindly release `add_part`/`complete`.  
3. Rely on **stable keys + persistence** so normal retries get **idempotent replay**, not `409`.  
4. Document in `NOTES.md`: upgrades from the broken key behaviour cannot reconstruct old wire keys; residual risk of duplicate later events if work is re-queued; no server API to reconcile.

Alternative (stricter product): on `409 already_started`, surface and **hold the whole job** until a human confirms—safer against doubles, worse UX.

No production code changed in this investigation.
