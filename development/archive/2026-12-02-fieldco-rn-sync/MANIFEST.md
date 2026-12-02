# Archive manifest: 2026-12-02-fieldco-rn-sync

## Summary
FieldCo React Native offline sync assessment: independent analysis, regressions, design (Lead Option B 401), engine fixes, Codex audit r1–r3 (+ follow-up APPROVE), Phase 5 hand-ins (`NOTES.md`, `AI_WORKFLOW.md`), and clean-tree validation 35/35 + verify 3/3. Lead invoked task-wrap-up to archive helpers; product code and root hand-ins remain in place. Git commits for the fix were still pending Lead approval at archive time.

## Validation results
- Tests: `cd react-native && npm test` — **35/35 pass** (fresh tree; `baseline/fresh-tree-npm-test.txt`)
- Verify / gates: `cd react-native && npm run verify` — **3/3 pass** (fresh tree; `baseline/fresh-tree-verify.txt`; also `baseline/verify-after-phase4.txt`)
- Other checks: Codex Phase 4 r3 follow-up **APPROVE**; fail-on-starter regressions recorded under `baseline/`

## Related commits
- `c10e9a0`: feat: add candidate starter (baseline only)
- none recorded for engine/regressions/hand-ins — **uncommitted** at wrap-up (`fix/react-native-sync` working tree)

## Known limitations
- Harness ≠ phone: Doze / BGTaskScheduler discretionary wakes; persist tear on kill; captive portals; notification permissions (`NOTES.md`)
- U1: idempotency key memory ~24h; residual risk beyond that needs backend/product policy
- U4: `409 already_started` permanent block; server-side reconciliation not available on client alone
- Official `git clone` of final commit not yet possible until Lead-approved commits land

## Knowledge transfer
- Promoted (earlier this session, before archive): generic `AGENTS.md`; `development/README.md` active/archive layout; multi-task conventions
- Suggested but not applied (remain task/hand-in specific): FieldCo U1/U2/U3/U4/401 Option B policy text; authGen late-401 lesson (already in root `AI_WORKFLOW.md`); RN effect→API table (root `NOTES.md`)

