CREATE TABLE IF NOT EXISTS items (id TEXT NOT NULL, owner TEXT NOT NULL, source_id TEXT NOT NULL, kind TEXT NOT NULL, title TEXT NOT NULL, url TEXT NOT NULL, summary TEXT NOT NULL DEFAULT '', author TEXT NOT NULL DEFAULT '', published_at TEXT NOT NULL, fetched_at TEXT NOT NULL, start_at TEXT, end_at TEXT, location TEXT NOT NULL DEFAULT '', image TEXT NOT NULL DEFAULT '', extra TEXT NOT NULL DEFAULT '{}', PRIMARY KEY(owner,id));
--> statement-breakpoint
CREATE INDEX items_owner_date ON items(owner,published_at);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS preferences (owner TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS feedback (owner TEXT NOT NULL, item_id TEXT NOT NULL, action TEXT NOT NULL, updated_at TEXT NOT NULL, PRIMARY KEY(owner,item_id,action));
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS tokens (id TEXT PRIMARY KEY, owner TEXT NOT NULL, name TEXT NOT NULL, hash TEXT NOT NULL UNIQUE, scope TEXT NOT NULL, created_at TEXT NOT NULL, expires_at TEXT NOT NULL, last_used_at TEXT);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS source_runs (id TEXT PRIMARY KEY, checked_at TEXT, success_at TEXT, count INTEGER NOT NULL DEFAULT 0, error TEXT, locked_until TEXT);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS imports (id TEXT PRIMARY KEY, owner TEXT NOT NULL, agent TEXT NOT NULL, count INTEGER NOT NULL, created_at TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS briefs (owner TEXT NOT NULL, day TEXT NOT NULL, items TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY(owner,day));
