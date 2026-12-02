# Codex review — regression suite Phase 3 amend (r4)

## Verdict: REQUEST CHANGES

The criteria reflect the Lead’s 401 and AC2.3 decisions. The amended AC2.3 scenario now checks that an already queued successor survives a permanent non-start failure and relaunch, and that Bob can dispatch work for the same job ID. One blocking gap remains in the combined 401 and Retry-After scenario. [Criteria](../acceptance-criteria.md) · [Lead decisions](../findings.md#L20) · [AC2.3 test](../../../react-native/test/regression.test.js#L385)

## Findings (confirmed defect / potential risk / assumption)

- **Confirmed defect — the Retry-After recovery test can pass without an OS wake pending after the new login.** The 503 now precedes the 401, and recovery occurs before the deadline. The test checks the resend time, token, and key, but it constructs the deadline wake from the first schedule in the 503 or login response, with a fallback ID of `sync`. It never establishes whether the schedule survived cancellation or was rearmed after recovery. The contract only delivers a scheduled wake when the OS still has that job and its constraints are met. [Test](../../../react-native/test/regression.test.js#L569) · [Contract](../../../_shared/CONTRACT.md#L25)
- **Confirmed defect — the same scenario never checks that the 401 clears the previously armed retry.** The cumulative tracker is used in other tests. Here the 401 reply is checked only for an auth surface even though the delayed Alice job is the scenario that can already have an OS retry pending. The separate pause scenarios do not establish this precondition with a Retry-After response. [Combined scenario](../../../react-native/test/regression.test.js#L581) · [Owner-wide pause scenario](../../../react-native/test/regression.test.js#L476) · [AC6](../acceptance-criteria.md#L38)
- **Potential risk — a few paused or blocked event replies still bypass the schedule assertions.** The wake after same-token login has its HTTP checked but its schedule effects are ignored. The late AC2.3 enqueue is tracked without an assertion on the resulting schedule state. These can be covered by applying the same schedule ledger to every event in the affected sequence. [Same-token wake](../../../react-native/test/regression.test.js#L516) · [Late enqueue](../../../react-native/test/regression.test.js#L437)

## Missing or outdated scenarios

- The combined scenario needs to observe an actual pending retry before 401, its removal while the credential is invalid, and a live, eligible wake after recovery. Drive the eventual resend through that wake with no intervening connectivity or lifecycle event required to restart sync. [AC6.3](../acceptance-criteria.md#L40) · [Lead U2](../findings.md#L21)
- The current starter summary matches the rerun. The AC2.3 test first fails at the premature successor send, and the combined AC6/U2 test first fails at the immediate 503 resend. Those early failures leave the later assertions unexercised on starter. [Summary](../baseline/regression-fail-summary-phase3-amend.md) · [Transcript](../baseline/regression-fail-on-starter-phase3-amend.txt)

## False-green risks

- An engine could cancel the live retry on 401, dispatch eligible work under the new token, and forget to rearm the delayed job. If its wake handler scans due work, the injected wake still sends the delayed job with the expected token and key. On an idle phone that wake never arrives.
- An engine could leave the existing 503 wake armed during the auth pause. The combined test replaces the credential before that wake comes due and never examines the OS schedule while paused, so this violation can also pass.

## Required changes

1. Track schedule and cancel effects from the 503 through the 401, logout, and new-token login. Establish a pending retry before the 401 and assert that paused work leaves no active retry. Check the replies in the paused interval for unexpected sends or rescheduling.
2. After recovery, verify a live, network-eligible schedule for the delayed work. Use an ordinary forward-time event for the pre-deadline no-send check, then deliver and consume the live schedule at its due time. Keep the existing assertions for resumed eligible work, the permanent block, and the delayed request’s token and key. The scenario should fail if an engine forgets to rearm the retry. Refresh the starter evidence after changing the test.

## Notes

Re-ran the React Native suite on the unchanged starter with Node’s TAP reporter. The result was 26 tests, 5 passed and 21 failed, with the amended cases failing at the first assertions recorded in the supplied evidence. No production code, regression tests, criteria, or baseline files were changed. The assessment documents and Lead decisions were the review oracle.
