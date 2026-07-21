# myFridge Deferred Work

These items were explicitly approved for tracking during /plan-eng-review on 2026-07-16. They are not part of the first Android hackathon build. Each item has a trigger so it does not become an indefinite wish list.

## TODO-1 — Resume partially reviewed scans

- **What:** Persist per-proposal review progress, restore it after app restart, and define how a new scan supersedes an unfinished one.
- **Why:** Users should not lose work when a long proposal list is interrupted.
- **Pros:** Better recovery for large scans and a foundation for multi-scan workflows.
- **Cons:** Adds partially_reviewed/superseded state transitions, stale-photo retention, and conflict handling between old proposals and new inventory.
- **Context:** The first release permits one active scan. Detection/proposal data survives, but checkbox/edit progress is ephemeral and Apply finalizes the entire session.
- **Depends on / blocked by:** Evidence that review abandonment is common plus an approved photo-retention policy.
- **Trigger:** Revisit when review abandonment is measurably high or a typical scan produces more than 10 proposals.

## TODO-2 — Lot-level expiry dates and reminders

- **What:** Represent purchase lots with separate expiry dates and notify users before a lot expires.
- **Why:** Expiry awareness can directly reduce food waste.
- **Pros:** Enables first-to-expire guidance and future receipt/recipe integrations.
- **Cons:** Requires lot modeling, manual date editing, notification permission/timezone behavior, and migration from aggregated item counts.
- **Context:** The first release aggregates by food_key/location/unit. A single expiry field on InventoryItem would be wrong when two packages have different dates.
- **Depends on / blocked by:** A lot model, a manual or receipt-based input path, and evidence that users will enter expiry data.
- **Trigger:** Revisit only after users demonstrate willingness to maintain dates; do not add a lone expiry column to InventoryItem.

## TODO-3 — Production authentication and per-user quotas

- **What:** Add user identity, short-lived access tokens, revocation, and user/device-level AI usage quotas.
- **Why:** A shared demo bearer token cannot attribute or individually stop abuse.
- **Pros:** Supports public beta distribution, token-compromise recovery, auditability, and predictable AI spend.
- **Cons:** Adds account/session/quota persistence, privacy policy obligations, operations, and recovery flows.
- **Context:** The first release is for trusted devices. A random token is manually provisioned into SecureStore; the API checks a server environment value and expiry.
- **Depends on / blocked by:** A public distribution decision, identity choice, retention policy, and monthly AI budget.
- **Trigger:** Must be implemented before the APK is shared with any untrusted user.

## TODO-4 — Weight, volume, and fractional quantities

- **What:** Add g/kg/ml/l, decimals, conversions, and presentation rules.
- **Why:** Recipes and partial-consumption tracking need more detail than package counts.
- **Pros:** Enables accurate recipe deductions, shopping calculations, and manual remaining-amount tracking.
- **Cons:** A fridge photo cannot measure these values; conversion, rounding, merging, and input UX add substantial complexity.
- **Context:** The first release supports non-negative integer count/package quantities. Unknown observed quantity requires user input.
- **Depends on / blocked by:** Approved manual consumption or recipe features and evidence that users maintain detailed quantities.
- **Trigger:** Design together with manual consumption or recipe work, never as an isolated unit-enum expansion.

## TODO-5 — Maestro Android E2E automation

- **What:** Automate the fixture-based review/apply/relaunch path on Android with Maestro.
- **Why:** Repeated releases should catch navigation and integration regressions without relying entirely on a human checklist.
- **Pros:** Reproducible release confidence and fewer missed smoke-test steps.
- **Cons:** Requires stable accessibility IDs, test image injection, a dedicated build profile, and a guard proving test hooks are absent from production.
- **Context:** The first release automates domain/API/screen branches and verifies native camera/permission/SQLite behavior on a real device manually.
- **Depends on / blocked by:** Stable screen structure and a build-time separation strategy for fixture injection.
- **Trigger:** Implement for the second formal release or after the same device checklist has been executed three times.

## TODO-6 — Durable asynchronous analysis jobs

- **What:** Replace synchronous analyze requests with persistent jobs, polling/push completion, retry state, and cleanup.
- **Why:** Long-running providers or frequent backgrounding can exceed the synchronous connection budget.
- **Pros:** Better recovery across app termination, network transitions, and slow models.
- **Cons:** Requires a job store, worker, idempotency, expiration, orphan-image cleanup, and server operations.
- **Context:** The first release uses a stateless 25-second provider timeout and a 35-second mobile hard timeout with one explicit user retry.
- **Depends on / blocked by:** Real latency and timeout telemetry that proves the synchronous design is insufficient.
- **Trigger:** Revisit when warm analysis p90 exceeds 20 seconds or analysis timeout rate exceeds 5%.

## Explicitly Not Tracked

- Seven-day retention of successful fridge photos. The first release keeps photos only through review, deletes them after apply/discard, and cleans crash orphans on startup. Reconsider only as a new privacy-reviewed requirement if users explicitly demand visual history or undo.
