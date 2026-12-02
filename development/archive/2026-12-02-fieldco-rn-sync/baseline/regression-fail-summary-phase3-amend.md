# Fail-on-starter evidence (Phase 3 decision amend)

Command: `cd react-native && npm test`  
Full transcript: `regression-fail-on-starter-phase3-amend.txt`

Amend covers Lead Phase 3 decisions: **AC6 (401 session/owner pause)** and **AC2.3 (any permanent head failure)**. Strengthened through Codex r1–r4 findings.

| Result | Count |
|---|---|
| Pass | 5 (4 given + other-job in-flight) |
| Fail | 21 |
| Total | 26 |

Actual first failing assertions on new/changed cases (unchanged starter):

| Case | First failure |
|---|---|
| AC2.3 add_part permanent | `complete must not send while add_part is the unresolved head` (starter F3) |
| AC6 owner-wide pause | `must surface an authentication problem` |
| AC6 permanent block + Retry-After across 401 | `must not resend on 503 turn` (starter F5) |
| AC6 Alice/Bob | missing auth surface on 401 |
| AC6 delayed 401 | new-token J1 Idempotency-Key ≠ original |
| AC6×AC4 relaunch | missing auth surface on 401 |
| U5 | `owner null must not auto-claim on login` |

No production code was modified.
