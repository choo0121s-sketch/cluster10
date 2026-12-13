CREATE TABLE IF NOT EXISTS cluster_am_items (kind TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, date_from TEXT NOT NULL DEFAULT '', date_to TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL, PRIMARY KEY(kind,id));
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS cluster_am_items_kind_date ON cluster_am_items(kind,date_from,date_to);
