CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  day TEXT NOT NULL,
  install_id TEXT NOT NULL,
  version TEXT NOT NULL,
  command TEXT NOT NULL,
  status TEXT NOT NULL,
  modules TEXT NOT NULL,
  node INTEGER NOT NULL,
  platform TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS events_day ON events (day);

CREATE TABLE IF NOT EXISTS monthly_aggregates (
  month TEXT NOT NULL,
  dimension TEXT NOT NULL,
  value TEXT NOT NULL,
  installs INTEGER NOT NULL,
  events INTEGER NOT NULL,
  PRIMARY KEY (month, dimension, value)
);
