-- The relocated Bengaluru demo gig no longer describes a Hampi stay.
UPDATE briefs SET title = 'Weekend stay — travel creators', city = 'Bengaluru'
  WHERE business_name = 'Tungabhadra Stays'
    AND title = 'Hampi weekend stay — travel creators';
