ALTER TABLE community_posts ADD COLUMN tip_date TEXT;
--> statement-breakpoint
ALTER TABLE community_posts ADD COLUMN tool_id TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
CREATE UNIQUE INDEX community_posts_tip_date_unique ON community_posts (tip_date) WHERE tip_date IS NOT NULL;
--> statement-breakpoint
CREATE TABLE post_saves (
  post_id INTEGER NOT NULL,
  actor TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX post_saves_post_actor_unique ON post_saves (post_id, actor);
