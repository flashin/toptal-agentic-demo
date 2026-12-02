# development/ — working notes layout

Task helpers for agents and the Lead. **Not** a substitute for authoritative requirements (those live where each task’s brief says).

## Layout

```text
development/
  README.md                 # this file (standing)
  active/
    <task-slug>/            # one directory per in-flight task
      CONTEXT.md            # task scope, stack, may-touch / must-not
      WORKFLOW.md           # phase plan and status for this task
      …                     # criteria, findings, design, analysis, baseline, reviews, …
  archive/
    <YYYY-MM-DD>-<task-slug>/   # Lead-approved completed tasks only
      MANIFEST.md
      …
```

- **Multiple** folders under `active/` are allowed; do not mix notes across slugs.
- **Archive** only with Lead approval (personal skill: `task-wrap-up`). Never overwrite an existing archive folder; never zip as the archive form.
- Keep notes **lightweight**: exact command output and short findings/design notes; avoid duplicate formal reports.

## Standing rules

See `../AGENTS.md`. Per-task progress and scope: `active/<task-slug>/`.
