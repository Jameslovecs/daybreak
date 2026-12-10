# Architecture and security

## Data flow

```
Fixed public RSS → refresh lease → shared public items
Public Luma / RSS → GitHub collector → authenticated source-sync → public items
Chrome companion / agent POST → scoped key → private owner items
Public + private items → topic/keyword ranking → daily selection
Selection → website / Markdown / calendar / caller-scoped MCP tools
```

D1 holds `items`, `preferences`, `feedback`, `tokens`, `source_runs`, `imports`, and `briefs`. Every private read/write derives its owner from the trusted Sites identity header or a verified scoped token. Body/query input cannot choose an owner. Tokens are SHA-256 hashes of 256-bit random values, not plaintext. Revocation deletes the hash immediately. Server-side settings and key-management mutations require same-origin browser requests and signed-in Sites identity.

The GitHub collector uses an isolated server-only key and validates source IDs against the fixed catalog. It cannot read private records. It fetches public Luma pages outside the Workers runtime because Luma limits Worker-origin requests. Hugging Face pages may supply short article excerpts when RSS has titles only. Hacker News search is a fallback when HNRSS is unavailable.

Public refresh accepts no user-provided URL and only reads the fixed catalog. It takes an atomic per-source lease before network requests, including failed requests. Source errors preserve old rows and last successful timestamps. Fetches use timeouts and HTTPS. Imported source URLs are never fetched. HTML is stripped and client rendering escapes text. Calendar export escapes newlines and folds UTF-8 lines.

The companion receives only an ingest key, not a read key. It stores configuration locally (not Chrome Sync), visits allowed X and Luma pages, extracts text/date/public event fields, and posts them directly to the configured Daybreak origin. Users explicitly grant optional host permission for custom deployments. It does not access cookies APIs, passwords, account settings, or messages.

Public pages are anonymous. Private API reads are `private, no-store`. The Sites dispatch layer validates authentication before setting identity headers; running the Worker on an arbitrary host without an authentication gateway would be unsafe. Local sign-in is a dev-server-only middleware and is not bundled into the production Worker.

## Selection

The free engine scores topic matches, explicit keyword matches, freshness, near-term events, and private agent submissions. It discards expired events, muted terms, hidden items, and disabled public sources. A second pass reserves space for source diversity, then fills remaining slots. It is deterministic and explains relevance. It does not invent summaries, attendance information, or event dates. Original excerpts are retained and linked.

## Operational boundaries

- Fixed public source updates are safe for the unauthenticated refresh endpoint. The endpoint cannot ingest arbitrary data or access private accounts.
- Public source requests refresh at most once per source every 15 minutes. Private ingestion is bounded to 100 items/request, 512 KB/request, and 3,000 items/account/day (best-effort quota; concurrent deliveries may overlap).
- No billing service, paid model, advertising analytics, email sender, or push subscription is enabled.
- Private imports and brief history persist until user deletion; public rows are pruned after the retention windows in the refresh job.
- Official Luma MCP OAuth is implemented with PKCE/CIMD and AES-GCM per-user token storage. `LUMA_TOKEN_KEY` lives only in runtime secrets. OAuth state expires after 15 minutes and is single-use, owner-bound, and checked against an HttpOnly nonce cookie. Client metadata contains no secrets. Only provider-declared read-only tools pass the bridge; write verbs are rejected even if mislabeled.
- Derived event history is keyed by owner and stable event identity. Newer explicit evidence wins. Ranking can use learned topics/cities, while the user can disable or erase learning. Invitations/cancellations have zero positive weight, and attendance remains a separate field.
- Collection run IDs support normal retries without duplicate imports. Producer coverage is recorded as a claim. Agent consumption receipts explicitly leave notification delivery unverified. Generic MCP clients see only tools within their key's scope. Brief-read keys cannot access the Luma bridge; it requires native signed-in identity. Guest lists, contacts, payments and membership tools are excluded from the bridge.
- Future work: verified personal RSVP support if Luma exposes it, a reviewed store extension, and a provider-independent identity adapter for non-Sites deployments.
