-- Briefing par mail : un abonnement par compte, confirmé par un lien (double opt-in).
-- `jeton` : secret aléatoire des liens de confirmation et de désinscription (sans session).
-- `confirme_le` NULL : adresse en attente de confirmation, rien ne part.
CREATE TABLE abonnements (
  compte_id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  jeton TEXT NOT NULL UNIQUE,
  demande_le TEXT NOT NULL,
  confirme_le TEXT
);

-- Un envoi par compte et par date : un briefing refait ou réenvoyé ne repart pas.
CREATE TABLE envois_briefing (
  compte_id TEXT NOT NULL,
  date TEXT NOT NULL,
  envoye_le TEXT NOT NULL,
  PRIMARY KEY (compte_id, date)
);
