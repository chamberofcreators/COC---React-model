CREATE TABLE saved_items (
  actor TEXT NOT NULL,
  kind TEXT NOT NULL,
  ref_id INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX saved_items_actor_kind_ref_unique ON saved_items (actor, kind, ref_id);
