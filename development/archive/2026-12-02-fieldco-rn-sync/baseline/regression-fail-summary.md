# Fail-on-starter evidence (Phase 2)

Command: `cd react-native && npm test`  
Full transcript: `regression-fail-on-starter.txt`

| Result | Count |
|---|---|
| Pass | 5 (4 given + 1 regression invariant on distinct keys) |
| Fail | 9 (all expected vs starter defects / policies) |

No production code was modified to obtain these failures.
