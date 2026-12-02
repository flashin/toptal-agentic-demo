# AI_WORKFLOW.md

## 1. Tools and models

| Role | Tool | Used for |
|---|---|---|
| Architect / Developer | Cursor (Composer / Auto) | Requirements, acceptance criteria, independent starter analysis, design options, production fixes, regression gaps, submission docs |
| Independent reviewer | Codex CLI (`codex exec`) | Blind starter critique vs contract; Phase 4 audit rounds (fresh session first); design/diff follow-ups |
| Test Engineer | Separate Cursor session | Independent regression suite from assessment docs (no production edits) |
| Human | Technical Lead | Approvals, Option B 401 policy, phase gates, commits |

Why: Cursor for iterative design/implementation in-repo; Codex for an independent second opinion that is not polluted by the same chat context; a separate test session so expected behaviour is not reverse-engineered from the proposed fix.

## 2. One incorrect / incomplete AI suggestion (from our sessions)

**Suggestion (implementation / early Phase 4 path):** On HTTP `401`, set a session-level auth pause and clear it when any later `session` event carries a token. Treat every `401` `result` the same, regardless of which request/token era produced it.

**Why it was wrong:** After Alice → Bob → Alice (new token fingerprint), a **late** `401` for Bob’s in-flight request can arrive. Pausing again on that stale failure would freeze Alice’s valid session even though her token is good. The contract needs “pause while this owner’s current credentials are invalid,” not “pause on every historical 401.”

**How we noticed:** Independent Codex Phase 4 audit (round 3) plus a regression that rotates A→B→A and delivers Bob’s late `401` afterward; Alice’s subsequent enqueue must still send.

**How we validated:** Added `authGen` (or equivalent) stamped on each outbound request; only a `401` whose generation matches the **current** pause generation may (re)assert `authPause`. Regression `late 401 from older session after A→B→A does not pause new Alice` fails on the buggy code and passes after the stamp check; full suite + `verify` stayed green.

(Other real misses we caught similarly: AI design note/`ai-recommendation.md` incomplete vs field incidents; early scheduler woke unconditionally offline; client backoff vs long `Retry-After` conflation—each fixed under TDD + review, not assumed from green given tests alone.)

## 3. What we deliberately did not hand to the AI

- Final architecture and 401 policy choice (**Lead Option B**): session/owner pause, preserve ops/keys, no retries while invalid, resume on new token fingerprint, permanent blocks unchanged, other users still sync. Agents proposed options; Lead decided.
- Editing `_shared/verify/verify.py` or the host protocol—out of bounds regardless of AI suggestions.
- Commits and phase transitions—Lead only.
- Blind review inputs: Codex’s first Phase 4 pass did not receive prior findings until after its initial analysis (independence rule).

## 4. Before / after verify

**Before (starter)** — recorded in `development/archive/2026-12-02-fieldco-rn-sync/baseline/npm-verify.txt`:

```
FAIL  check 1: … same Idempotency-Key on every attempt of an op: False
FAIL  check 2: … out-of-order: 295 (want 0)
FAIL  check 3: … offline wake-ups: 716; shift wakes: 1195 (want <= 4)
0 / 3 passing
```

**After (final engine)** — `development/archive/2026-12-02-fieldco-rn-sync/baseline/verify-after-phase4.txt` / Phase 5 fresh-tree run:

```
PASS  check 1: … same Idempotency-Key … True; one commit each
PASS  check 2: … out-of-order: 0; J6 not blocked by J5
PASS  check 3: … offline sends/wakes 0; shift wakes 0; reconnect ≤ 10 min
3 / 3 passing
```

Given unit tests remained green; added regressions under `react-native/test/regression.test.js` (35 cases covering idempotency, FIFO/heads-only, backoff/`Retry-After`, offline scheduling, 401/authGen, permanent blocks, budget defer).

## 5. Ownership — harness gaps / how to find out on a device

Harness gaps that worry us most (also listed in `NOTES.md`):

1. **OS scheduler fidelity** — iOS BGTaskScheduler / Android Doze vs exact `delayMs`. Device: leave app backgrounded overnight with a short Retry-After and confirm wake + single send, no poll storm.
2. **Lost ack after real HTTP** — server 200, client never gets body. Device: proxy/drop responses; confirm one Idempotency-Key and one server row.
3. **Auth refresh UX** — pause surfaces; only a **new** token resumes. Device: force 401, sign in again, confirm queue drains; re-supply same token does not.
4. **Persist durability** — kill during AsyncStorage write. Device: crash injection around enqueue/send; relaunch restores outbox and keys.

Until those pass on hardware, treat verify 3/3 as necessary but not sufficient for ship.
