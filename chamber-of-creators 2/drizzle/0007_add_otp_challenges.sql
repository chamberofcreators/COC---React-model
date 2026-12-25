CREATE TABLE otp_challenges (
  id integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  identifier text NOT NULL,
  purpose text NOT NULL,
  code_hash text NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  used integer NOT NULL DEFAULT 0,
  expires_at integer NOT NULL,
  created_at integer NOT NULL
);
