-- Índice global de Myzum en D1 (ADR 0001). Solo lo imprescindible para resolver
-- cuentas y páginas; las sesiones, los enlaces compartidos y las instalaciones llegan
-- en su hito. Nada de emails, IPs ni user-agents (regla 9): lo vigila un test canario.

-- Cuenta del dueño. `id` es aleatorio (128 bits, hex): no revela fecha ni orden.
CREATE TABLE accounts (
  id TEXT PRIMARY KEY CHECK (length(id) = 32 AND id NOT GLOB '*[^0-9a-f]*'),
  -- Id numérico de GitHub: estable aunque el usuario cambie de login.
  github_user_id INTEGER NOT NULL UNIQUE CHECK (github_user_id > 0),
  github_login TEXT NOT NULL CHECK (length(github_login) BETWEEN 1 AND 39),
  created_at INTEGER NOT NULL
) STRICT;

-- Una página por cuenta en el MVP. `id` direcciona el Durable Object de la página.
CREATE TABLE pages (
  id TEXT PRIMARY KEY CHECK (length(id) = 32 AND id NOT GLOB '*[^0-9a-f]*'),
  account_id TEXT NOT NULL UNIQUE REFERENCES accounts (id) ON DELETE CASCADE,
  -- Formato también validado en la aplicación (pageSlug, con la lista de reservados).
  slug TEXT NOT NULL UNIQUE CHECK (
    length(slug) BETWEEN 3 AND 32
    AND slug NOT GLOB '*[^a-z0-9-]*'
    AND slug NOT GLOB '-*'
    AND slug NOT GLOB '*-'
    AND slug NOT GLOB '*--*'
  ),
  created_at INTEGER NOT NULL
) STRICT;
