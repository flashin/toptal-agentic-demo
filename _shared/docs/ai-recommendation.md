# What the coding assistant recommended (and the team accepted)

This is the part of the design note the assistant produced, when asked for "a robust offline sync engine", that bears on
the three reported problems. It sounds sensible. Read it with the incident log next to it.

> **Design**
>
> 1. **Send every pending operation as soon as it is ready,** in parallel, so technicians never wait.
> 2. **Attach an `Idempotency-Key` to every request.** Generate a fresh UUID for each request so keys never collide.
> 3. **Sync every 30 seconds** with a repeating timer so queued work never sits long. Unconditionally: it is simple
>    and reliable.

The team implemented this faithfully. Which of these points is wrong, why does each one pass on a simulator, and what
does the incident log say about it? You are expected to disagree with the assistant where it is wrong, and to be able
to say why in terms of the platform (the OS scheduler, the radio, the server's contract) rather than in terms of the code.
