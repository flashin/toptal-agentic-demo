# Acceptance criteria (Phase 1 + Lead policies through Phase 3)

Source of truth: `TASK_BRIEF.md`, `_shared/CONTRACT.md`, `_shared/docs/*`, Lead decisions in `findings.md`.  
Stack: `react-native/`.

---

## AC1 — No double invoice

1. Same logical op → same `Idempotency-Key` on every attempt (incl. after timeout / kill).
2. Eventually acknowledged once inside the normal replay window; no second commit for that op.
3. Distinct enqueues → distinct keys even with identical payloads.

## AC2 — Per-job FIFO; other jobs progress

1. Per owner + `jobId`, only the unresolved head may be sent; full recorded order (not only start-before-rest).
2. A delayed / in-flight / retrying head on job A must not prevent eligible heads on job B (including other owners).
3. Permanent failure on a job’s head of **any** kind (`start` / `add_part` / `complete`): that **owner’s** job stops syncing; queued successors **preserved** but not sent; other jobs continue (**U3** / **U4** / Lead **AC2.3**). Survives relaunch.

## AC3 — No pointless work; eligibility-based retry

1. Offline: no `http` sends; no pointless background wake loop / unconditional polling schedule.
2. Reconnect: eligible queued work leaves within ten minutes.
3. Honour `Retry-After` always; client backoff grows and is capped at 30 minutes; persist retry eligibility across process death; no premature send of ineligible ops; they must not block other jobs (**U2**). Respect the contract attempt budget (60 sends / job / rolling 2h).

## AC4 — Process death

Persist enough queue identity (keys, owner, order, retry eligibility, permanent job-failure state, auth-invalid pause) that `launch` still meets AC1–AC3 and AC6. Exact storage shape is an implementation choice.

## AC5 — Ship-safety extras

Owner isolation (F6/U5); permanent conflicts surfaced (`422`, failed start, `409 already_started`); ≥3 dangerous regression tests; verify 3/3 + green given tests on fresh clone; `NOTES.md` / `AI_WORKFLOW.md` complete (incl. U1/U2/U4 documentation notes).

## AC6 — Invalid session (401)

API: `401` means the session/credential is not valid (not a per-job conflict).

1. On `401` for an owner’s **current** credential: surface the authentication problem; **pause that owner’s sync** (all their jobs); preserve all pending ops and their idempotency keys; **do not** schedule retries for that owner while the credential remains invalid.
2. Other owners must still be able to synchronize their own operations.
3. Same owner logging in with a **new** (different) token resumes **eligible** ops with the **same** keys. Unrelated permanent job failures must **not** be cleared. Existing Retry-After / backoff deadlines for that owner’s ops remain in force (**U2**).
4. Same owner logging in again with the **same** rejected token must **not** resume.
5. A late `401` for an **old** token must not pause or freeze a **newer** login for that owner (ops remain eligible under the new credential, same keys).

## Policy hooks

- **U3:** permanent failed `start` → surface, dead/block job, keep later ops unsent, other jobs move.
- **U4:** `409 already_started` → same permanent-conflict handling as U3 (not success, not retry). Document server-side reconciliation need in `NOTES.md`.
- **U5:** never send `owner == null`; set owner at enqueue when session exists; no auto-claim on login (incl. later wakes after login).
- **AC2.3:** permanent failure of **any** head kind blocks that owner’s job; successors preserved.
- **401:** session/owner auth pause (not per-job block); see AC6.
- **U1/U2:** residual risks / Retry-After notes → `NOTES.md`.
