# Codex Phase 4 audit (r3)

## Verdict: REQUEST CHANGES

## Findings

1. **Confirmed defect (ship-blocking). A late 401 can replace the pause for the credential that was active most recently.** The active-credential branch correctly pauses and surfaces, but it saves the generation from the request. When the same token has become active again since the request was sent, this generation predates the current login. After logout, the signed-out branch compares against that older generation and can overwrite the pause with a rejection for a superseded credential. The next launch with the most recently rejected active token sends again, violating AC6.1, AC6.4 and AC4. [Login generation](../../../react-native/src/engine/engine.js#L104) · [Request metadata](../../../react-native/src/engine/engine.js#L183) · [401 handling](../../../react-native/src/engine/engine.js#L216)

   Reproduced by driving the engine directly and applying every persist effect. Launch as Alice with token A and send J1. Log in with B and send J2. Log in again with A while both requests are in flight. Deliver J1's 401. The engine surfaces auth and stops sending, but the saved A pause is generation 0 while the active login is generation 2. Log out and deliver J2's late 401 for B from generation 1. It replaces the A pause. Launch a fresh engine with the saved storage and token A. The engine emits two HTTP requests with the rejected token.

## Required changes

- Stamp a rejection matching the active credential with the owner's current login generation. Keep the request generation for signed-out or other-owner results. Add a regression for the A → B → A sequence above. Verify the late B result leaves the A pause intact across relaunch, and eligible operations resume under a fresh token with their original keys.

## Notes

- `npm test` passed 31/31. `npm run verify` passed 3/3. Verify observed one commit per operation after lost acknowledgements, zero out-of-order rejections, and zero offline sends or background wakes over the ten-hour offline shift. Queued work met the reconnect deadline. These checks ran in the current React Native working tree. Fresh-clone submission validation and physical-device behavior remain unverified in this audit.
- Direct replays confirmed both round-two corrections for the original cases. A 401 under active B surfaced and paused when launch restored A's pause. After logout, B's pause won in both result arrival orders for a single A → B transition. The budget probe filled the window with 60 acknowledged sends, used the engine's emitted wake deadline, and confirmed a fresh background engine sent the deferred completion with its original key at that exact deadline.
- The queue keeps stable per-operation keys and dispatches one unresolved head per owner and job. Permanent head failures preserve successors and block that owner/job across relaunch. The scheduler gates work on ownership, auth, connectivity and retry eligibility. The 24-hour server key-retention limit remains the Lead-accepted risk under U1.
