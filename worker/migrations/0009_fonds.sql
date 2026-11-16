-- « Le fond » d'un grand dossier : acteurs, enjeux, N.B. historiques, écrit par Gemini à la
-- demande et mis en cache (quota). Même forme que « L'essentiel », refait plus rarement.
CREATE TABLE fonds (
  front TEXT PRIMARY KEY,
  contenu TEXT NOT NULL,
  modele TEXT NOT NULL,
  nb_articles INTEGER NOT NULL DEFAULT 0,
  cree_le TEXT NOT NULL
);
