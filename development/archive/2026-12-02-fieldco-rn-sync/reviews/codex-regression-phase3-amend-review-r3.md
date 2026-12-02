# Codex review — regression suite Phase 3 amend (r3)

## Verdict: REQUEST CHANGES

The current criteria capture the Lead’s 401 and AC2.3 decisions. The amended suite still permits credential recovery to discard an existing retry deadline and permanent non-start failure to discard work that was already queued.

## Findings (confirmed defect / potential risk / assumption)

- **Confirmed defect — AC6.3 does not exercise a deadline across credential recovery.** The 503 is delivered at line 558, after the new-token login at line 538. This verifies ordinary Retry-After handling under the new token. An engine that clears retry deadlines on credential recovery and honors every subsequent 503 can pass. AC6.3 and Lead U2 require existing deadlines to remain in force. [Criterion](../acceptance-criteria.md#L40) · [Test](../../../react-native/test/regression.test.js#L538)
- **Confirmed defect — AC2.3 does not verify preservation of an already queued successor after a non-start failure.** The 422 arrives at line 394 and the first successor is enqueued at line 403. A 422 handler that deletes existing successors, persists the owner/job block, and retains later enqueues can pass this test. The 403 and 409 cases cover different result paths. [Lead decision](../findings.md#L27) · [Test](../../../react-native/test/regression.test.js#L388)
- **Confirmed defect — the no-active-retry assertion can accept an active schedule.** The helper examines only the current reply and treats every matching cancel as final. Under the contract, a previous schedule survives until canceled, replaced, or consumed, and a cancel followed by a schedule for the same ID leaves a wake armed. The helper misses both cases. Several paused-event probes also check only HTTP, allowing an implementation to rearm on a wake while keeping the observed per-reply schedule assertions green. [Helper](../../../react-native/test/regression.test.js#L81) · [Paused wake](../../../react-native/test/regression.test.js#L476) · [Contract](../../../_shared/CONTRACT.md#L25)
- **Potential risk — wake timing can hide failures or reject valid behavior.** The owner-wide test calls a wake based at 20 after an enqueue at 30. With no schedule, the synthetic event goes back to 20. The AC2.3 test advances to at least 1,860,040 before relaunching at 200,000. Its later wake can also land beyond the next fixed timestamp if launch emits a schedule. These timelines do not model an ordinary forward-running harness clock. [401 timeline](../../../react-native/test/regression.test.js#L471) · [AC2.3 timeline](../../../react-native/test/regression.test.js#L403)
- **Assumption — the storage check is representation-aware.** The documented array or `{ops:[...]}` probe is reasonable for asserting retention where the protocol exposes no queue inspection. The criteria leave storage shape open, so a different implementation may need a corresponding test adapter. Match the retained operation by owner and identity or distinctive payload where the representation permits it. [Storage helper](../../../react-native/test/regression.test.js#L39) · [Criterion](../acceptance-criteria.md#L26)

## Missing or outdated scenarios

- An existing Retry-After for Alice’s delayed job when a second Alice job receives 401, followed by new-token login before the deadline.
- A successor already waiting behind a non-start head when the head fails permanently. The existing late-enqueue and same-job-ID Bob checks cover separate parts of AC2.3.
- A pending retry wake carried into the 401 transition, with scheduler state checked after the transition and later paused dispatch triggers. The current starter summary accurately describes the first assertions reached by the existing tests.

## False-green risks

A deadline-resetting login handler, a 422 handler that drops already queued successors, or an auth pause that suppresses HTTP while leaving a retry loop armed can satisfy the current assertions. The post-recovery 503, storage presence check for a later enqueue, and reply-local scheduler assertion each leave the corresponding failure path unobserved.

## Required changes

1. Set Retry-After on one job before another job receives 401 for the same credential. Recover with a fresh token before the deadline. Assert eligible work resumes, the delayed job emits no HTTP on login or a pre-deadline trigger, and it can send at or after the deadline with its original key.
2. Enqueue a distinguishable successor while the `add_part` head is in flight. Inspect the enqueue and 422 replies for premature sends, then verify the queued successor remains durable and unsent across relaunch. Keep the existing late-enqueue and Bob same-job-ID coverage.
3. Exercise an armed retry wake and apply schedule and cancel effects in reply order across the relevant events. Check that the auth-paused work leaves no active retry schedule when it is the only work that could require one. Check subsequent paused probes for rearming and use forward-moving event times in the changed scenarios.
4. Refresh the starter transcript and summary after the suite changes, recording the first failing assertion for each changed case.

## Notes

The current suite rerun against the unchanged starter at `c10e9a0` produced 26 tests, 5 passes and 21 failures. All 21 first failing assertion locations matched the supplied transcript. The delayed-401 case first fails on the changed idempotency key at line 654. The other amended 401 cases first fail on the missing auth surface, and the AC2.3 case first fails on the missing `add_part` surface. These results establish that the starter fails those cases. The later assertions did not run in those cases. [Transcript](../baseline/regression-fail-on-starter-phase3-amend.txt) · [Summary](../baseline/regression-fail-summary-phase3-amend.md)

The assessment documents and Lead decisions supplied the expected behavior. Only this review file was edited.
