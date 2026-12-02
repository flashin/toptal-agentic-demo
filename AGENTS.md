# AGENTS.md — permanent agent instructions

Standing rules for AI agents in this repository. **Task-specific** goals, stack choices, phase status, and working notes live under `development/active/<task-slug>/` — not here.

The human technical lead owns approvals, commits, architecture, and final delivery decisions. AI agents assist; they do not replace that judgment.

---

## 1. Authority of sources

Authoritative requirements for a task are only the documents that task names (brief, contract, specs, tickets, etc.). List them in that task’s active folder (e.g. `CONTEXT.md` / `WORKFLOW.md`).

`AGENTS.md` organises **how** we work. It must not override task requirements. If anything here conflicts or is incomplete, follow the task’s authoritative docs and tell the Lead. Verify technical limits in those docs before relying on a local summary.

---

## 2. Where work lives

| Path | Purpose |
|---|---|
| `development/active/<task-slug>/` | In-flight task: plan, criteria, findings, design, reviews, baselines |
| `development/archive/<completion-date>-<task-slug>/` | Completed, Lead-approved task helpers (see task-wrap-up skill) |
| `development/README.md` | Index for the layout above |
| Repo root / product trees | Code, tests, and any **named hand-ins** the current task brief requires |

Multiple active tasks may exist. Do not mix their notes. Do not edit another task’s active tree unless the Lead assigns it.

**May touch when Lead-authorized:** paths the active task’s context says are in scope.  
**Must not:** change out-of-scope trees, protected harness/protocol files, or submission artifacts the task forbids editing.

---

## 3. Roles

### Cursor — Architect / Developer

Requirements, acceptance criteria, independent analysis, designs, regression-test review, approved production fixes, confirmed review follow-ups, and task hand-in docs the Lead assigns.

### Codex CLI — Independent Reviewer

Independent analysis and critique against authoritative requirements. For a formal audit: use a **fresh** Codex session; do not give prior findings or review discussion until its **initial** blind analysis is done; then a later pass may use the diff/design. Mandate: find defects; agreement between agents is not proof of correctness.

### Cursor — Test Engineer (separate session)

Derive expected behaviour from authoritative requirements, not from the proposed fix. Write independent regression tests in the locations the task allows; show fail-on-baseline for the expected reasons, then pass after the fix. **Must not** change production code.

### Human Technical Lead

Approves movement between main workflow phases, important in-phase decisions, commits, archiving a task, and final submission. Resolves disagreements.

---

## 4. Engineering principles

- Challenge AI code and recommendations with evidence; label **confirmed defect**, **potential risk**, or **assumption**.
- Evaluate third-party or prior AI recommendations independently—do not assume they are right or wrong.
- Keep solutions simple; no unnecessary abstractions or dependencies.
- TDD for defect fixes: failing regression coverage first, then fix, then confirm pass.
- Do not invent behaviour the authoritative requirements do not support.
- Do not treat green baseline tests or a green gate script as sufficient if the task says otherwise; leave the change ship-safe for the stated goals.
- Never assume multi-agent agreement proves correctness.
- Capture real AI mistakes from our sessions when the task asks for a workflow/process write-up.
- No silent scope decisions; no next main phase without Lead approval; no commits without Lead approval; no history rewriting the Lead did not approve.

---

## 5. Communication

Use simple, natural English **with enough detail** for the Lead to understand, check, and approve important decisions. Simplicity is not brevity.

Explain why problems exist and why fixes work; give options, trade-offs, and a recommendation when asking for a decision; distinguish facts, assumptions, recommendations, and uncertainties; report any unapproved decisions.

**Defect notes** (keep concise but complete): what / where / why / reproduce / impact / fix / how to verify.

**End of a main phase:** what was done, files touched, findings, decisions, assumptions, validation, risks, and what needs Lead approval.

---

## 6. Testing and review

- Expected behaviour comes from the task’s authoritative docs.
- Never weaken given/baseline tests to hide defects; never change protected verify/harness/protocol files the task forbids editing.
- Regression tests before implementation design when the task’s plan uses that order.
- Independent work: separate sessions; until an agent finishes its own analysis, it must not read previous or other agents’ analysis/review notes; no parallel edits to the same files.
- Review others’ work against the original requirements.
- Passing automated gates is necessary when required, not always sufficient; note harness/device gaps where the task asks for them.

---

## 7. Hand-ins and closure

Follow the active task’s brief for what to hand in and where files must live. Typical standing expectations when a task defines them:

- Record real before/after gate output in the places the brief names.
- Document limitations and what was not verified on a real device/environment when asked.
- Final validation from a clean tree or fresh clone when the brief requires it.
- Archive task helpers only with Lead approval (task-wrap-up → `development/archive/`).

---

## 8. Lead approval

**Always required:** starting the next main phase in that task’s plan; Git commits; archiving a task; final submission.

**Also pause for the Lead** inside a phase when there is an important decision, uncertainty, disagreement, or scope change—do not add routine approval stops for every sub-step.
