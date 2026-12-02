# Acceptance criteria ↔ test coverage

Suite: `react-native/test/given.test.js` + `regression.test.js` + `npm run verify`.

| Criterion | Covered by | Notes |
|---|---|---|
| **AC1.1** same key after timeout / kill | lost-ack key reuse; key survives kill | |
| **AC1.2** one commit / no double invoice | given 200-clears; **verify check 1** | Unit suite cannot see server commits; verify is the proof |
| **AC1.3** distinct keys | two logical ops distinct keys | |
| **AC2.1** FIFO head only | FIFO on reconnect; only next after start | |
| **AC2.2** other jobs progress | in-flight other job; Retry-After other job; J2 recovery vs long RA; Alice/Bob auth | |
| **AC2.3** permanent any head + preserve + relaunch | U3 start 403; U4 409; **add_part 422**; **complete 422**; Bob same jobId | |
| **AC3.1** offline / no polling | given offline; idle offline no schedule; offline network-constrained; unowned no wake; **verify check 3** | |
| **AC3.2** reconnect ≤ 10 min | **verify check 3 only** | Intentional — harness timing scenario |
| **AC3.3** Retry-After / backoff / budget / isolation | RA 60s; RA > 30m; **client backoff ≤ 30m**; other job while waiting; **RA survives kill**; attempt budget defer | |
| **AC4** process death | key/outbox relaunch; RA deadline relaunch; auth pause relaunch; AC2.3 relaunch; budget relaunch; J2 kill recovery | |
| **AC5** ship-safety extras | F6/U5; U3/U4/422 surfaces; many dangerous regs; verify 3/3 | **NOTES.md / AI_WORKFLOW.md** still Phase 5 hand-ins |
| **AC6.1–5** 401 session pause | owner-wide pause; Bob sync; new token + block + RA; same token; delayed 401; relaunch; audit follow-ups | |
| **U3 / U4 / U5** | dedicated regressions | U1/U2/U4 NOTES text → Phase 5 |
