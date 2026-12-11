# Common entry and SALES HUB update — 2026-12-11

The existing Site address now serves a shared start page linking to /am and /sales. Both login forms request only a password. AM authentication and private records remain separate. SALES HUB uses one shared HUB account and can edit every active operational store; individual staff attribution is no longer available for new shared-account edits. Existing audit history is retained.

## Changed behavior

- /: public entry page without internal business data; /am: private AM workspace; /sales: shared sales hub.
- Existing AM password verifier is unchanged. HUB_PASSWORD_VERIFIER bootstraps the shared account once. AM can subsequently change the common password in administrator settings, which invalidates HUB sessions without changing AM sessions or password.
- Old manager accounts are disabled on a successful login; all legacy manager sessions are rejected immediately. Account rows and historical actor identifiers remain stored.
- No database migration or business-data replacement is required. Existing D1 and R2 bindings are retained.
- Daily entry requires an explicit store choice, remembers that choice locally, and names the store on the save button. Required metrics: sales, units, transactions. Kids sales is optional. New visitor-count input is removed; existing visitor data survives edits and re-imports.
- Sidebar categories: daily work; overview and analysis; collapsed monthly management; help. FPOS registration sits inside monthly management with a compact, collapsible form and a registration-status table above it.
- FPOS parsing and server preview both compare the selected store to the internal file code. MBM016 remains excluded. Existing manual daily input is preserved on target re-import.

## Validation completed before publication

- Full server/API regression: anonymous denial, separate passwords, AM privacy, shared-store edits, disabled legacy sessions, CAS conflict prevention, optional kids, retained historical visitors, matching FPOS code, duplicate detection and manual-data preservation.
- Five actual HQ datasets and official values, legacy-code migration, private R2 attachments, backup/restore and password/session revocation.
- Spreadsheet edge cases: renamed files, XLS/XLSX, 28/29/30/31 days, year boundary, wrong store/layout and missing required cells.
- Actual frontend logout API and generated UI rendering: common-entry links, daily-first grouped navigation, folded FPOS controls, required fields and absence of visitor inputs.
- Worker build and deployable-artifact validation.

Production publication and HTTP acceptance are checked separately after deployment. Browser-only data on the user's original device is preserved and migrates after AM login on that device; it cannot be independently inspected from the build environment.
