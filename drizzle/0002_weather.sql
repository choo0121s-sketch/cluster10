CREATE TABLE IF NOT EXISTS cluster_weather (region TEXT NOT NULL, date TEXT NOT NULL, data TEXT NOT NULL, fetched_at TEXT NOT NULL, PRIMARY KEY(region,date));
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS cluster_cache (key TEXT PRIMARY KEY NOT NULL, data TEXT NOT NULL, fetched_at TEXT NOT NULL);
