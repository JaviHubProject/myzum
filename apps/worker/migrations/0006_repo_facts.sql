-- De los repos conectados, lo que su dueño puede querer contar: descripción, lenguajes y web (ADR 0042).
-- Como el resto de la fila, solo lo ve él en el editor y se borra al desconectar el repo o la cuenta.
ALTER TABLE github_repos ADD COLUMN facts TEXT CHECK (length(facts) <= 4000);
