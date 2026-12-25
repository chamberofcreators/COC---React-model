DROP TABLE entries;
--> statement-breakpoint
DROP TABLE entry_details;
--> statement-breakpoint
CREATE TABLE creators (id INTEGER PRIMARY KEY AUTOINCREMENT, chamber_id TEXT NOT NULL, name TEXT NOT NULL, handle TEXT NOT NULL, city TEXT NOT NULL, category TEXT NOT NULL, language TEXT NOT NULL, bio TEXT NOT NULL, followers INTEGER NOT NULL, reach_7d INTEGER NOT NULL, engagement REAL NOT NULL, organic_score INTEGER NOT NULL, reel_price INTEGER NOT NULL, story_price INTEGER NOT NULL, barter INTEGER NOT NULL, travel_km INTEGER NOT NULL, availability TEXT NOT NULL, available INTEGER NOT NULL, rating REAL NOT NULL, collabs INTEGER NOT NULL, response_hrs REAL NOT NULL, audience_city TEXT NOT NULL, audience_city_pct INTEGER NOT NULL, audience_lang_pct INTEGER NOT NULL, age_split TEXT NOT NULL, portfolio TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE businesses (id INTEGER PRIMARY KEY AUTOINCREMENT, chamber_id TEXT NOT NULL, name TEXT NOT NULL, city TEXT NOT NULL, category TEXT NOT NULL, language TEXT NOT NULL, bio TEXT NOT NULL, rating REAL NOT NULL, collabs INTEGER NOT NULL, budget_range TEXT NOT NULL, response_hrs REAL NOT NULL);
--> statement-breakpoint
CREATE TABLE briefs (id INTEGER PRIMARY KEY AUTOINCREMENT, business_name TEXT NOT NULL, title TEXT NOT NULL, city TEXT NOT NULL, category TEXT NOT NULL, language TEXT NOT NULL, budget INTEGER NOT NULL, deadline TEXT NOT NULL, slots INTEGER NOT NULL, description TEXT NOT NULL, created_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE deals (id INTEGER PRIMARY KEY AUTOINCREMENT, creator_name TEXT NOT NULL, business_name TEXT NOT NULL, title TEXT NOT NULL, amount INTEGER NOT NULL, status TEXT NOT NULL, deadline TEXT NOT NULL, deliverables TEXT NOT NULL, usage_rights TEXT NOT NULL, revisions INTEGER NOT NULL, payment_date TEXT NOT NULL, escrow INTEGER NOT NULL, created_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE shortlist (creator_id INTEGER PRIMARY KEY);
--> statement-breakpoint
CREATE TABLE applications (brief_id INTEGER PRIMARY KEY);
--> statement-breakpoint
CREATE TABLE interests (business_id INTEGER PRIMARY KEY);
--> statement-breakpoint
CREATE TABLE profile (id INTEGER PRIMARY KEY, role TEXT NOT NULL, name TEXT NOT NULL, chamber_id TEXT NOT NULL, city TEXT NOT NULL, category TEXT NOT NULL, language TEXT NOT NULL, tagline TEXT NOT NULL, template INTEGER NOT NULL, show_rate INTEGER NOT NULL, show_score INTEGER NOT NULL);
