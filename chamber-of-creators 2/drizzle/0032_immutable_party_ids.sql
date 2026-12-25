ALTER TABLE briefs ADD COLUMN owner_actor TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE deals ADD COLUMN creator_actor TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE deals ADD COLUMN business_actor TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
UPDATE briefs SET owner_actor = 'demo' WHERE (business_name, title) IN (
  ('Café Aroma', 'Weekend breakfast reel — 3 food creators'),
  ('CoreFit Arena', 'January memberships — fitness creators'),
  ('Tungabhadra Stays', 'Weekend stay — travel creators'),
  ('Namma Weaves Studio', 'Sankranti saree collection launch'),
  ('ByteKart Electronics', 'Budget phone launch — honest reviews'),
  ('Spice Route Kitchen', 'Winter menu tasting — food creators'),
  ('Café Aroma', 'New menu + logo refresh — designer wanted'),
  ('Spice Route Kitchen', 'Product & menu shoot — photographer'),
  ('Bliss Weddings Bengaluru', 'Wedding film — videographer for January dates'),
  ('CoreFit Arena', 'Reel-editing pack — 12 reels a month'),
  ('Namde Market', 'Hand-painted mural for our Jayanagar store'),
  ('Spice Route Kitchen', '15-second jingle for our winter menu reel')
);
--> statement-breakpoint
UPDATE briefs SET owner_actor = (SELECT substr(chamber_id, 4) FROM profile WHERE id = 1)
  WHERE owner_actor = '' AND EXISTS (SELECT 1 FROM profile WHERE id = 1 AND profile.name = briefs.business_name);
--> statement-breakpoint
UPDATE deals SET creator_actor = 'demo', business_actor = 'demo' WHERE is_demo = 1;
--> statement-breakpoint
UPDATE deals SET business_actor = (SELECT substr(chamber_id, 4) FROM profile WHERE id = 1)
  WHERE is_demo = 0 AND business_actor = '' AND EXISTS (SELECT 1 FROM profile WHERE id = 1 AND profile.name = deals.business_name);
--> statement-breakpoint
UPDATE deals SET creator_actor = (SELECT substr(chamber_id, 4) FROM profile WHERE id = 1)
  WHERE is_demo = 0 AND creator_actor = '' AND EXISTS (SELECT 1 FROM profile WHERE id = 1 AND profile.name = deals.creator_name);
