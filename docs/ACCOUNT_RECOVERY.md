# Account recovery — 2026-12-11

The R1 package relaxed password validation but did not change existing production account verifiers. The production AM and HUB accounts therefore still rejected the requested values.

`ACCOUNT_RECOVERY` is an optional, server-only deployment secret containing `id` (UUID), `expiresAt` (ISO timestamp), `amVerifier` and `hubVerifier` (the existing salted PBKDF2 format). It contains no plaintext password. A Site owner can configure and deploy it to recover the two accounts when the existing administrator password is unavailable.

On the first valid request, one D1 transaction updates only the AM/HUB accounts, clears their sessions and the login attempt counters, and records the recovery ID in `cluster_audit`. Every write is conditional on that ID not already existing. Repeated or simultaneous requests cannot undo later password changes. Expired configuration is ignored. Remove the secret after confirming the audit record and deploy the same saved version again. There is no HTTP password reset endpoint and no authentication bypass.

Store records, personal notes, sales, imports and photos are untouched. Passwords remain separate between AM and HUB. This change supplements the Claude R1 source; use the latest Site commit when continuing migration.

Verification: `tests/test-account-recovery.mjs` covers existing account replacement, leading-zero preservation, session and lockout recovery, same-origin enforcement, AM data isolation, concurrent/idempotent application, unchanged business records, subsequent password changes and expiry.
