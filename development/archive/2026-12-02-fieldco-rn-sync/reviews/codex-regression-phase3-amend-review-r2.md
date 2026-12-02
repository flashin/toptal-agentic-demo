# Codex review — regression suite Phase 3 amend (r2)

## Verdict: REQUEST CHANGES

The acceptance criteria capture the Lead's 401 and AC2.3 decisions. The amended tests still allow an auth pause that repeatedly wakes the phone or loses pending work, and a permanent block that also stops another owner's job.

## Findings (confirmed defect / potential risk / assumption)

- **Confirmed defect — AC6 checks HTTP suppression but leaves retry scheduling unchecked.** The owner-wide test (lines 428–446) accepts a `schedule` on 401, then delivers one wake and checks only its HTTP output. A paused queue can keep replacing the retry wake indefinitely and pass. The fixture has no other eligible work, so it can distinguish a pointless retry wake from scheduling for an unrelated job. The generic `surfaceEffects(...).length > 0` checks (lines 432, 501, 544) also accept a permanent-job error message for 401. Check that the surface identifies an authentication problem using its public fields, allowing different reason codes or wording.
- **Confirmed defect — AC6 can lose the queued successor.** The owner-wide test records J1 `complete` but ends after observing the resumed J1 `start` and J2. A 401 handler that discards J1's successor and restores the head with its original key passes. The relaunch test queues only a head before the 401, so it cannot detect that loss either.
- **Confirmed defect — AC2.3 does not check the owner boundary.** The add-part case uses Alice's J1 and J2, and the AC6 permanent-block case also uses Alice alone. A durable block keyed only by job ID passes those cases and wrongly blocks Bob's J1. The Alice/Bob auth test uses different job IDs and creates no permanent block.
- **Potential risk — preservation assertions impose a storage schema.** `queuedOpsFromStorage` (lines 39–50), used for the AC2.3 and AC6 blocked-successor checks, requires a JSON array or a top-level `ops` array with direct `kind` and `jobId` fields. Those are storage-layout assumptions. AC4 explicitly leaves the shape open. Persist effects and relaunch behavior are public. A permanently blocked successor cannot be proven present by observing silence alone, because the contract has no unblock or queue inspection event. If direct preservation coverage uses a storage reader, identify it as a representation-aware check and keep it separate from the contract-level assertions.
- **Potential risk — scheduler probes can both miss behavior and reject valid behavior.** `wakeFrom` (lines 58–72) adds a delay to the caller's probe time instead of the schedule's emission time, selects only the first schedule, and falls back to an invented `sync` wake. The main 401 scenario jumps beyond 31 minutes, then logs out at t=50. The AC2.3 scenario snapshots after a wake past 31 minutes, then relaunches at t=100. The Retry-After case wakes a potentially canceled or replaced ID from the 503 result and adds the delay to an already-due timestamp (line 515). These probes can miss a retry or deadline regression and require behavior on wake events the OS would never deliver.

## Missing or outdated scenarios

- **AC6:** Acknowledge J1's resumed head and observe its recorded `complete` under the new token. Include the successor before the 401 in the relaunch fixture if using that fixture to exercise durable preservation. Probe the quiet paused queue for retry scheduling, including after same-token login.
- **AC2.3:** After the add-part rejection, check Alice's blocked job on a real dispatch trigger after relaunch and check that Bob's work for the same job ID remains eligible. The current test checks only relaunch output for J1 and ignores J1 in the later J2 enqueue output. It also discards the original `complete` enqueue effects, so its pre-failure ordering assertion examines the earlier add-part enqueue instead. A separate `complete`-head case would broaden coverage, but the Lead requires a non-start regression and add-part satisfies that requirement.
- **U5:** The new later-wake and reconnect assertions are appropriate. The starter fails earlier on login. A positive control with fresh Alice-owned work would make later silence more informative, but this is outside the blocking AC6/AC2.3 gaps.
- **Starter summary:** Replace the “typical” alternatives with actual first failures. AC2.3 fails at the missing add-part surface (line 387). The first three AC6 cases fail at the missing surface (432, 501, 544). Delayed 401 fails because J1 does not resume under the new token (604). Relaunch fails because fresh work sends with the rejected token (643). U5 fails because login emits HTTP (295).

## False-green risks

The unchanged starter fails all seven targeted AC2.3, AC6, and U5 cases. The failures establish that the current assertions catch something on the starter. Several stop at the missing surface before the later pause or preservation assertions run. A partial fix that surfaces and suppresses sends while rearming wakes, drops the queued successor, or scopes permanent blocks by job ID alone can still pass the amended cases.

The stale-401 test's pre-existing new-token attempt branch also discards the acknowledgement's effects and checks only that J2 can send. A handler that corrupts J1's new attempt without freezing Alice globally can pass that branch. A queued J1 successor would let the test verify progress on J1 itself.

## Required changes

1. Check auth-specific surfacing, no retry scheduling in a paused-only fixture, and actual successor dispatch after fresh-token recovery. Use monotonic event times and drive relevant wakes from current schedule effects, honoring replacement and cancellation. Check Retry-After on both sides of the actual deadline.
2. Strengthen the non-start permanent-failure case to inspect the successor enqueue and post-relaunch dispatch effects, and exercise owner isolation with the same job ID. Document the storage assumption if a representation-aware preservation assertion remains.
3. Refresh the starter evidence after the test amendments and record the actual first assertion that fails in each targeted case.

## Notes

Reviewed the current criteria, targeted test cases and helpers, and both starter artifacts against the assessment documents and Lead decisions. Ran `npm test` from `react-native/` at `c10e9a0` with no tracked source diff under `react-native/src`. The run reproduced the recorded 26 tests, 5 passes, 21 failures, and the targeted first failure locations. This pass changed only this review.
