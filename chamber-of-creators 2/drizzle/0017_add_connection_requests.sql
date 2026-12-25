CREATE TABLE connections (
  actor TEXT NOT NULL,
  target_name TEXT NOT NULL,
  target_kind TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX connections_actor_target_unique ON connections (actor, target_name);
