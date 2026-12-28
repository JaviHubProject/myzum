-- Lo que enseñan los repos públicos de alguien, leído al entrar (ADR 0040). Es una copia de un día para
-- cuando GitHub no contesta: solo la ve su dueño, en el editor, y se borra con la cuenta.
CREATE TABLE public_repos (
  account_id TEXT PRIMARY KEY REFERENCES accounts (id) ON DELETE CASCADE,
  repos TEXT NOT NULL CHECK (length(repos) <= 200000),
  read_at INTEGER NOT NULL
) STRICT;
