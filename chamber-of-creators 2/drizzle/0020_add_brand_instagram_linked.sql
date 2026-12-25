ALTER TABLE businesses ADD COLUMN ig_linked INTEGER NOT NULL DEFAULT 1;
--> statement-breakpoint
UPDATE businesses SET ig_linked = 0 WHERE id % 3 = 0;
