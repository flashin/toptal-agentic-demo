# NOTES.md — React Native sync engine

Stack: `react-native/` (plain JS engine). Verify before → after: **0/3 → 3/3** (outputs below).

## Effect → real OS / RN APIs (Android & iOS)

| Effect | RN / Android | RN / iOS | How a real device differs from the harness |
|---|---|---|---|
| `persist` | `AsyncStorage` (or preferably MMKV / SQLite EncryptedSharedPreferences for larger outboxes) | same / Keychain only if you store secrets separately | Harness applies persist atomically before the next event. On device, process kill mid-write can tear; AsyncStorage is not transactional across keys. |
| `http` | `fetch` / OkHttp | `fetch` / URLSession | Harness delivers `result` or a clean timeout. Real radios stall, return partial bodies, or drop responses after the server committed—same lost-ack class, messier timing. |
| `schedule` | WorkManager (via `react-native-background-fetch` / custom bridge); network constraints | BGTaskScheduler / BackgroundFetch | Harness fires exactly at `delayMs` when constraints hold. Android may batch/defer under Doze; iOS is discretionary and may run hours late or never until foreground. |
| `cancel` | `WorkManager.cancel` / BackgroundFetch stop | `BGTaskScheduler` cancel / stop | Cancel is best-effort; a wake already queued by the OS can still arrive once. |
| `surface` | In-app banner / notification channel | same / UserNotifications | Harness only records the effect. UX, permission denial, and notification coalescing are outside the model. |
| `log` | Logcat / Crashlytics breadcrumb | os_log / analytics | Ignored by verify; useful for field diagnosis. |

Sketch adapter: `react-native/src/platform/rnAdapter.js` (authored, not run by tests).

## Policy notes (Lead)

- **U2:** Always honour `Retry-After`. 30 min caps **client** backoff only. 10 min reconnect applies to **eligible** ops; deferred ops must not block others.
- **U1:** Server key memory ~24 h; residual risk after that needs backend policy—client alone cannot guarantee exactly-once beyond that window.
- **U4:** `409 already_started` is a permanent conflict (surface, block that owner/job, keep successors). Server-side reconciliation would be needed to auto-heal “already done under another key.”

## What verify cannot see (test on a physical device before ship)

1. Doze / App Standby / BGTaskScheduler: delayed or missing wakes vs harness punctuality.
2. Process death mid-`persist` / mid-`fetch` with real storage and TLS.
3. Token refresh UX while `authPause` is set (login with a **new** token must resume; same token must not).
4. Multi-user device hand-off (Alice paused, Bob syncs) under real session storage.
5. Cellular ↔ Wi‑Fi flaps and “connected but captive portal” false online.
6. Notification permission denied for `surface`.

## Verify output

**Starter (before)** — `development/archive/2026-12-02-fieldco-rn-sync/baseline/npm-verify.txt`:

```
FAIL check 1 … same Idempotency-Key … False; add_part/complete double-committed
FAIL check 2 … out-of-order: 295
FAIL check 3 … offline wake-ups: 716; shift wakes: 1195
0 / 3 passing
```

**After fix** — `development/archive/2026-12-02-fieldco-rn-sync/baseline/verify-after-phase4.txt` (and fresh-tree re-run in Phase 5):

```
PASS check 1 … one commit each; same Idempotency-Key: True
PASS check 2 … out-of-order: 0; J6.start while J5 failing: True
PASS check 3 … offline sends/wakes: 0; shift wakes: 0; reconnect within 10 min: True
3 / 3 passing
```
