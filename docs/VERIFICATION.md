# Verification

Verified on 2026-12-10. This file distinguishes completed checks from connection-dependent checks.

## Completed

- TypeScript typecheck and production build.
- 26 automated tests: ranking/filtering/deduplication, category/source diversity, RSS parsing, Luma public-address handling, safe links, ICS escaping/folding, companion behavior, learning weights and opt-out, tracking-link removal, Luma read-only enforcement, OAuth state rejection, UTC evidence normalization, and rejecting generic community events falsely matched as open source.
- 50 local API integration checks: original authentication/scope/isolation tests plus private event history, cancellation precedence across timezone offsets, collection retry receipts, disconnected Luma errors, agent consumption receipts distinct from delivery, generic MCP submission, key creation scope enforcement, scoped tool discovery and preventing brief keys from gaining Luma account access.
- Browser UI: live public content, saved-item workflow, English/Chinese navigation and settings.
- First public deployment succeeded; anonymous health and workspace endpoints responded successfully.
- Live public RSS worked in production. Luma cloud requests returned HTTP 429, so a protected GitHub Actions collector was added instead of concealing the failure.

## Online verification

- Anonymous public workspace: HTTP 200, no authenticated user, no private items, private/no-store cache policy.
- Private brief and key-list endpoints: HTTP 401 without authentication; a spoofed identity header does not grant access.
- Native `/mcp` is protected by Sites authentication; unauthenticated calls are rejected.
- The live native tools were called through the connected Daybreak plugin: read the authenticated user's brief, submitted one real research article to that user's private inbox, read it back in the ranked brief, and saved the daily edition. This verifies the cross-agent write/read path with actual Sites identity.
- After that private submission, an anonymous request still returned zero private items and zero imports; private brief and key-list endpoints remained HTTP 401.
- Production sign-in was completed through the existing ChatGPT account. The browser showed the same private research item previously submitted through native MCP, confirming the browser and agent workspace identity match.
- [Public collector run](https://github.com/Jameslovecs/daybreak/actions/runs/48629683831) succeeded: HN 40 items, Hugging Face 60, and all four Luma calendars 20 each. The live database returned 188 distinct retained items after deduplication, including 36 actual Hugging Face excerpts.
- [GitHub CI](https://github.com/Jameslovecs/daybreak/actions/runs/48630623399) passed typecheck, tests, and production build.
- Public browser QA at desktop and 390 × 844: navigation, save/readback, Chinese switching, no horizontal page overflow. Sidebar accessibility and short-height scrolling were corrected.
- A live event's calendar download was exercised in the browser, and the resulting ICS was checked for the correct original Luma URL, start/end times, escaped location, and line folding. No calendar registration or event RSVP was performed.
- A personal ChatGPT morning briefing task is enabled daily at 08:00 America/Los_Angeles. Its recurring schedule next runs December 11, 2026. The personal-connections revision below records a separate completed one-time end-to-end acceptance test; phone notification delivery remains unverified.

The collector key is stored only in Sites runtime secrets and GitHub Actions secrets. Tracked files were scanned for credential patterns before publication.

## Not represented as tested

- An end-to-end sync from the user's authenticated X account. This requires installing the companion and the user's Chrome login; tests cover the adapter logic and real ingest endpoint, not provider login or every X layout.
- A completed user Luma OAuth grant or provider tool read. OAuth/PKCE and the read-only bridge are implemented; these remain account-dependent acceptance tests until an actual grant and read succeed.
- A phone push notification. A fresh scheduled task has completed with actual chat output (below), but device notification delivery is not confirmed by the task tools.
- Chrome Web Store approval. The companion is an inspectable unpacked extension.

No paid model calls or paid service subscriptions were enabled.

## Personal connections revision

- Official Luma OAuth metadata was verified against `api.luma.com`; the provider advertises CIMD, PKCE S256, personal account authorization, and refresh tokens.
- The user's Grok UI exposed Add MCP Server with custom headers. Bot access showed a Premium offer; no upgrade was enabled. An open connector form is not proof of a completed connection.
- Derived Gmail evidence, scheduled agent consumption, and real Grok collection results are verified separately from the synthetic integration tests. No private email contents or event history are committed to this public repository.
- A real Grok chat ran X searches and returned original post links. It explicitly reported that personal Following access was unavailable. Two relevant public findings were transferred by the setup assistant into the private inbox; native ChatGPT then consumed a selected finding in the ranked brief. This is an assisted producer/consumer test, not proof of direct unattended Grok delivery.
- Public collector and GitHub CI passed for the personal-connections release. Seattle returned 19 live events. Anonymous live responses returned no private events, connections or items.
- A fresh one-time cloud task ran on 2026-12-10, independently read the authorized Gmail account, wrote 37 distinct private event records, and read back the brief with the Grok finding and a real upcoming registration. Its completed, untruncated chat response and consumption receipt were inspected. This verifies unattended Gmail → private profile → ChatGPT report, not just an enabled schedule. Personal account identifiers, message contents, and the private run link are deliberately excluded from this repository.
- The existing daily 08:00 America/Los_Angeles task was updated to use that source/write/read flow. The one-time acceptance test does not create a second recurring morning task.

## Interface revision, 2026-12-10

- Replaced the green editorial styling with neutral colors, system typography, one reading column, compact navigation, and direct English/Chinese labels.
- Removed the promotional sidebar and repeated slogans; moved brief download, copy, and archive actions into an accessible menu.
- Checked desktop layout at 1440 × 1000 and Chinese mobile layout at 390 × 844, including navigation and zero horizontal page overflow.
- Exercised search, save/readback, Markdown download, preferences, language switching, and the action menu's Escape and automatic-close behavior in the local browser. No browser console errors were observed.

- Final private browser checks confirmed 37 deduplicated event records, the latest explicit standby status, English/Chinese navigation, and a real upcoming confirmed registration. Collection metadata distinguishes assisted Grok public search from personal Following coverage. Registered events display the configured timezone, and the Dot card reflects an actual read receipt without claiming notification delivery.
