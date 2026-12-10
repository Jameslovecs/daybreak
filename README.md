# Daybreak

Your daily briefing inbox for live sources, private Luma registration history, X posts, and findings from external agents. ChatGPT/Dot can consume the brief and report directly in chat.

**Live:** https://daybreak-brief.jamesbonds520.chatgpt.site

English by default, Chinese interface option. No subscription, API key, or sign-in is required to browse live public sources. Sign in with ChatGPT to use a private inbox, cloud saves, history, and scoped integration keys.

## What works

- Live Hacker News (with search fallback) and Hugging Face feeds, plus Luma calendars for SF, Bond AI Bay Area, Seattle, New York, and London.
- Private event history from authorized Gmail/Luma agents. Latest status wins; cancellations and invitations do not add preference weight. Explainable topic/city learning can be disabled.
- Official Luma MCP OAuth connection (free personal accounts, PKCE and encrypted tokens), limited by Daybreak to provider-declared read-only tools. User authorization and provider testing are required; personal event registration is not implemented.
- Idempotent agent collections, collection coverage, and agent read receipts. A read receipt is separate from verified notification delivery.
- Explainable topic/keyword ranking, canonical-URL deduplication, muted keywords, source filters, source health, and upcoming-event filtering.
- Private agent ingestion, per-user data isolation, separate expiring ingest/read keys with revocation, import logs, and JSON imports.
- Chrome companion: read-only X Following and public Luma calendar extraction, manual sync and opt-in daily local schedule.
- Daybreak MCP tools for the site owner's ChatGPT/Dot plugin; authenticated JSON/Markdown/ICS brief APIs for other clients.
- Saves, read/hide feedback, brief history, Markdown and calendar export, full workspace export/deletion.
- Responsive reading UI, keyboard-accessible dialogs, English/Chinese interface.
- Automatic public-source refresh five times daily via a free public GitHub Actions workflow.

## Run locally

Requires Node 22.13+ and npm. The project uses React, Vinext, Cloudflare Workers, and D1. Sites owns production identity and hosting.

```sh
npm ci
npm run build
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_daybreak.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0001_personal.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0002_normalize_evidence.sql
npm run dev
```

Open the printed localhost URL. The **development-only** local sign-in adapter supports `/signin-with-chatgpt?return_to=/`. It never runs in the production Worker. Public sources are fetched on the first empty load or through Refresh.

```sh
npm run typecheck
npm test
# With the dev server running:
DAYBREAK_TEST_ORIGIN=http://127.0.0.1:5173 node tests/api-integration.mjs
```

## Deployment

This repository is deployed through the OpenAI Sites workflow. `.openai/hosting.json` binds a D1 database and declares the Site MCP capability. `npm run build` emits `dist/server/index.js`, static assets, the hosting manifest, and SQL migrations. Sites applies schema migrations and owns identity header validation. Do not expose this Worker directly on a host that trusts caller-supplied identity headers.

To deploy a separate copy, register your own Site, replace `project_id`, and publish through Sites. Alternatively, adapting to a different host requires implementing trusted authentication before exposing private endpoints. Never treat local auth simulation as production authentication.

Set a random `PUBLIC_SYNC_KEY` in both the Sites server secrets and the GitHub repository Actions secrets. The same key authorizes only the fixed public-source ingestion endpoint. Never put it in source, browser code, or a workflow file.

GitHub Actions only refreshes public data; it does **not** deploy source changes. Update its `SITE_URL` when deploying a separate copy. Public repositories use GitHub-hosted runner free usage. The application has no paid-model integration and stores no provider API keys.

## Integrations and privacy

Read [the complete integration guide](docs/INTEGRATIONS.md), [architecture and security](docs/ARCHITECTURE.md), and [verification notes](docs/VERIFICATION.md).

The browser companion requires one-time manual installation and an existing signed-in X session. Alternatively Grok can submit through a custom MCP connector or HTTP workflow. Grok Bot's official X plugin may require a paid plan; Daybreak does not enable subscriptions. Dot requires its plugin connection and a confirmed recurring assignment. These are explicit setup steps, not silently completed connections. See the [agent setup instructions](public/agent-guide.md).

For Luma OAuth set the server secret `LUMA_TOKEN_KEY` to a cryptographically random 32-byte base64url key through Sites environment settings. Never commit it. It encrypts per-user OAuth tokens with AES-GCM and owner-bound authenticated data. Keep it stable across deploys; changing it requires affected users to reconnect. The public client metadata is `/api/luma/client.json`, callback `/api/luma/callback`. No provider client secret or Luma Plus key is required. This integration preserves Sites identity; it is not an alternative sign-in system.

## Design references

The interface follows the restrained navigation, neutral colors, and clear type of [ChatGPT](https://chatgpt.com) and [Grok](https://grok.com). The briefing workflow draws on [Readwise Reader](https://readwise.io/read), [Mailbrew](https://mailbrew.com), and [Luma](https://luma.com). Daybreak uses its own identity and components, a system font, one reading column, and compact actions. No copied logos, illustrations, or product screenshots.

MIT licensed. External sources retain their rights; open original links for complete content.
