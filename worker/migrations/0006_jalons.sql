-- Profondeur historique : chronologie des grands dossiers, précédents d'un sujet.

-- Jalons d'un grand dossier (identifiant de FRONTS dans shared/src/catalogue.ts, ex. « f-ukraine »).
-- date : AAAA, AAAA-MM ou AAAA-MM-JJ (la précision connue, pas plus).
-- origine : veille (repéré à la collecte, rattaché à un sujet), modele (proposé de mémoire par
-- Gemini, sans accès au web), moh (saisi à la main).
-- a_verifier : 1 tant que MOH n'a pas validé une proposition de mémoire.
CREATE TABLE jalons (
  id TEXT PRIMARY KEY,
  front TEXT NOT NULL,
  date TEXT NOT NULL,
  texte TEXT NOT NULL,
  portee TEXT NOT NULL DEFAULT '',
  origine TEXT NOT NULL,
  a_verifier INTEGER NOT NULL DEFAULT 0,
  sujet_id TEXT,
  cree_le TEXT NOT NULL,
  maj_le TEXT NOT NULL
);
CREATE INDEX jalons_par_front ON jalons (front, date DESC);

-- « Ça rappelle… » : précédents historiques d'un sujet, mis en cache (quota Gemini).
CREATE TABLE precedents (
  sujet_id TEXT PRIMARY KEY,
  contenu TEXT NOT NULL,
  modele TEXT NOT NULL,
  cree_le TEXT NOT NULL
);

-- Petites valeurs de fonctionnement (ex. date du dernier passage des jalons).
CREATE TABLE meta (
  cle TEXT PRIMARY KEY,
  valeur TEXT NOT NULL
);
