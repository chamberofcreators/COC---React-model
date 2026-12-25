ALTER TABLE deals DROP COLUMN escrow;
--> statement-breakpoint
UPDATE community_posts SET body = 'Terms fixed upfront. Paid direct by UPI on handover.' WHERE body LIKE '%Protected payment%';
--> statement-breakpoint
UPDATE community_posts SET title = 'First deal? Take an advance', body = 'New client: 50% advance direct by UPI, balance on delivery. 0% commission.' WHERE title LIKE '%protected payment%';
--> statement-breakpoint
UPDATE notifications SET body = REPLACE(body, ' Decision in 48 hours if protected.', ' Support decision in 48 hours.') WHERE body LIKE '%if protected%';
