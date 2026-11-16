-- Avis utile / inutile sur les sorties de l'IA : de quoi régler les prompts sur des preuves.
-- Une ligne par version de sortie (cle). `contenu` en garde une copie : les fiches en cache
-- (L'essentiel, Le fond, précédents, semaine) sont écrasées quand on les refait.
CREATE TABLE avis (
  cle TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '',
  verdict INTEGER NOT NULL,
  motifs TEXT NOT NULL DEFAULT '[]',
  commentaire TEXT NOT NULL DEFAULT '',
  modele TEXT NOT NULL DEFAULT '',
  contenu TEXT NOT NULL DEFAULT '',
  cree_le TEXT NOT NULL,
  maj_le TEXT NOT NULL
);
CREATE INDEX avis_par_type ON avis (type, maj_le DESC);
