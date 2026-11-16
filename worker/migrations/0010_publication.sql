-- Boucle de publication : date (jour, AAAA-MM-JJ) et lien de l'analyse publiée.
-- publie_le est posé par le Worker au passage au statut « publie », effacé si on en sort.
ALTER TABLE pieces ADD COLUMN publie_le TEXT;
ALTER TABLE pieces ADD COLUMN lien TEXT NOT NULL DEFAULT '';
CREATE INDEX pieces_par_publication ON pieces (publie_le) WHERE publie_le IS NOT NULL;
