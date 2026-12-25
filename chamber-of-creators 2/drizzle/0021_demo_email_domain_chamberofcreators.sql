UPDATE creators SET contact_email = replace(contact_email, '@demo.chamber.in', '@demo.chamberofcreators.in') WHERE contact_email LIKE '%@demo.chamber.in';
--> statement-breakpoint
UPDATE businesses SET contact_email = replace(contact_email, '@demo.chamber.in', '@demo.chamberofcreators.in') WHERE contact_email LIKE '%@demo.chamber.in';
