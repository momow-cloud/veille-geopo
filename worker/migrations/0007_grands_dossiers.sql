-- Page d'un grand dossier : grands moments et fiche « L'essentiel ».

-- Un jalon « majeur » est un grand moment du dossier (5 à 10 par dossier), montré en tête de page.
ALTER TABLE jalons ADD COLUMN majeur INTEGER NOT NULL DEFAULT 0;

-- « L'essentiel » d'un grand dossier : fiche de situation écrite par Gemini, mise en cache (quota).
CREATE TABLE essentiels (
  front TEXT PRIMARY KEY,
  contenu TEXT NOT NULL,
  modele TEXT NOT NULL,
  nb_articles INTEGER NOT NULL DEFAULT 0,
  cree_le TEXT NOT NULL
);
