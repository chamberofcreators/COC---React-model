ALTER TABLE creators ADD COLUMN contact_phone TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE creators ADD COLUMN contact_email TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE businesses ADD COLUMN contact_phone TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE businesses ADD COLUMN contact_email TEXT NOT NULL DEFAULT '';
