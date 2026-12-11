CREATE TABLE IF NOT EXISTS cluster_notices (id TEXT PRIMARY KEY NOT NULL, data TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'active', created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS cluster_notice_marks (notice_id TEXT NOT NULL, code TEXT NOT NULL, data TEXT NOT NULL, updated_at TEXT NOT NULL, PRIMARY KEY(notice_id,code));
