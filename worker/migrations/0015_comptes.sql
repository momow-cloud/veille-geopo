-- Plusieurs comptes. Le rôle dépend de la phrase de passe tapée :
--   admin    : MOH (phrase = secret APP_PASSPHRASE) ; gère les comptes ;
--   membre   : ses propres dossiers, notes, pièces, favoris, lecture de la semaine ;
--              voit les pièces publiées des autres membres ;
--   visiteur : accueil, fil, briefing (version sans dossiers), catalogue, carte, semaine,
--              grands dossiers en lecture ; rien des dossiers ni des pièces.
-- `empreinte` = HMAC(SESSION_SECRET, phrase) : déterministe, pour retrouver le compte à la
-- connexion sans nom d'utilisateur. NULL pour l'admin (sa phrase reste le secret Worker).
CREATE TABLE comptes (
  id TEXT PRIMARY KEY,
  nom TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin', 'membre', 'visiteur')),
  empreinte TEXT UNIQUE,
  cree_le TEXT NOT NULL
);
INSERT INTO comptes (id, nom, role, empreinte, cree_le) VALUES ('admin', 'MOH', 'admin', NULL, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));

-- Tout ce qui existe appartient à MOH.
ALTER TABLE dossiers ADD COLUMN compte_id TEXT NOT NULL DEFAULT 'admin';
ALTER TABLE notes ADD COLUMN compte_id TEXT NOT NULL DEFAULT 'admin';
ALTER TABLE pieces ADD COLUMN compte_id TEXT NOT NULL DEFAULT 'admin';
CREATE INDEX dossiers_par_compte ON dossiers (compte_id);
CREATE INDEX notes_par_compte ON notes (compte_id, cree_le DESC);
CREATE INDEX pieces_par_compte ON pieces (compte_id, maj_le DESC);

-- Favoris par compte. `articles.favori` reste : « favori d'au moins un compte » (protège de la purge).
CREATE TABLE favoris (
  compte_id TEXT NOT NULL,
  article_id TEXT NOT NULL,
  cree_le TEXT NOT NULL,
  PRIMARY KEY (compte_id, article_id)
);
INSERT INTO favoris (compte_id, article_id, cree_le)
  SELECT 'admin', id, strftime('%Y-%m-%dT%H:%M:%fZ', 'now') FROM articles WHERE favori = 1;

-- Briefing des visiteurs : même travail, sans la section des dossiers de MOH.
CREATE TABLE briefings_publics (
  date TEXT PRIMARY KEY,
  modele TEXT NOT NULL,
  contenu TEXT NOT NULL,
  nb_articles INTEGER NOT NULL DEFAULT 0,
  cree_le TEXT NOT NULL
);

-- Lecture de la semaine : une par compte (elle part de ses dossiers et de ses pièces) ;
-- 'public' pour les visiteurs (sans dossiers).
CREATE TABLE hebdos_nouv (
  semaine TEXT NOT NULL,
  compte_id TEXT NOT NULL DEFAULT 'admin',
  debut TEXT NOT NULL,
  fin TEXT NOT NULL,
  contenu TEXT NOT NULL,
  angles TEXT NOT NULL DEFAULT '[]',
  modele TEXT NOT NULL,
  nb_articles INTEGER NOT NULL DEFAULT 0,
  cree_le TEXT NOT NULL,
  PRIMARY KEY (semaine, compte_id)
);
INSERT INTO hebdos_nouv (semaine, compte_id, debut, fin, contenu, angles, modele, nb_articles, cree_le)
  SELECT semaine, 'admin', debut, fin, contenu, angles, modele, nb_articles, cree_le FROM hebdos;
DROP TABLE hebdos;
ALTER TABLE hebdos_nouv RENAME TO hebdos;
