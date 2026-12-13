CREATE TABLE IF NOT EXISTS cluster_widget_devices (id TEXT PRIMARY KEY NOT NULL, code TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE, kind TEXT NOT NULL DEFAULT 'widget', label TEXT, created_at TEXT NOT NULL, created_by TEXT, last_seen TEXT, revoked_at TEXT, revoked_by TEXT);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS cluster_widget_devices_code ON cluster_widget_devices(code);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS cluster_widget_pairs (code TEXT PRIMARY KEY NOT NULL, pair_hash TEXT NOT NULL, expires_at INTEGER NOT NULL, created_at TEXT NOT NULL, created_by TEXT);
