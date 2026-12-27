-- Repos en los que alguien ha instalado la GitHub App (ADR 0034). Solo sirven para que su dueño
-- elija de una lista en el editor: nunca salen hacia un visitante. Se borran al desinstalar la App,
-- al quitarle el repo y al borrar la cuenta.
CREATE TABLE github_repos (
  repo_id INTEGER PRIMARY KEY CHECK (repo_id > 0),
  github_user_id INTEGER NOT NULL REFERENCES accounts (github_user_id) ON DELETE CASCADE,
  installation_id INTEGER NOT NULL CHECK (installation_id > 0),
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 100),
  private INTEGER NOT NULL CHECK (private IN (0, 1))
) STRICT;

CREATE INDEX github_repos_by_owner ON github_repos (github_user_id, name);
CREATE INDEX github_repos_by_installation ON github_repos (installation_id);
