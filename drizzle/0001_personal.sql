CREATE TABLE IF NOT EXISTS event_history (owner TEXT NOT NULL, event_key TEXT NOT NULL, value TEXT NOT NULL, observed_at TEXT NOT NULL, PRIMARY KEY(owner,event_key));
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS connections (owner TEXT NOT NULL, provider TEXT NOT NULL, last_success TEXT, last_attempt TEXT, error TEXT, count INTEGER NOT NULL DEFAULT 0, details TEXT NOT NULL DEFAULT '{}', PRIMARY KEY(owner,provider));
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS collection_runs (owner TEXT NOT NULL, agent TEXT NOT NULL, run_id TEXT NOT NULL, created_at TEXT NOT NULL, result TEXT NOT NULL, PRIMARY KEY(owner,agent,run_id));
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS agent_reads (owner TEXT NOT NULL, id TEXT NOT NULL, channel TEXT NOT NULL, read_at TEXT NOT NULL, item_ids TEXT NOT NULL, PRIMARY KEY(owner,id));
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS oauth_connections (owner TEXT NOT NULL, provider TEXT NOT NULL, encrypted TEXT NOT NULL, updated_at TEXT NOT NULL, PRIMARY KEY(owner,provider));
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS oauth_states (state TEXT PRIMARY KEY, owner TEXT NOT NULL, verifier TEXT NOT NULL, nonce_hash TEXT NOT NULL, origin TEXT NOT NULL, expires_at TEXT NOT NULL);
