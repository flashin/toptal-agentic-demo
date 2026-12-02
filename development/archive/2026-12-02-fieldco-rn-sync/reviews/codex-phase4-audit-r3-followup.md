# Codex Phase 4 audit (r3 follow-up)

## Verdict: APPROVE

## Findings

- The r3 defect is closed. When A becomes active again and its first request returns 401, the engine surfaces the auth failure and saves A's pause with the current login generation. That generation is newer than B's request generation. After logout, the signed-out comparison preserves A's pause when B's late 401 arrives. A fresh engine launched with A sends no requests, satisfying AC6.1 and AC6.4 across relaunch (AC4). The change applies only when the rejected fingerprint matches the active credential. No new ship-blocking defect was found in the targeted change. [Engine](../../../react-native/src/engine/engine.js#L216) · [Acceptance criteria](../acceptance-criteria.md#AC6--invalid-session-401)
- The new regression exercises both delayed responses, applies their persistence effects, and checks for sends with A from a fresh engine. An independent replay applied every persistence effect and also checked recovery under AC6.3. A's 401 surfaced an auth effect, relaunch with A emitted zero HTTP effects, and login with C sent both eligible operations using their original idempotency keys. Reverting just the generation assignment in memory caused both operations to send with A on relaunch. [Regression](../../../react-native/test/regression.test.js#L969)

## Notes

- `npm test` passed 32/32 and `npm run verify` passed 3/3 in the React Native working tree.
- The new regression covers suppression on relaunch. Recovery with C and the original keys was verified by the independent replay. Fresh-clone and physical-device validation were outside this follow-up.
