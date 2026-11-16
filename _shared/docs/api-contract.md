# FieldCo job-events API (what the server guarantees)

`POST /v1/jobs/{jobId}/events`

Headers: `Authorization: Bearer <token>` (required), `Idempotency-Key: <string>` (optional but, for this app, mandatory in practice).
Body: `{"kind": "start" | "add_part" | "complete", "payload": { ... }}`

| Case | Status | Notes |
|---|---|---|
| Bad or missing token | 401 | The session is not valid. |
| Unknown job | 404 | |
| Job is assigned to a different technician than the token's owner | 403 | |
| `kind` not one of the three | 400 | |
| `start` on a job already started | 409 `already_started` | |
| `add_part` / `complete` before `start` | 409 `out_of_order` | The server records nothing. |
| `add_part` with a discontinued part code (for example `X-DISCONTINUED`) | 422 `unknown_part` | |
| Accepted | 200 `{ok, n}` | `n` = how many events the server has stored in total. |
| Same `Idempotency-Key` seen before | the stored response, header `idempotent-replay: true` | Nothing new is committed. Keys are remembered for 24 h. |
| Overloaded | 429 / 503 | May carry `Retry-After: <seconds>`. |

There is no other de-duplication. A `complete` sent twice with two different keys is two completions, and the billing
system invoices the customer twice.

The server may commit a request and still lose the answer on the way back (tunnels, elevators, killed processes).
The only way the client can tell "it did not arrive" from "it arrived and the answer did not" is by sending the
same key again.
