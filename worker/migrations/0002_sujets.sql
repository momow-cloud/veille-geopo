-- Sujets : un même événement couvert par plusieurs articles (plusieurs sources ou des suites).
-- Le regroupement est calculé par le collecteur (GitHub Actions), pas par le Worker.

CREATE TABLE sujets (
  id TEXT PRIMARY KEY,          -- identifiant de l'article qui a fondé le sujet
  titre TEXT,                   -- titre court rédigé par Gemini ; NULL = titre du dernier article
  maj_le TEXT NOT NULL
);

ALTER TABLE articles ADD COLUMN sujet_id TEXT;
-- Ce que l'article apporte de neuf par rapport aux précédents du même sujet.
-- apport_le NULL : pas encore évalué (ou article fondateur). apport NULL et apport_le renseigné : rien de neuf.
ALTER TABLE articles ADD COLUMN apport TEXT;
ALTER TABLE articles ADD COLUMN apport_le TEXT;

CREATE INDEX articles_par_sujet ON articles (sujet_id, publie_le) WHERE sujet_id IS NOT NULL;
