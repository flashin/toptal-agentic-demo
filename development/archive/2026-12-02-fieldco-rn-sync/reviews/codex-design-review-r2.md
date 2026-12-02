# FieldCo React Native design review, Round 2

**REQUEST CHANGES**

The revision addresses FIFO for a single owner, the server’s retry deadline, permanent failures on any head (including `already_started`), and result correlation across logout. Three design details still need to be settled before Phase 4.

1. **Keep the recovery wake from looping or resending a live request.** Specify a positive recovery delay and when the scheduler arms or replaces it. On a wake in the same process, leave a live request in flight. On relaunch, clear the restored `sending` flag and resend with the persisted key when eligible. A wake while the request is live needs a delayed recovery trigger for a subsequent process death.
2. **Make the rolling send budget mandatory.** A single `windowStart` and count can permit nearly 120 sends across a reset boundary. Persist up to 60 recent send timestamps per job and record each authorized send before emitting HTTP. Apply the documented exhaustion policy when 60 sends are already in the preceding two hours.
3. **Make dispatch and blocking agree across owners.** With Alice’s unresolved head first, Bob’s later work for the same job ID never becomes the head, so the proposed block exception cannot run. Select the FIFO head within each owner’s job queue and store blocks by owner and job. Apply the same selection to scheduling. Check that Bob can send while Alice’s queue and block survive an account switch and relaunch.

Static review only. No tests were run.
