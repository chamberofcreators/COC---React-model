-- Demo example city moves Ballari -> Bengaluru (2026-12-22 request).
-- Creators/businesses tables hold only the seeded demo dataset, so they are
-- updated wholesale; briefs/deals/posts/notifications are targeted at the
-- known seeded demo rows so user-created content is untouched. Profile and
-- pilot-reservation cities follow the pilot to Bengaluru.
UPDATE creators SET
  city = REPLACE(city, 'Ballari', 'Bengaluru'),
  audience_city = REPLACE(audience_city, 'Ballari', 'Bengaluru'),
  handle = REPLACE(REPLACE(handle, '.ballari', '.blr'), 'ballari', 'blr'),
  bio = REPLACE(bio, 'Ballari', 'Bengaluru'),
  portfolio = REPLACE(REPLACE(REPLACE(REPLACE(portfolio,
    'Ballari''s oldest dosa camp', 'Malleshwaram''s oldest dosa camp'),
    'Ballari bus stand chronicles', 'Majestic bus stand chronicles'),
    'Ballari to Hospete mileage test', 'Bengaluru to Mysuru mileage test'),
    'Ballari stadium tour', 'Chinnaswamy stadium tour');
--> statement-breakpoint
UPDATE creators SET portfolio = REPLACE(portfolio, 'Ballari café launch cut', 'Indiranagar café launch cut');
--> statement-breakpoint
UPDATE creators SET handle = '@manju.grows.blr',
  bio = 'Terrace farming, seeds and urban-gardening explainers for Bengaluru growers.',
  reel_price = 2500, story_price = 750
  WHERE chamber_id = 'CR-389520';
--> statement-breakpoint
UPDATE creators SET
  bio = 'Bengaluru food walks — Indiranagar dosa joints, Koramangala chaat corners and the cafés nobody posts about.',
  reel_price = 3500, story_price = 1000
  WHERE chamber_id = 'CR-482910';
--> statement-breakpoint
UPDATE creators SET
  bio = 'Bengaluru slang comedy and everyday metro life — autos, PGs and Silk Board traffic, 60 seconds at a time.'
  WHERE chamber_id = 'CR-118764';
--> statement-breakpoint
UPDATE creators SET
  bio = 'Used cars, bike servicing and honest garage advice from Peenya, Bengaluru.',
  reel_price = 4000, story_price = 1200
  WHERE chamber_id = 'CR-274608';
--> statement-breakpoint
UPDATE creators SET
  bio = 'Local cricket, turf reviews and match-day vlogs from HSR Layout, Bengaluru.',
  reel_price = 4500, story_price = 1300
  WHERE chamber_id = 'CR-135479';
--> statement-breakpoint
UPDATE businesses SET
  city = REPLACE(city, 'Ballari', 'Bengaluru'),
  bio = REPLACE(bio, 'Ballari', 'Bengaluru');
--> statement-breakpoint
UPDATE businesses SET
  bio = 'Specialty coffee and all-day breakfast in Indiranagar, Bengaluru. Weekend footfall is our whole game.',
  budget_range = '₹2,500–₹4,500 / reel'
  WHERE chamber_id = 'BR-715304';
--> statement-breakpoint
UPDATE businesses SET
  bio = 'Bridal silks and festive sarees, three generations in Malleshwaram, Bengaluru.',
  budget_range = '₹3,500–₹6,000 / reel'
  WHERE chamber_id = 'BR-129475';
--> statement-breakpoint
UPDATE businesses SET
  bio = 'Multi-brand car service and certified used cars in Peenya, Bengaluru.',
  budget_range = '₹3,500–₹5,000 / reel'
  WHERE chamber_id = 'BR-452806';
--> statement-breakpoint
UPDATE businesses SET
  bio = 'Local-first marketplace for Bengaluru makers and home brands, from Jayanagar to Hebbal.',
  budget_range = '₹2,500–₹4,500 / reel'
  WHERE chamber_id = 'BR-561429';
--> statement-breakpoint
UPDATE briefs SET city = 'Bengaluru', budget = 3500,
  description = REPLACE(description, 'Shoot our new weekend breakfast menu Saturday morning.',
    'Shoot our new weekend breakfast menu at our Indiranagar café, Saturday morning.')
  WHERE business_name = 'Café Aroma' AND title = 'Weekend breakfast reel — 3 food creators';
--> statement-breakpoint
UPDATE deals SET amount = 3500
  WHERE creator_name = 'Ananya Kulkarni' AND business_name = 'Café Aroma'
    AND title = 'Weekend breakfast launch reel';
--> statement-breakpoint
UPDATE community_posts SET
  author_name = 'Café Aroma, Indiranagar', author_handle = 'cafearoma.blr',
  body = REPLACE(body, 'our Ballari café', 'our Indiranagar café'),
  budget = '₹3,500 + meal / creator'
  WHERE author_handle = 'cafearoma.ballari';
--> statement-breakpoint
UPDATE community_posts SET author_handle = 'divya.eats.blr'
  WHERE author_handle = 'divya.eats.ballari';
--> statement-breakpoint
UPDATE community_posts SET
  body = REPLACE(body, 'across Ballari and Bengaluru', 'across Indiranagar and Koramangala')
  WHERE author_handle = 'rohan.frames';
--> statement-breakpoint
UPDATE post_replies SET
  author_handle = REPLACE(author_handle, '.ballari', '.blr'),
  body = REPLACE(body, '61% Ballari audience', '61% Bengaluru audience')
  WHERE author_handle IN ('divya.eats.ballari', 'cafearoma.ballari');
--> statement-breakpoint
UPDATE notifications SET
  title = 'New brief match in Bengaluru',
  body = 'Café Aroma, Indiranagar is hiring 3 Kannada food creators for a weekend launch — ₹3,500 + meal per creator.'
  WHERE title = 'New brief match in Ballari';
--> statement-breakpoint
UPDATE profile SET city = 'Bengaluru' WHERE city = 'Ballari';
--> statement-breakpoint
UPDATE profile SET settings = REPLACE(settings, 'Ballari', 'Bengaluru')
  WHERE settings LIKE '%Ballari%';
--> statement-breakpoint
UPDATE pilot_reservations SET city = 'Bengaluru' WHERE city = 'Ballari';
