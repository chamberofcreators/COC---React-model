ALTER TABLE creators ADD COLUMN state TEXT NOT NULL DEFAULT 'Karnataka';
--> statement-breakpoint
ALTER TABLE businesses ADD COLUMN state TEXT NOT NULL DEFAULT 'Karnataka';
--> statement-breakpoint
ALTER TABLE briefs ADD COLUMN state TEXT NOT NULL DEFAULT 'Karnataka';
--> statement-breakpoint
ALTER TABLE profile ADD COLUMN state TEXT NOT NULL DEFAULT 'Karnataka';
--> statement-breakpoint
ALTER TABLE deals ADD COLUMN is_demo INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
UPDATE deals SET is_demo = 1 WHERE title IN ('Weekend breakfast launch reel','Sankranti saree styling reel','January memberships gym tour','Menu design + logo refresh','Winter menu product shoot');
--> statement-breakpoint
CREATE TABLE shortlist_new (creator_id INTEGER NOT NULL, actor TEXT NOT NULL DEFAULT '', PRIMARY KEY (actor, creator_id));
--> statement-breakpoint
INSERT INTO shortlist_new (creator_id, actor) SELECT creator_id, '' FROM shortlist;
--> statement-breakpoint
DROP TABLE shortlist;
--> statement-breakpoint
ALTER TABLE shortlist_new RENAME TO shortlist;
--> statement-breakpoint
CREATE TABLE applications_new (brief_id INTEGER NOT NULL, actor TEXT NOT NULL DEFAULT '', PRIMARY KEY (actor, brief_id));
--> statement-breakpoint
INSERT INTO applications_new (brief_id, actor) SELECT brief_id, '' FROM applications;
--> statement-breakpoint
DROP TABLE applications;
--> statement-breakpoint
ALTER TABLE applications_new RENAME TO applications;
--> statement-breakpoint
CREATE TABLE interests_new (business_id INTEGER NOT NULL, actor TEXT NOT NULL DEFAULT '', PRIMARY KEY (actor, business_id));
--> statement-breakpoint
INSERT INTO interests_new (business_id, actor) SELECT business_id, '' FROM interests;
--> statement-breakpoint
DROP TABLE interests;
--> statement-breakpoint
ALTER TABLE interests_new RENAME TO interests;
--> statement-breakpoint
ALTER TABLE notifications ADD COLUMN actor TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
UPDATE notifications SET actor = 'demo' WHERE title IN ('New gig match','Milestone applauded','UPI advance received','AI runs reset');
--> statement-breakpoint
ALTER TABLE disputes ADD COLUMN actor TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE reports ADD COLUMN actor TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE profile ADD COLUMN creator_plan TEXT NOT NULL DEFAULT 'Free Creator Pack';
--> statement-breakpoint
ALTER TABLE profile ADD COLUMN brand_plan TEXT NOT NULL DEFAULT 'Free Brand Pack';
--> statement-breakpoint
ALTER TABLE profile ADD COLUMN creator_plan_cycle TEXT;
--> statement-breakpoint
ALTER TABLE profile ADD COLUMN brand_plan_cycle TEXT;
--> statement-breakpoint
ALTER TABLE profile ADD COLUMN creator_credits_used INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE profile ADD COLUMN brand_credits_used INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE profile ADD COLUMN brand_kit TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
UPDATE profile SET creator_plan = CASE WHEN plan IN ('Pro Lite','Pro','Pro Studio','Agency & Roster','Creator Pro Lite') THEN CASE plan WHEN 'Pro Studio' THEN 'Pro' WHEN 'Agency & Roster' THEN 'Pro' WHEN 'Creator Pro Lite' THEN 'Pro Lite' ELSE plan END ELSE 'Free Creator Pack' END, brand_plan = CASE WHEN plan IN ('Growth','Pro Brand','Local Growth') THEN CASE plan WHEN 'Local Growth' THEN 'Growth' ELSE plan END ELSE 'Free Brand Pack' END, creator_plan_cycle = CASE WHEN plan IN ('Pro Lite','Pro','Pro Studio','Agency & Roster','Creator Pro Lite') THEN plan_cycle ELSE NULL END, brand_plan_cycle = CASE WHEN plan IN ('Growth','Pro Brand','Local Growth') THEN plan_cycle ELSE NULL END, creator_credits_used = CASE WHEN role = 'CR' THEN credits_used ELSE 0 END, brand_credits_used = CASE WHEN role = 'BR' THEN credits_used ELSE 0 END;
