CREATE TABLE visitor_queries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  contact TEXT NOT NULL,
  role TEXT NOT NULL,
  question TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
