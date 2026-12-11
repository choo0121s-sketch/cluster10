ALTER TABLE am_sessions ADD COLUMN user_id TEXT NOT NULL DEFAULT 'AM';
--> statement-breakpoint
CREATE TABLE cluster_accounts (id TEXT PRIMARY KEY NOT NULL, role TEXT NOT NULL, store_code TEXT, verifier TEXT, enabled INTEGER NOT NULL DEFAULT 0, must_change INTEGER NOT NULL DEFAULT 1, updated_at TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE cluster_state (id TEXT PRIMARY KEY NOT NULL, revision INTEGER NOT NULL DEFAULT 1, data TEXT NOT NULL, updated_at TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE cluster_stores (code TEXT PRIMARY KEY NOT NULL, data TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1);
--> statement-breakpoint
CREATE TABLE cluster_daily (code TEXT NOT NULL, date TEXT NOT NULL, data TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1, updated_at TEXT NOT NULL, updated_by TEXT NOT NULL, PRIMARY KEY(code,date));
--> statement-breakpoint
CREATE INDEX cluster_daily_month ON cluster_daily(date,code);
--> statement-breakpoint
CREATE TABLE cluster_months (code TEXT NOT NULL, month TEXT NOT NULL, data TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1, PRIMARY KEY(code,month));
--> statement-breakpoint
CREATE TABLE cluster_imports (id TEXT PRIMARY KEY NOT NULL, type TEXT NOT NULL, period TEXT NOT NULL, code TEXT NOT NULL DEFAULT '', hash TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'preview', payload TEXT NOT NULL, created_at TEXT NOT NULL, created_by TEXT NOT NULL, committed_at TEXT);
--> statement-breakpoint
CREATE INDEX cluster_import_scope ON cluster_imports(type,period,code,status);
--> statement-breakpoint
CREATE TABLE cluster_official (type TEXT NOT NULL, period TEXT NOT NULL, data TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1, updated_at TEXT NOT NULL, PRIMARY KEY(type,period));
--> statement-breakpoint
CREATE TABLE cluster_audit (id TEXT PRIMARY KEY NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL, subject TEXT NOT NULL, before_data TEXT, after_data TEXT, created_at TEXT NOT NULL);
--> statement-breakpoint
CREATE INDEX cluster_audit_time ON cluster_audit(created_at);
--> statement-breakpoint
CREATE TABLE cluster_files (id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, mime TEXT NOT NULL, size INTEGER NOT NULL, created_at TEXT NOT NULL, owner TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE cluster_migrations (id TEXT PRIMARY KEY NOT NULL, backup_key TEXT NOT NULL, created_at TEXT NOT NULL, details TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE cluster_snapshots (id TEXT PRIMARY KEY NOT NULL, kind TEXT NOT NULL, object_key TEXT NOT NULL, created_at TEXT NOT NULL, revision INTEGER);
--> statement-breakpoint
CREATE TABLE cluster_commit_guard (id TEXT PRIMARY KEY NOT NULL, ok INTEGER NOT NULL CHECK(ok = 1));
--> statement-breakpoint
CREATE TABLE cluster_forecasts (id TEXT PRIMARY KEY NOT NULL, code TEXT NOT NULL, month TEXT NOT NULL, as_of TEXT NOT NULL, data TEXT NOT NULL, recorded_at TEXT NOT NULL);
--> statement-breakpoint
CREATE INDEX cluster_forecast_scope ON cluster_forecasts(month,code,recorded_at);
