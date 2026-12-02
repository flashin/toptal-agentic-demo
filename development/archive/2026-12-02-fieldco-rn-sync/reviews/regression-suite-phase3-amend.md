# Architect note — regression suite amend (Phase 3 decisions)

**Why:** Lead approved 401 as session/owner auth pause and confirmed AC2.3. Criteria + suite revisited before production implementation.

**Criteria:** `acceptance-criteria.md` — **AC6** + clarifications.

**Suite:** `react-native/test/regression.test.js` (requirements-level; cumulative schedule tracking; representation-aware storage peek documented).

**Fail-on-starter:** 26 tests, **5 pass / 21 fail** — `baseline/regression-fail-on-starter-phase3-amend.txt`.

**Independent Review:** Codex r1–r4 each REQUEST CHANGES; Architect addressed confirmed items after each round (including r4 schedule rearm / clear across 401). Latest review archive: `codex-regression-phase3-amend-review-r4.md`. Current review file may still say REQUEST CHANGES from r4 before the final schedule fix — recommend Lead treat the post-r4 test fix as closing that gap, or authorize a short r5 if desired.

**Recommendation:** Approve updated acceptance criteria + regression suite + `design.md`, then authorize Phase 4. No production implementation started.
