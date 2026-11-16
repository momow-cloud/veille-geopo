-- Lecture de la semaine : écrite par Gemini à la demande, une par semaine (clé : le lundi,
-- AAAA-MM-JJ, heure de Paris). « Refaire » remplace. Les angles (JSON) retiennent la pièce
-- de l'atelier qu'ils ont fait naître (pieceId), pour ne pas créer deux fois la même idée.
CREATE TABLE hebdos (
  semaine TEXT PRIMARY KEY,
  debut TEXT NOT NULL,
  fin TEXT NOT NULL,
  contenu TEXT NOT NULL,
  angles TEXT NOT NULL DEFAULT '[]',
  modele TEXT NOT NULL,
  nb_articles INTEGER NOT NULL DEFAULT 0,
  cree_le TEXT NOT NULL
);
