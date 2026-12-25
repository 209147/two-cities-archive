CREATE TABLE IF NOT EXISTS character_traits (
  character_id TEXT PRIMARY KEY REFERENCES characters(id) ON DELETE CASCADE,
  appearance TEXT NOT NULL DEFAULT '',
  personality TEXT NOT NULL DEFAULT ''
);
