ALTER TABLE profile ADD COLUMN email text;
--> statement-breakpoint
ALTER TABLE profile ADD COLUMN phone text;
--> statement-breakpoint
ALTER TABLE profile ADD COLUMN password_hash text;
--> statement-breakpoint
ALTER TABLE profile ADD COLUMN password_salt text;
--> statement-breakpoint
ALTER TABLE profile ADD COLUMN plan text NOT NULL DEFAULT 'Starter Free';
--> statement-breakpoint
ALTER TABLE profile ADD COLUMN plan_cycle text;
--> statement-breakpoint
ALTER TABLE profile ADD COLUMN credits_used integer NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE profile ADD COLUMN settings text NOT NULL DEFAULT '{}';
--> statement-breakpoint
ALTER TABLE profile ADD COLUMN billing_history text NOT NULL DEFAULT '[]';
--> statement-breakpoint
ALTER TABLE briefs ADD COLUMN featured integer NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE deals ADD COLUMN creator_rating real;
--> statement-breakpoint
ALTER TABLE deals ADD COLUMN brand_rating real;
