CREATE TABLE IF NOT EXISTS cluster_labor_budgets (id TEXT PRIMARY KEY NOT NULL, code TEXT NOT NULL, month TEXT NOT NULL, seq INTEGER NOT NULL, budget REAL NOT NULL, rate REAL NOT NULL, kind TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, created_by TEXT NOT NULL);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS cluster_labor_budgets_month ON cluster_labor_budgets(month,code,seq);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS cluster_labor_plans (id TEXT PRIMARY KEY NOT NULL, code TEXT NOT NULL, month TEXT NOT NULL, seq INTEGER NOT NULL DEFAULT 0, kind TEXT NOT NULL, status TEXT NOT NULL, base_id TEXT NOT NULL DEFAULT '', effective_from TEXT NOT NULL DEFAULT '', data TEXT NOT NULL, meta TEXT NOT NULL, created_at TEXT NOT NULL, created_by TEXT NOT NULL, decided_at TEXT NOT NULL DEFAULT '', decided_by TEXT NOT NULL DEFAULT '');
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS cluster_labor_plans_seq ON cluster_labor_plans(code,month,seq) WHERE status='approved';
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS cluster_labor_plans_pending ON cluster_labor_plans(code,month) WHERE status='pending';
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS cluster_labor_plans_month ON cluster_labor_plans(month,code);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS cluster_labor_checks (code TEXT NOT NULL, date TEXT NOT NULL, month TEXT NOT NULL, data TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY(code,date));
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS cluster_labor_checks_month ON cluster_labor_checks(month,code);
