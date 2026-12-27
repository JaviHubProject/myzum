-- Explorar ciudades y moderar (ADR 0037). Una página sale en Explorar solo si su dueño lo pide; el
-- nombre y el título son los que él mismo ha puesto en ella, copiados al guardar.
ALTER TABLE pages ADD COLUMN listed INTEGER NOT NULL DEFAULT 0 CHECK (listed IN (0, 1));
ALTER TABLE pages ADD COLUMN name TEXT NOT NULL DEFAULT '' CHECK (length(name) <= 60);
ALTER TABLE pages ADD COLUMN title TEXT NOT NULL DEFAULT '' CHECK (length(title) <= 80);
-- Cuándo la retiró quien opera esta instancia, o NULL.
ALTER TABLE pages ADD COLUMN blocked_at INTEGER;
-- Con qué guardado se copiaron: uno viejo que llega tarde no pisa a otro más nuevo.
ALTER TABLE pages ADD COLUMN described INTEGER NOT NULL DEFAULT 0;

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

-- Direcciones que alguien ha dejado: nadie más las coge durante un tiempo, para que los enlaces ya
-- repartidos no acaben en la ciudad de otra persona. Quien la dejó sí puede volver a ella.
CREATE TABLE held_slugs (
  slug TEXT PRIMARY KEY,
  account_id TEXT REFERENCES accounts (id) ON DELETE SET NULL,
  -- Para devolvérsela a quien la dejó, también si borró la cuenta: un resumen, no su número de GitHub.
  -- NULL: a nadie.
  owner TEXT,
  until INTEGER NOT NULL
) STRICT;

CREATE INDEX held_slugs_by_account ON held_slugs (account_id, until);
CREATE INDEX held_slugs_by_end ON held_slugs (until);

-- Quien borra su cuenta con la página retirada no puede empezar de cero para volver a publicarla.
CREATE TABLE bans (
  github_user_id INTEGER PRIMARY KEY CHECK (github_user_id > 0),
  until INTEGER NOT NULL
) STRICT;

-- Qué se ha moderado, quién y cuándo. La página, por su id, que no dice de quién es.
CREATE TABLE moderation (
  at INTEGER NOT NULL,
  by_github_id INTEGER NOT NULL,
  page_id TEXT NOT NULL,
  blocked INTEGER NOT NULL CHECK (blocked IN (0, 1))
) STRICT;

CREATE INDEX moderation_by_date ON moderation (at);
