# Independent regression-suite review, Round 2

**REQUEST CHANGES for the Phase 3 Lead gate.** The revision now captures the FIFO successor on success, checks a real key on relaunch, observes the long Retry-After result and deadline, checks both signed-out events, and verifies that permanent failures surface and preserve the specified successors. Three small changes remain in the Round 1 scenarios.

1. Drive the timeout retry using the emitted schedule's `id` and `delayMs` when the result emits no retry HTTP. The helper currently wakes at `tResult + 1` with a hard-coded ID, which can fail an engine that correctly backs off. In the distinct-key scenario, deliver the timeout 30 seconds after the successor was sent, matching the contract's time model.
2. Assert that the successor's `Idempotency-Key` is a nonempty string before comparing it with the first key and the retry. A missing successor key currently differs from the first key and can compare equal to a missing retry key.
3. Keep time moving forward in the 403 and 409 scenarios. Enqueue J2 at `t: 21` before the late wake, and check its immediate send there. Both tests currently deliver the 31-minute wake before the enqueue at `t: 21`.

Reviewed by inspection. Test execution was outside this review.
