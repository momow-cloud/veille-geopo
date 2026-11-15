-- Traductions en français faites à la demande (titre et extrait seulement, jamais le texte intégral).
-- Mises en cache pour ne payer qu'une fois le quota Gemini.
CREATE TABLE traductions (
  article_id TEXT PRIMARY KEY,
  titre TEXT NOT NULL,
  resume TEXT NOT NULL DEFAULT '',
  modele TEXT NOT NULL,
  cree_le TEXT NOT NULL
);
CREATE TRIGGER traductions_suppression AFTER DELETE ON articles BEGIN
  DELETE FROM traductions WHERE article_id = old.id;
END;
