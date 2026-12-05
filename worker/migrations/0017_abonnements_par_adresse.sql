-- Abonnements par adresse, plus par compte : le compte visiteur est partagé par plusieurs
-- personnes (une adresse par compte faisait voir l'adresse de l'abonné aux autres visiteurs).
-- `compte_id` : compte d'où vient l'inscription ; son rôle choisit la version du briefing.
CREATE TABLE abonnements_v2 (
  jeton TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  compte_id TEXT NOT NULL,
  demande_le TEXT NOT NULL,
  confirme_le TEXT
);
INSERT INTO abonnements_v2 (jeton, email, compte_id, demande_le, confirme_le)
  SELECT jeton, email, compte_id, demande_le, confirme_le FROM abonnements;
DROP TABLE abonnements;
ALTER TABLE abonnements_v2 RENAME TO abonnements;
CREATE INDEX abonnements_par_compte ON abonnements (compte_id);

-- Un envoi par adresse et par date (clé « maintenant:AAAA-MM-JJ » pour l'envoi à la demande).
DROP TABLE envois_briefing;
CREATE TABLE envois_briefing (
  email TEXT NOT NULL,
  date TEXT NOT NULL,
  envoye_le TEXT NOT NULL,
  PRIMARY KEY (email, date)
);
