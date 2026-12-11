CREATE TABLE am_sessions (
  token_hash TEXT PRIMARY KEY NOT NULL,
  expires_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX am_sessions_expiry ON am_sessions (expires_at);
--> statement-breakpoint
CREATE TABLE am_login_limits (
  bucket TEXT PRIMARY KEY NOT NULL,
  attempts INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX am_login_limits_expiry ON am_login_limits (expires_at);
--> statement-breakpoint
CREATE TABLE am_device_keys (
  device_id TEXT PRIMARY KEY NOT NULL,
  key_material TEXT NOT NULL
);