## Archived files
- development/active/fieldco-rn-sync/CONTEXT.md → development/archive/2026-12-02-fieldco-rn-sync/CONTEXT.md
- development/active/fieldco-rn-sync/WORKFLOW.md → development/archive/2026-12-02-fieldco-rn-sync/WORKFLOW.md
- development/active/fieldco-rn-sync/acceptance-criteria.md → development/archive/2026-12-02-fieldco-rn-sync/acceptance-criteria.md
- development/active/fieldco-rn-sync/analysis → development/archive/2026-12-02-fieldco-rn-sync/analysis
- development/active/fieldco-rn-sync/analysis/architect-independent.md → development/archive/2026-12-02-fieldco-rn-sync/analysis/architect-independent.md
- development/active/fieldco-rn-sync/analysis/codex-independent.md → development/archive/2026-12-02-fieldco-rn-sync/analysis/codex-independent.md
- development/active/fieldco-rn-sync/analysis/u4-already-started.md → development/archive/2026-12-02-fieldco-rn-sync/analysis/u4-already-started.md
- development/active/fieldco-rn-sync/baseline → development/archive/2026-12-02-fieldco-rn-sync/baseline
- development/active/fieldco-rn-sync/baseline/SUMMARY.md → development/archive/2026-12-02-fieldco-rn-sync/baseline/SUMMARY.md
- development/active/fieldco-rn-sync/baseline/fresh-tree-npm-test.txt → development/archive/2026-12-02-fieldco-rn-sync/baseline/fresh-tree-npm-test.txt
- development/active/fieldco-rn-sync/baseline/fresh-tree-verify.txt → development/archive/2026-12-02-fieldco-rn-sync/baseline/fresh-tree-verify.txt
- development/active/fieldco-rn-sync/baseline/npm-test.txt → development/archive/2026-12-02-fieldco-rn-sync/baseline/npm-test.txt
- development/active/fieldco-rn-sync/baseline/npm-verify.txt → development/archive/2026-12-02-fieldco-rn-sync/baseline/npm-verify.txt
- development/active/fieldco-rn-sync/baseline/regression-fail-on-starter-phase3-amend.txt → development/archive/2026-12-02-fieldco-rn-sync/baseline/regression-fail-on-starter-phase3-amend.txt
- development/active/fieldco-rn-sync/baseline/regression-fail-on-starter.txt → development/archive/2026-12-02-fieldco-rn-sync/baseline/regression-fail-on-starter.txt
- development/active/fieldco-rn-sync/baseline/regression-fail-summary-phase3-amend.md → development/archive/2026-12-02-fieldco-rn-sync/baseline/regression-fail-summary-phase3-amend.md
- development/active/fieldco-rn-sync/baseline/regression-fail-summary.md → development/archive/2026-12-02-fieldco-rn-sync/baseline/regression-fail-summary.md
- development/active/fieldco-rn-sync/baseline/verify-after-phase4.txt → development/archive/2026-12-02-fieldco-rn-sync/baseline/verify-after-phase4.txt
- development/active/fieldco-rn-sync/design.md → development/archive/2026-12-02-fieldco-rn-sync/design.md
- development/active/fieldco-rn-sync/findings.md → development/archive/2026-12-02-fieldco-rn-sync/findings.md
- development/active/fieldco-rn-sync/reviews → development/archive/2026-12-02-fieldco-rn-sync/reviews
- development/active/fieldco-rn-sync/reviews/ac-coverage.md → development/archive/2026-12-02-fieldco-rn-sync/reviews/ac-coverage.md
- development/active/fieldco-rn-sync/reviews/codex-design-auth401-review.md → development/archive/2026-12-02-fieldco-rn-sync/reviews/codex-design-auth401-review.md
- development/active/fieldco-rn-sync/reviews/codex-design-review-r1.md → development/archive/2026-12-02-fieldco-rn-sync/reviews/codex-design-review-r1.md
- development/active/fieldco-rn-sync/reviews/codex-design-review-r2.md → development/archive/2026-12-02-fieldco-rn-sync/reviews/codex-design-review-r2.md
- development/active/fieldco-rn-sync/reviews/codex-phase4-audit-r1-last.txt → development/archive/2026-12-02-fieldco-rn-sync/reviews/codex-phase4-audit-r1-last.txt
- development/active/fieldco-rn-sync/reviews/codex-phase4-audit-r1.md → development/archive/2026-12-02-fieldco-rn-sync/reviews/codex-phase4-audit-r1.md
- development/active/fieldco-rn-sync/reviews/codex-phase4-audit-r2-last.txt → development/archive/2026-12-02-fieldco-rn-sync/reviews/codex-phase4-audit-r2-last.txt
- development/active/fieldco-rn-sync/reviews/codex-phase4-audit-r2.md → development/archive/2026-12-02-fieldco-rn-sync/reviews/codex-phase4-audit-r2.md
- development/active/fieldco-rn-sync/reviews/codex-phase4-audit-r3-followup-last.txt → development/archive/2026-12-02-fieldco-rn-sync/reviews/codex-phase4-audit-r3-followup-last.txt
- development/active/fieldco-rn-sync/reviews/codex-phase4-audit-r3-followup.md → development/archive/2026-12-02-fieldco-rn-sync/reviews/codex-phase4-audit-r3-followup.md
- development/active/fieldco-rn-sync/reviews/codex-phase4-audit-r3-last.txt → development/archive/2026-12-02-fieldco-rn-sync/reviews/codex-phase4-audit-r3-last.txt
- development/active/fieldco-rn-sync/reviews/codex-phase4-audit-r3.md → development/archive/2026-12-02-fieldco-rn-sync/reviews/codex-phase4-audit-r3.md
- development/active/fieldco-rn-sync/reviews/codex-phase4-audit-summary.md → development/archive/2026-12-02-fieldco-rn-sync/reviews/codex-phase4-audit-summary.md
- development/active/fieldco-rn-sync/reviews/codex-regression-phase3-amend-review-last.txt → development/archive/2026-12-02-fieldco-rn-sync/reviews/codex-regression-phase3-amend-review-last.txt
- development/active/fieldco-rn-sync/reviews/codex-regression-phase3-amend-review-r2.md → development/archive/2026-12-02-fieldco-rn-sync/reviews/codex-regression-phase3-amend-review-r2.md
- development/active/fieldco-rn-sync/reviews/codex-regression-phase3-amend-review-r3.md → development/archive/2026-12-02-fieldco-rn-sync/reviews/codex-regression-phase3-amend-review-r3.md
- development/active/fieldco-rn-sync/reviews/codex-regression-phase3-amend-review-r4.md → development/archive/2026-12-02-fieldco-rn-sync/reviews/codex-regression-phase3-amend-review-r4.md
- development/active/fieldco-rn-sync/reviews/codex-regression-phase3-amend-review.md → development/archive/2026-12-02-fieldco-rn-sync/reviews/codex-regression-phase3-amend-review.md
- development/active/fieldco-rn-sync/reviews/codex-regression-review-r1.md → development/archive/2026-12-02-fieldco-rn-sync/reviews/codex-regression-review-r1.md
- development/active/fieldco-rn-sync/reviews/codex-regression-review-r2.md → development/archive/2026-12-02-fieldco-rn-sync/reviews/codex-regression-review-r2.md
- development/active/fieldco-rn-sync/reviews/codex-regression-review-r3.md → development/archive/2026-12-02-fieldco-rn-sync/reviews/codex-regression-review-r3.md
- development/active/fieldco-rn-sync/reviews/codex-root-archive-last.txt → development/archive/2026-12-02-fieldco-rn-sync/reviews/codex-root-archive-last.txt
- development/active/fieldco-rn-sync/reviews/regression-suite-phase3-amend.md → development/archive/2026-12-02-fieldco-rn-sync/reviews/regression-suite-phase3-amend.md
- development/active/fieldco-rn-sync/reviews/regression-suite-review.md → development/archive/2026-12-02-fieldco-rn-sync/reviews/regression-suite-review.md
