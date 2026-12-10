# Connecting X, Luma, Grok, and Dot

Daybreak is a real inbox with separate, user-owned data. Public calendars work immediately. Account access is **not** implied by public-source access.

## X and Luma: free browser companion

1. Sign in to the public Daybreak website with ChatGPT.
2. In **Connections**, create an **ingest-only** key.
3. Download `daybreak-companion.zip` from the site and unzip it.
4. In Chrome, visit `chrome://extensions`, turn on Developer mode, click **Load unpacked**, and select the extracted folder containing `manifest.json`.
5. Open the companion. Enter the Daybreak website origin and the key. Save settings.
6. Sign in to X normally in Chrome. Enable X Following, optionally supply a public Luma calendar, then click **Sync now**.
7. Enable the local daily schedule if wanted. The default is 07:45 in your browser's timezone. Chrome must be running and the computer awake. Missed runs are subject to Chrome alarm behavior. Opening the browser reschedules the next daily run.

The companion opens background tabs, selects Following, collects up to 60 visible text posts over six scroll passes, and closes the tabs. It does not claim to capture the entire timeline. It never reads or uploads cookies/passwords, sends DMs, likes posts, or registers for events. When login, CAPTCHA, or layout changes prevent a read, it records an error rather than bypassing it. Luma extraction includes only public calendar entries; it does not claim access to your private invitations or recommendation algorithm. Its key is stored in Chrome local extension storage, never sync storage. Disable or remove the companion to stop its schedule; revoke its key to stop deliveries.

The unpacked companion has functional automated checks but is not Chrome Web Store reviewed. You can inspect all four source files under `extension/` before installation.

## Grok and other agents: inbound HTTP

Grok's consumer chat does not automatically call arbitrary webhooks. An agent workflow that supports HTTP can send findings. Alternatively, ask Grok for the JSON format below and paste it into **Connections → Import findings**. Daybreak never calls a paid Grok or OpenAI API.

```
POST https://YOUR-SITE/api/ingest
Authorization: Bearer YOUR_INGEST_KEY
Content-Type: application/json
```

```json
{
  "agent": "Grok",
  "items": [
    {
      "title": "A verified finding",
      "url": "https://original-source.example/story",
      "summary": "A factual summary, with uncertainty made explicit.",
      "kind": "post",
      "author": "Original author",
      "published_at": "2026-12-10T08:00:00Z"
    }
  ]
}
```

The example URL is a schema illustration, not seeded product data. Replace it with an actual source. `kind` is `post`, `article`, or `event`. Events require `start_at` and optionally `end_at` and `location`. Dates use ISO 8601 with a timezone. Maximum 100 items/request, 512 KB/request, 3,000 submitted items/day/account. Same-owner duplicate URLs update the existing item. No arbitrary URL is fetched during import. Imported HTML is stripped, and all text is rendered as text.

The response reports `accepted` and `unique`. A 401 means the key expired, was revoked, or has the wrong scope. A 429 means the daily limit was reached. Do not retry an import blindly; repeating the same URLs is idempotent for stored items but still counts against submission limits.

## Dot / ChatGPT: native Site MCP plugin

Daybreak publishes `/mcp` through Sites, which provisions a personal plugin for the site owner. In ChatGPT, find **Plugins → Personal → Created by you → Daybreak**, and install/connect it if it is not already connected. The plugin is private to the owner; publishing the website does not distribute the personal plugin to every visitor.

Available tools:

- `refresh_daybreak_sources`: refresh the fixed public sources, with an atomic 15-minute refresh lease.
- `get_daybreak_brief`: read the caller's own brief and source status; save the edition to history.
- `submit_daybreak_findings`: save authorized findings to the caller's private inbox.

Example Dot instruction:

> Every morning at 08:00 America/Los_Angeles, use Daybreak to refresh public sources and read my brief. Tell me the most relevant X posts and AI startup events, why each matters, and provide original links. Mention disconnected or stale sources.

**Copying instructions does not create a schedule.** Dot availability and scheduling depend on the user's account and connections. Confirm the schedule with Dot. Native MCP identity comes from Sites and is scoped to this website.

## Other agents: outbound HTTP

Create a **read** key and request:

```
GET /api/brief
Authorization: Bearer YOUR_READ_KEY
```

Use `?format=markdown` for a text brief or `?format=ics` for upcoming matched events. Keep credentials in headers, not URLs. A read key can read private findings; share it only with a trusted agent. Keys are displayed once, stored as SHA-256 hashes server-side, expire in 90 days, and can be revoked. A read key cannot import or edit settings; an ingest key cannot read the brief. Neither key can manage other keys or delete your account data.

## What runs unattended

- The repository's public GitHub Actions workflow refreshes the **fixed public source catalog** five times daily. A server-only collector key protects delivery to `/api/source-sync`; it cannot read private data or access private accounts. The extra 14:17/15:17 UTC runs keep the Bay Area morning covered across daylight saving time. GitHub schedules can be delayed and require an active enabled workflow. A workflow dispatch can verify an unattended run immediately.
- The optional Chrome companion syncs while the browser is available, after the user enables it.
- Dot delivery requires connecting the personal plugin and setting a Dot schedule. No email service or billing is enabled.

## Known constraints

X and Luma may change their page formats, require reauthentication, or block automated fetching. Source health is shown explicitly; old data is retained and marked through its last-success timestamp. Public events are not private account recommendations. Source excerpts are not an AI-authored digest; relevance ranking is explainable and free. Interface translation does not translate original source text.
