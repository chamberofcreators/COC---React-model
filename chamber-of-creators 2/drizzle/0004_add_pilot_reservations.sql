CREATE TABLE pilot_reservations (
  id integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  name text NOT NULL,
  phone text NOT NULL,
  role text NOT NULL,
  city text NOT NULL,
  created_at integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX pilot_reservations_phone_unique ON pilot_reservations (phone);
