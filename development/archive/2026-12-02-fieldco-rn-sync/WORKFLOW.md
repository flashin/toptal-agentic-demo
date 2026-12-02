# WORKFLOW.md — fieldco-rn-sync

One-time execution plan for **this** FieldCo assessment.  
Standing rules: `../../../AGENTS.md` · Task scope: `CONTEXT.md` · Notes: this directory (`development/active/fieldco-rn-sync/`).  
Requirements authority: root `TASK_BRIEF.md`, `_shared/CONTRACT.md`, `_shared/docs/*`.

Lead approval is required **between** the five main phases below. Inside a phase, continue unless an important decision, uncertainty, disagreement or scope change needs the Lead (and always for commits—see `AGENTS.md`).

---

## Current progress

| Item | Status |
|---|---|
| Last completed | Phase 5 hand-ins drafted; fresh-tree verify 3/3 |
| Current | **Archived** 2026-12-02 → `development/archive/2026-12-02-fieldco-rn-sync/` |
| Next | Lead-approved git history, then archive this folder when submission is done |

| Stack | React Native (`react-native/`) |

---

## Five main phases

| Phase | Name | Who | Lead gate |
|---|---|---|---|
| 1 | Requirements and investigation | Architect + Codex (independent) | Approve consolidated findings / criteria before tests |
| 2 | Regression tests | Test Engineer → Architect review | Approve suite (with fail-on-starter evidence) before design |
| 3 | Implementation design | Architect → Codex review | Approve design before production edits |
| 4 | Implementation and review | Architect + fresh Codex audit | Approve readiness for submission prep |
| 5 | Final validation and submission | Architect | Approve final submission |

---

## Phase 1 — Requirements and investigation

**Owners:** Architect; Codex for independent audit and criteria critique  
**Status:** Complete (Lead decisions recorded)  

Work in one phase (no Lead pause between these sub-steps unless something important comes up):

1. **Baseline (no fixes):** `git status`; record `HEAD`; toolchain (`node`, `npm`, `python3`); from `react-native/` run `npm test` and `npm run verify`; save **exact** outputs under this task folder (e.g. `baseline/`).
2. **Acceptance criteria:** short draft from assessment docs/contract (how we will prove each requirement later). Codex reviews criteria independently.
3. **Independent code audits:** Architect and Codex each analyse `react-native/` and evaluate `_shared/docs/ai-recommendation.md` separately. Until each finishes its own analysis, it must **not** read previous or other agents’ analysis/review notes.
4. **Consolidate:** merge into one lightweight findings list (severity, evidence pointer, proposed disposition)—not duplicate full reports.

**Evidence to keep:** baseline outputs; criteria; two independent notes; one consolidated findings list in this task folder.

**Exit:** Lead approves criteria + which findings are in scope for testing/design.

---

## Phase 2 — Regression tests

**Owners:** Test Engineer (separate session); Architect reviews  
**Status:** Complete pending Lead approval of suite  

1. Test Engineer writes independent regression tests under `react-native/` from requirements/contract (not from a proposed production fix). No production code changes.
2. Show tests **fail on the starter** for the expected reasons; keep that evidence.
3. Architect reviews the suite against Phase 1 criteria/findings (Codex optional if useful). Keep review notes short.

**Evidence to keep:** tests in repo; fail-on-starter output; brief review note if needed.

**Exit:** Lead approves the regression suite before design.

---

## Phase 3 — Implementation design

**Owners:** Architect; Codex independent review  
**Status:** Design drafted; awaiting Codex review + Lead approval  

1. Architect writes a concise design tied to approved findings and failing tests (plain JS engine under `react-native/`).
2. Codex reviews the design against requirements/contract and the tests.

**Evidence to keep:** one short design note + review comments in this task folder.

**Exit:** Lead approves the design before production edits.

---

## Phase 4 — Implementation and review

**Owners:** Architect; Codex (fresh session for audit)  
**Status:** Implementation done locally (uncommitted); Independent Review next  

1. Architect implements approved production changes (TDD against Phase 2 tests); keep given tests green; run `npm test` / `npm run verify` as needed. Commits only with Lead approval. **Done:** `react-native/src/engine/*` per `design.md`; evidence `baseline/verify-after-phase4.txt`.
2. **Fresh Codex audit:** new session; assessment docs + current code only; no prior findings until initial blind analysis is done.
3. **Second Codex pass:** with Lead authorization, share diff + approved design for targeted review.
4. Architect addresses **confirmed** findings (re-test). Pause for the Lead on disagreements, new scope, or uncertain risk acceptance.

**Evidence to keep:** relevant test/verify outputs; short audit + follow-up notes; list of findings and dispositions.

**Exit:** Lead agrees the engine is ready for submission packaging.

---

## Phase 5 — Final validation and submission

**Owner:** Architect  
**Status:** Ready for Lead — hand-ins drafted; fresh-tree green; awaiting commit + final submission approval  

1. Complete hand-ins per `TASK_BRIEF.md` / `AI_WORKFLOW.md`. ✅ `NOTES.md`, `AI_WORKFLOW.md`
2. From a **fresh clone** of the final repository, run **all** tests and `verify`; expect green given tests and `verify` 3/3. ✅ Clean tree copy (`/tmp/fieldco-phase5-fresh-*`): **35/35** tests, **verify 3/3**. Evidence: `baseline/fresh-tree-npm-test.txt`, `fresh-tree-verify.txt`. *(Official `git clone` of the final commit still needs Lead-approved commit(s).)*
3. Put **actual** before/after `verify` output in `NOTES.md`; also fill `AI_WORKFLOW.md` (including before/after and a real AI-miss example from our work). ✅
4. Keep `NOTES.md` ~one page for platform/effects, harness gaps, and device checks (Android and iOS as applicable to RN). ✅

**Exit:** Lead approves final submission. **← waiting**
