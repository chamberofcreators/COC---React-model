ALTER TABLE applications ADD COLUMN applicant_name TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE applications ADD COLUMN applicant_handle TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE applications ADD COLUMN craft TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE applications ADD COLUMN city TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE applications ADD COLUMN language TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE applications ADD COLUMN score INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE applications ADD COLUMN status TEXT NOT NULL DEFAULT 'applied';
--> statement-breakpoint
ALTER TABLE applications ADD COLUMN created_at INTEGER NOT NULL DEFAULT 0;
