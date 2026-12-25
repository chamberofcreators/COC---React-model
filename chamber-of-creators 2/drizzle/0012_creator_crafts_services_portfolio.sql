ALTER TABLE creators ADD COLUMN craft TEXT NOT NULL DEFAULT 'Social / Reels';
--> statement-breakpoint
ALTER TABLE creators ADD COLUMN services TEXT NOT NULL DEFAULT '[]';
--> statement-breakpoint
ALTER TABLE creators ADD COLUMN area TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE creators ADD COLUMN tools TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE creators ADD COLUMN service_rates TEXT NOT NULL DEFAULT '[]';
--> statement-breakpoint
ALTER TABLE creators ADD COLUMN verified_kind TEXT NOT NULL DEFAULT 'instagram';
--> statement-breakpoint
ALTER TABLE businesses ADD COLUMN area TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE briefs ADD COLUMN craft TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE briefs ADD COLUMN area TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE deals ADD COLUMN handover TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE deals ADD COLUMN raw_files TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE profile ADD COLUMN craft TEXT NOT NULL DEFAULT 'Social / Reels';
--> statement-breakpoint
ALTER TABLE profile ADD COLUMN services TEXT NOT NULL DEFAULT '[]';
--> statement-breakpoint
ALTER TABLE profile ADD COLUMN area TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE profile ADD COLUMN tools TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE profile ADD COLUMN service_rates TEXT NOT NULL DEFAULT '[]';
--> statement-breakpoint
ALTER TABLE profile ADD COLUMN portfolio_samples TEXT NOT NULL DEFAULT '[]';
--> statement-breakpoint
UPDATE creators SET services = '["Reels","Stories","UGC"]' WHERE craft = 'Social / Reels';
--> statement-breakpoint
UPDATE creators SET area = 'Indiranagar' WHERE chamber_id IN ('CR-482910','CR-847205','CR-457918');
--> statement-breakpoint
UPDATE creators SET area = 'Electronic City' WHERE chamber_id = 'CR-204517';
--> statement-breakpoint
UPDATE creators SET area = 'HSR Layout' WHERE chamber_id IN ('CR-663092','CR-135479');
--> statement-breakpoint
UPDATE creators SET area = 'Whitefield' WHERE chamber_id = 'CR-243691';
--> statement-breakpoint
UPDATE creators SET area = 'JP Nagar' WHERE chamber_id = 'CR-147963';
--> statement-breakpoint
UPDATE businesses SET area = 'Indiranagar' WHERE chamber_id IN ('BR-715304','BR-186593');
--> statement-breakpoint
UPDATE businesses SET area = 'Malleshwaram' WHERE chamber_id = 'BR-129475';
--> statement-breakpoint
UPDATE businesses SET area = 'Electronic City' WHERE chamber_id = 'BR-367982';
--> statement-breakpoint
UPDATE businesses SET area = 'Jayanagar' WHERE chamber_id = 'BR-561429';
--> statement-breakpoint
UPDATE briefs SET craft = 'Social / Reels', area = 'Indiranagar' WHERE business_name = 'Café Aroma' AND title = 'Weekend breakfast reel — 3 food creators';
