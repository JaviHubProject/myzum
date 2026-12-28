-- Llaves con las que un equipo de agentes cuenta qué hace (ADR 0045). Solo su SHA-256: un volcado de la
-- base no sirve para hacerse pasar por nadie. Se borran con la página.
CREATE TABLE crew_keys (
  hash TEXT PRIMARY KEY CHECK (length(hash) = 64 AND hash NOT GLOB '*[^0-9a-f]*'),
  id TEXT NOT NULL UNIQUE,
  page_id TEXT NOT NULL REFERENCES pages (id) ON DELETE CASCADE,
  project_id TEXT NOT NULL CHECK (length(project_id) BETWEEN 1 AND 40),
  created_at INTEGER NOT NULL
) STRICT;

CREATE INDEX crew_keys_by_page ON crew_keys (page_id, created_at);
