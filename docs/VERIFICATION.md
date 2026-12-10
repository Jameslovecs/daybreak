# Verification

Verified on 2026-12-10. This file distinguishes completed checks from connection-dependent checks.

## Completed

- TypeScript typecheck and production build.
- 15 automated tests: ranking/filtering/deduplication, category/source diversity, RSS parsing, Luma public-address handling, safe links, ICS escaping/folding, companion scheduling, cleanup, failure state, and secure transport.
- 30 local API integration checks: database, anonymous access, spoofed-header rejection, authentication, token scope separation, private ingestion, duplicate updates, anonymous isolation, unsafe input rejection, saves, same-origin checks, snapshots, revocation, export, and deletion.
- Browser UI: live public content, saved-item workflow, English/Chinese navigation and settings.
- First public deployment succeeded; anonymous health and workspace endpoints responded successfully.
- Live public RSS worked in production. Luma cloud requests returned HTTP 429, so a protected GitHub Actions collector was added instead of concealing the failure.

## Final release verification

See the final GitHub commits and Actions runs for the collector, CI, and final deployment results.

## Not represented as tested

- An end-to-end sync from the user's authenticated X account. This requires installing the companion and the user's Chrome login; tests cover the adapter logic and real ingest endpoint, not provider login or every X layout.
- The user's private Luma invitations/recommendation feed. This version uses public calendars, including browser-selected public calendars.
- A Dot notification at a future scheduled time. Plugin availability and a saved schedule do not prove future delivery.
- Chrome Web Store approval. The companion is an inspectable unpacked extension.

No paid model calls or paid service subscriptions were enabled.
