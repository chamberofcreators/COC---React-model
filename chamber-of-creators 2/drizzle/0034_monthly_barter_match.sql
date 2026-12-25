ALTER TABLE deals ADD COLUMN is_barter INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
CREATE TABLE barter_matches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor TEXT NOT NULL,
  month_key TEXT NOT NULL,
  counterpart_kind TEXT NOT NULL,
  counterpart_id INTEGER NOT NULL,
  counterpart_name TEXT NOT NULL,
  status TEXT NOT NULL,
  deal_id INTEGER,
  match_score INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
