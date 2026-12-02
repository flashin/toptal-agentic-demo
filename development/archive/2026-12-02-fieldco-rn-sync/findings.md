# Phase 1 consolidated findings

Independent inputs: `analysis/architect-independent.md`, `analysis/codex-independent.md`, `baseline/`, `acceptance-criteria.md`.  
**Phase 1 exit:** Lead decisions recorded below. Phase 2 started.

## Agreement (both audits) — in scope F1–F6

| ID | Issue | Severity | Disposition |
|---|---|---|---|
| F1 | Fresh Idempotency-Key on every send | **Confirmed — must fix** | In scope |
| F2 | Outbox `save`/`restore` stubs | **Confirmed — must fix** | In scope |
| F3 | No per-job FIFO dispatch | **Confirmed — must fix** | In scope |
| F4 | Unconditional 30s schedule | **Confirmed — must fix** | In scope |
| F5 | Immediate infinite retry | **Confirmed — must fix** | In scope |
| F6 | Ownership ignores `op.owner` | **Confirmed — must fix** | In scope |

## Lead decisions on uncertainties

| ID | Decision |
|---|---|
| **U1** | Accept residual risk beyond 24h key memory; document in `NOTES.md` |
| **U2** | Always honour `Retry-After`. 30 min = client backoff only. 10 min reconnect = eligible ops only; blocked ops must not block other jobs. Persist deadlines; eligibility-based scheduling, not polling. In `NOTES.md` |
| **U3** | Permanent failed `start` → dead + surface; do not send later ops for that job; other jobs continue |
| **U4** | `409 already_started` = **permanent conflict** (not success, not retryable). Surface; **preserve** later queued ops; **block sync for that job**; other jobs continue. Reuse U3 permanent-failure handling. Document server-side reconciliation need in `NOTES.md`. **Regression coverage required** |
| **U5** | Set owner when session at enqueue; never send `owner == null`; no auto-claim on login |
| **401** | **Session/owner auth pause (not per-job block).** Surface; preserve ops+keys; no retries while that owner’s current credential is the rejected one; resume on same-owner login with a **new** token; do not clear permanent job failures. Other owners keep syncing. Late 401 for an old token must not freeze a newer login. Captured as **AC6**; regressions required. |
| **AC2.3** | Permanent failure of **any** job head blocks that owner’s job; preserve successors (confirmed); regression for non-`start` head required |

## AI recommendations

Unsound as implemented for same-job parallel sends, fresh UUID per request, and unconditional 30s sync (see independent analyses).

## Baseline

- `HEAD` `c10e9a07e7f0dd9a9faf90ec299302e7c1a68d54`
- `npm test` 4/4 · `npm run verify` 0/3 — `baseline/`
