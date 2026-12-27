-- Explorar ciudades y moderar (ADR 0037). Una página sale en Explorar solo si su dueño lo pide; el
-- nombre y el título son los que él mismo ha puesto en ella, copiados al guardar.
ALTER TABLE pages ADD COLUMN listed INTEGER NOT NULL DEFAULT 0 CHECK (listed IN (0, 1));
ALTER TABLE pages ADD COLUMN name TEXT NOT NULL DEFAULT '' CHECK (length(name) <= 60);
ALTER TABLE pages ADD COLUMN title TEXT NOT NULL DEFAULT '' CHECK (length(title) <= 80);
-- Cuándo la retiró quien opera esta instancia, o NULL.
ALTER TABLE pages ADD COLUMN blocked_at INTEGER;

CREATE INDEX pages_to_explore ON pages (created_at DESC) WHERE listed = 1 AND blocked_at IS NULL;

-- Denuncias: cuántas, de qué tipo y qué día. De quien denuncia no se guarda nada (regla 9).
CREATE TABLE reports (
  page_id TEXT NOT NULL REFERENCES pages (id) ON DELETE CASCADE,
  reason TEXT NOT NULL CHECK (reason IN ('impersonation', 'personal', 'offensive', 'illegal', 'spam')),
  day INTEGER NOT NULL,
  count INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (page_id, reason, day)
) STRICT, WITHOUT ROWID;

CREATE INDEX reports_by_day ON reports (day);
