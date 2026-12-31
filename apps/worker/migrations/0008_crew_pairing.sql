-- Conectar la IA de un edificio sin copiar huellas, y que proponga su oficina (ADR 0052).

-- Con qué IA se trabaja. Las de antes eran todas de Claude Code.
ALTER TABLE crew_keys ADD COLUMN ai TEXT NOT NULL DEFAULT 'claude';

-- Códigos de un solo uso y corta vida. Solo su SHA-256, y uno por edificio.
CREATE TABLE crew_codes (
  hash TEXT PRIMARY KEY CHECK (length(hash) = 64 AND hash NOT GLOB '*[^0-9a-f]*'),
  page_id TEXT NOT NULL REFERENCES pages (id) ON DELETE CASCADE,
  project_id TEXT NOT NULL CHECK (length(project_id) BETWEEN 1 AND 40),
  ai TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  UNIQUE (page_id, project_id)
) STRICT;

CREATE INDEX crew_codes_by_end ON crew_codes (expires_at);

-- Lo que ha propuesto la IA, hasta que su dueño lo ve en el editor. Una propuesta por edificio.
CREATE TABLE crew_plans (
  page_id TEXT NOT NULL REFERENCES pages (id) ON DELETE CASCADE,
  project_id TEXT NOT NULL CHECK (length(project_id) BETWEEN 1 AND 40),
  plan TEXT NOT NULL CHECK (length(plan) <= 16384),
  created_at INTEGER NOT NULL,
  PRIMARY KEY (page_id, project_id)
) STRICT;
