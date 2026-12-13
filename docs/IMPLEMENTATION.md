# CLUSTER 10 · implementation checkpoint

Updated: 2026-12-10 (Asia/Seoul)

## Preserved baseline and architecture

- Site `appgprj_6b138dbfd2248191b0e2c8ddb4e74b45`, existing public audience and root URL retained. Server password authentication protects business data.
- Before-edit source baseline: `2240d990a27026825dc2de7a3364160760d66cbe` (published v5). Applied migration 0000 remains unchanged. Migration 0001 is additive.
- `/` is AM WORKSPACE; `/sales` is SALES HUB; `/legacy` retains the old detailed workflows and uses the shared server store.
- D1 stores accounts, sessions, structured records, daily figures, upload history, forecasts and audits. R2 stores AM-only attachments and automatic snapshots.
- Existing IndexedDB `am-workspace-2027-preview-1` remains untouched. On the original device, first AM login decrypts it with the retained device key, uploads photos, archives and maps records. Duplicates are idempotent; conflicts remain available for AM review. Original-device migration cannot be verified remotely until that device connects.
- Store manager accounts are bound to real codes. They can view the 11 stores' public sales; only their own store can be modified. AM records, people information, comments, attachments, backups and account controls are server-protected.
- Bootstrap/test password requires replacement before access. Passwords are PBKDF2 verifiers, sessions are 30-day HttpOnly/Secure/SameSite cookies. Password change/reset revokes other sessions. Exact same-origin POST validation and `Referrer-Policy: same-origin` prevent the earlier native-form `origin_denied` failure.

## Completed stages

1. Existing source backup and migration preservation: implemented; device migration waits for each original browser's first login.
2. All five original HQ workbooks and actual FPOS XLS inspected. Exact current 11 codes implemented; MBM016 excluded.
3. Shared database, AM/manager auth, audit, server permissions and account issuance implemented.
4. SALES HUB monthly preview/import, duplicate protection, daily input/edit and KPI calculation implemented.
5. Weighted forecasts, missing-day guard, daily/weekly history and final month comparison implemented. Ratios use original sums. Null/zero denominators remain unavailable, not fabricated zeroes.
6. Five HQ parsers implemented. File names do not determine type or period. Parsing happens in a worker; only selected stores and needed aggregate comparisons reach the server. Official figures remain separate from manager inputs.
7. AM dashboard, store information, focus, handover, visits, goals, comments, people, routines and notes implemented. Notes can become comments/tasks. Original detailed workflows retained.
8. Evidence archive, image compression/thumbnails, R2 access, XLSX export, printable reports and PPT-production ZIP export implemented. PPT export is data/photos for creating slides, not an automatically authored PPTX deck.
9. Local domain, original-file importer, edge-case importer and API tests pass. Native production publication and acceptance are the final remaining execution steps.

## Source-data caveats

- The supplied FPOS file is MBM016 / December 2026, 31 days. It is correctly rejected as a production store. Parser accuracy is tested against its real cells; operational-store month/leap/year cases use clearly labeled generated test fixtures, never production data.
- Season monitoring source omits the year. The AM must confirm the report year; the internal month/day must match a Monday. Other files identify period from internal source sheets/cells.
- Only four assigned stores occur in the supplied kids source. Others are marked missing/not applicable; no invented zero is saved.
- November 23 week combines TOP sheets across previous AM groups. Exact user-confirmed roster takes priority over prior organizational affiliation.
- Confirmed prior full-month sales must be registered separately; FPOS prior same-weekday totals cannot substitute for prior full-month sales.
- Labor forecasts require WWS/MWS evidence. No labor estimate is inferred from revenue.

## Verification

Passed with Node 24 and local SQLite/R2 adapters:
- Real roster and legacy aliases, preserved comments/records/photos references and conflict retention.
- Original XLS, XLSX, XLSB parsing, filename-independent recognition, five individual imports and sequential batch flow; real raw-cell checks.
- Wrong store, reference store, wrong layout, missing rows/cells, weekday mismatch, leap February, 28/29/30/31 days and December/January transition.
- Weighted KPI/forecast sums, zero and missing handling, missing-day forecast suppression.
- Login rejection/success, forced first change, session persistence, server role/store isolation, AM privacy, cross-origin rejection, logout/reset revocation.
- FPOS preview/commit/replacement, preservation of manually entered KPI, duplicate blocking, revisions/audit, forecast recording and same API data for AM/manager.
- R2 attachment authorization, full backup, atomic restore, invalid-backup rejection without partial write, restored upload history, stale revision blocking and owner temporary credential rotation.
- Build, JavaScript syntax, deployment artifact validation and whitespace checks.

Earlier local browser QA verified the login/dashboard and an AM note save. Current cloud browser denies local preview access. Actual iPad/Safari hardware behavior and image compression in that browser remain device acceptance checks, not claimed as passed. Responsive breakpoints are 1150/800/480 px with horizontal data tables and 44 px minimum controls.

## Maintenance and recovery

- `node scripts/build.mjs`; `node --check tests/.app-check.js`; `node scripts/validate-artifact.mjs`.
- `node tests/test-domain.mjs`, `node tests/test-import-edge.mjs`, `node tests/test-api.mjs`.
- Real source tests: set `CLUSTER_INPUT_DIR` to a private directory with the supplied original file basenames, then run `node tests/test-import-real.mjs`. Company workbook bytes are intentionally not committed.
- API real-data tests use the local parsed five-file fixture produced by the real source tests. Keep the original attachments private.
- `scripts/dev.mjs` supplies an isolated local QA adapter. `/qa` exists only in that development server, never the production Worker.
- Official SheetJS CE 0.20.3 is vendored with its license; no runtime CDN dependency.
- AM settings offers full ZIP backup (records, official inputs, edit/import/forecast histories and attachments). Credentials/session secrets are excluded. Restore validates all records first and applies one transaction, preserves different-key sales records added after the snapshot, and archives the pre-restore state. Account passwords must be reissued independently.
- Restoring a selected AM snapshot is separate from full data ZIP restore. The current state is archived before replacement.
- Append new schema migrations; do not rewrite applied migrations. Package with the Sites source helper and deploy the same project ID. Keep generated access credentials out of Git.

## Free-plan capacity hardening (2026-12-13)
- AM state: GET returns the stored text as-is (no parse in Worker); save does one stringify, checks the unsafe-key pattern on raw text, checks store deletion in SQL. About 5x less Worker CPU (1.4MB state: ~40ms -> ~8ms in Node). Limit stays 1.5MB; GET/save return `bytes`/`limit`, shown in AM 관리자 설정 with a 70% warning.
- `am-state` snapshots are pruned on save: newest 30 plus the last one per KST day for 30 days (max 20 deletions per save). Other snapshot kinds are kept.
- Full backup is downloaded in pages (`/api/am/backup/manifest`, `/api/am/backup/page`); restore is sent per table chunk (`/api/am/restore/chunk`, idempotent upserts) then `/api/am/restore/finish` (AM state, guarded, pre-restore AM state snapshot). The client downloads a current backup ZIP before restoring and re-uploads only attachments the server does not already have (`/api/am/files/known`). The old one-shot endpoints remain for small data/tests.
- KV (free 1GB): `/api/am/storage` reports attachments + estimated snapshot size; uploads are refused above 90% with guidance to keep 입점이력 originals on PC/Google Drive and link them.
- Index `cluster_audit_subject` (0005) for edit-history lookups.
