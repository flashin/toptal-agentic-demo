# Task brief: make the sync engine correct on a real phone

You are joining FieldCo's mobile team after a two-week field pilot (`_shared/docs/incident.md`). The sync engine was
written with an AI coding assistant, it looks fine, and it passed QA on simulators. In the field the support team
reported three problems (below). You own the engine now.

**Do:** fix the engine in your chosen stack so that the three reported problems are gone and the three checks of
`verify` pass, keep the given tests green, add your own tests for the cases the given tests miss, and write down what you
could not verify.

**The AI-generated code has not been reviewed by anyone. Assume it has other defects of the same kind as the ones
reported. Leave it safe to ship.** The verify script covers the reported problems only; passing it is necessary, not
sufficient.

**You will probably spend** 4-8 hours. Use AI; we want to see how.

## What must be true when you are done

1. **Customers are never invoiced twice.** When a request reaches the server but the phone never hears back, the
   technician's work still appears on the server exactly once.
2. **A job's operations reach the server in the order the technician recorded them,** so the server never has to turn
   one away as out of order, and a job that is struggling does not hold up other jobs.
3. **The app does no pointless work.** No send attempts and no background wake-ups while the phone has no connection,
   no polling, and only a handful of wake-ups over a ten-hour shift. Queued work still goes out promptly (within ten
   minutes) when the connection returns.

## What to hand in

1. Your repository with the Git history you made (no squashing).
2. The `verify` output: 3/3 on a fresh clone, and the given tests green.
3. Your own tests for at least the three cases you think the given tests miss most dangerously.
4. `AI_WORKFLOW.md`, completed.
5. `NOTES.md` (one page): for each kind of effect the engine asks the platform to carry out (`_shared/CONTRACT.md` lists them) say
   which real OS API you would map it to on your platform and the one way that API can behave differently from the harness's model; and list what you
   would test on a physical device before shipping this.

## Rules

* Do not edit `_shared/verify/verify.py` or the host protocol (`_shared/CONTRACT.md`).
* Out of scope: real network code, UI, authentication flows, pushing the platform layer into a running app. The platform
  layer in your stack (`src/platform`, `android-app`, `FieldCoApp`, `flutter_app`) is a sketch; you do not need to run it.
* The architecture of the engine is yours. The harness is a model of a phone, not a phone.
