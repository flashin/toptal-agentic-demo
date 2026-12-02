# CONTEXT — fieldco-rn-sync

Task-specific scope for this assessment. Standing process: `../../../AGENTS.md`. Layout: `../../README.md`.

## Authority

`README.md`, `TASK_BRIEF.md`, `_shared/CONTRACT.md`, `_shared/docs/*`, `react-native/README.md`, root `AI_WORKFLOW.md` (hand-in).

## Goal

Fix the AI-written FieldCo sync engine for the reported field failures, leave it safe to ship, keep given tests green, and pass `verify`. Goals and hand-ins: `TASK_BRIEF.md`.

## Stack

**React Native only** (`react-native/`).

- Engine: plain JavaScript in `src/engine/`; host `src/host.js` is protocol-only (no sync logic).
- Commands from `react-native/`: `npm test`, `npm run verify`.
- Leave `android-kotlin/`, `ios-swift/`, `flutter/` unchanged.
- Platform sketch (`src/platform/`): out of scope unless the Lead expands it.

## May touch (Lead-authorized)

`react-native/` production code and tests; root submission docs (`AI_WORKFLOW.md`, `NOTES.md`, …); this active folder; standing `AGENTS.md` / `development/README.md` only for **generic** process edits.

## Must not

Edit `_shared/verify/verify.py` or the host protocol; change other stacks; add UI / real network / auth work without approval.

## Roles (task flavour)

- **NOTES.md:** consider real Android and iOS behaviour for a React Native app.
- **Test Engineer:** regression tests under `react-native/`; must not change production code.
- **Codex:** critique `_shared/docs/ai-recommendation.md` independently; Phase 4 audit uses a fresh session (blind first).

## Hand-in reminders

- Before/after `verify` in `NOTES.md` and `AI_WORKFLOW.md`.
- `NOTES.md` ~one page: effects → RN/Android/iOS APIs, harness gaps, device tests.
- `AI_WORKFLOW.md`: real AI miss from our work + validation.
- Fresh-clone (or clean-tree) tests + `verify` 3/3 before Lead final submission.
