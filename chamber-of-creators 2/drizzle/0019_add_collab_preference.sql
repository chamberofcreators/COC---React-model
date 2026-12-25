ALTER TABLE creators ADD COLUMN collab_pref TEXT NOT NULL DEFAULT 'paid-barter';
--> statement-breakpoint
UPDATE creators SET collab_pref = CASE WHEN barter = 1 THEN 'paid-barter' ELSE 'paid-only' END;
--> statement-breakpoint
UPDATE creators SET collab_pref = 'barter-only' WHERE chamber_id IN (
  SELECT chamber_id FROM creators WHERE barter = 1 ORDER BY id LIMIT 4
);
--> statement-breakpoint
ALTER TABLE profile ADD COLUMN collab_pref TEXT NOT NULL DEFAULT 'paid-barter';
