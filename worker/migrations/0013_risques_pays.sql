-- Fiches de risque pays : tirées par Gemini d'un PDF déposé par MOH (Bpifrance…), une par pays.
-- Le PDF n'est jamais gardé : seulement les notes, la date, quelques points reformulés et le lien.
CREATE TABLE risques_pays (
  pays TEXT PRIMARY KEY,          -- ISO 3166 alpha-3
  nom TEXT NOT NULL,
  organisme TEXT NOT NULL DEFAULT '',
  date_fiche TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '[]',   -- [{libelle, valeur}]
  tendance TEXT NOT NULL DEFAULT '',
  points TEXT NOT NULL DEFAULT '[]',  -- 600 caractères au plus en tout
  lien TEXT NOT NULL DEFAULT '',
  modele TEXT NOT NULL DEFAULT '',
  cree_le TEXT NOT NULL,
  maj_le TEXT NOT NULL
);
