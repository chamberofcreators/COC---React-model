UPDATE creators SET bio = REPLACE(REPLACE(REPLACE(REPLACE(bio, 'Local brands', 'Brands'), 'local brands', 'brands'), 'Local brand', 'Brand'), 'local brand', 'brand') WHERE bio LIKE '%local brand%' OR bio LIKE '%Local brand%';
--> statement-breakpoint
UPDATE businesses SET bio = REPLACE(REPLACE(REPLACE(REPLACE(bio, 'Local brands', 'Brands'), 'local brands', 'brands'), 'Local brand', 'Brand'), 'local brand', 'brand') WHERE bio LIKE '%local brand%' OR bio LIKE '%Local brand%';
--> statement-breakpoint
UPDATE briefs SET description = REPLACE(REPLACE(REPLACE(REPLACE(description, 'Local brands', 'Brands'), 'local brands', 'brands'), 'Local brand', 'Brand'), 'local brand', 'brand') WHERE description LIKE '%local brand%' OR description LIKE '%Local brand%';
--> statement-breakpoint
UPDATE community_posts SET body = REPLACE(REPLACE(REPLACE(REPLACE(body, 'Local brands', 'Brands'), 'local brands', 'brands'), 'Local brand', 'Brand'), 'local brand', 'brand') WHERE body LIKE '%local brand%' OR body LIKE '%Local brand%';
