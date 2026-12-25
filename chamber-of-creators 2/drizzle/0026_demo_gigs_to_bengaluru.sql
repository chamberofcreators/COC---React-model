-- Demo gigs are Bengaluru-only (2026-12-23 fix). Targeted at the three
-- seeded demo briefs so user-posted gigs keep their own city.
UPDATE briefs SET city = 'Bengaluru'
  WHERE (business_name = 'Tungabhadra Stays' AND title = 'Hampi weekend stay — travel creators')
     OR (business_name = 'Namma Weaves Studio' AND title = 'Sankranti saree collection launch')
     OR (business_name = 'ByteKart Electronics' AND title = 'Budget phone launch — honest reviews');
