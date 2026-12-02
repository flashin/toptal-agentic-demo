# Baseline validation (Phase 1)

Recorded before any engine fixes. Do not treat this as a defect analysis.

## Git

- Working tree (tracked): clean aside from new untracked local/workflow files (`AGENTS.md`, `WORKFLOW.md`, this task folder)
- `HEAD`: `c10e9a07e7f0dd9a9faf90ec299302e7c1a68d54`
- Commit: `feat: add candidate starter` (Jota Oliveira, 2026-11-16)

## Toolchain

- `node`: v24.4.1 (`/opt/homebrew/bin/node`)
- `npm`: 11.4.2
- `python3`: 3.11.10

Note: `react-native/README.md` says node 18+; root README authoring note used node 22. Baseline used node 24.4.1.

## Commands (from `react-native/`)

| Command | Result | Exact output file |
|---|---|---|
| `npm test` | 4/4 pass | `npm-test.txt` |
| `npm run verify` | **0 / 3** passing | `npm-verify.txt` |

## Verify summary (starter)

1. **FAIL** double-invoice / lost ack — duplicate commits; Idempotency-Key not stable across retries  
2. **FAIL** ordering / isolation — many out-of-order rejects (295); J5/J6 isolation checks noted in output  
3. **FAIL** pointless work — 0 sends while offline OK; many offline wake-ups (716) and 1195 wakes in 10h (want ≤ 4); queued work within 10 min OK  
