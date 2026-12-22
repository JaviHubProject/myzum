-- Sesiones de los dueños (ADR 0028). Solo el SHA-256 del token: un volcado de la base no sirve
-- para entrar. Sin IP, user-agent ni nada que describa el equipo (regla 9).
CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY CHECK (length(token_hash) = 64 AND token_hash NOT GLOB '*[^0-9a-f]*'),
  account_id TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL CHECK (expires_at > created_at)
) STRICT;

CREATE INDEX sessions_by_account ON sessions (account_id, created_at);
-- Para tirar las caducadas de cualquier cuenta sin recorrer la tabla.
CREATE INDEX sessions_by_expiry ON sessions (expires_at);
