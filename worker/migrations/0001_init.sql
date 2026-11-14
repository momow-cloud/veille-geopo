-- Schéma initial. Pour le modifier plus tard : créer 0002_xxx.sql, ne jamais éditer celui-ci.

CREATE TABLE sources (
  id TEXT PRIMARY KEY,
  nom TEXT NOT NULL,
  url TEXT NOT NULL,
  site TEXT,
  langue TEXT NOT NULL,
  type TEXT NOT NULL,
  payant INTEGER NOT NULL DEFAULT 0,
  actif INTEGER NOT NULL DEFAULT 1,
  maj_le TEXT NOT NULL
);

CREATE TABLE sante_sources (
  source_id TEXT PRIMARY KEY,
  derniere_tentative TEXT,
  dernier_succes TEXT,
  derniere_erreur TEXT,
  derniere_erreur_le TEXT,
  echecs_consecutifs INTEGER NOT NULL DEFAULT 0,
  dernier_nb INTEGER NOT NULL DEFAULT 0,
  derniere_duree_ms INTEGER
);

-- regions / themes : liste entourée de virgules (",europe,asie-est,") pour filtrer avec LIKE.
CREATE TABLE articles (
  id TEXT PRIMARY KEY,
  source_id TEXT NOT NULL,
  url TEXT NOT NULL,
  titre TEXT NOT NULL,
  resume TEXT NOT NULL DEFAULT '',
  publie_le TEXT NOT NULL,
  collecte_le TEXT NOT NULL,
  langue TEXT NOT NULL DEFAULT 'fr',
  regions TEXT NOT NULL DEFAULT ',',
  themes TEXT NOT NULL DEFAULT ',',
  payant INTEGER NOT NULL DEFAULT 0,
  favori INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX articles_par_date ON articles (publie_le DESC, id DESC);
CREATE INDEX articles_par_source ON articles (source_id, publie_le DESC);
CREATE INDEX articles_par_collecte ON articles (collecte_le);
CREATE INDEX articles_favoris ON articles (favori) WHERE favori = 1;

-- Recherche plein texte, insensible aux accents et à la casse.
CREATE VIRTUAL TABLE articles_fts USING fts5 (
  titre, resume,
  content = 'articles', content_rowid = 'rowid',
  tokenize = 'unicode61 remove_diacritics 2'
);
CREATE TRIGGER articles_fts_ajout AFTER INSERT ON articles BEGIN
  INSERT INTO articles_fts (rowid, titre, resume) VALUES (new.rowid, new.titre, new.resume);
END;
CREATE TRIGGER articles_fts_suppression AFTER DELETE ON articles BEGIN
  INSERT INTO articles_fts (articles_fts, rowid, titre, resume) VALUES ('delete', old.rowid, old.titre, old.resume);
END;
CREATE TRIGGER articles_fts_modif AFTER UPDATE OF titre, resume ON articles BEGIN
  INSERT INTO articles_fts (articles_fts, rowid, titre, resume) VALUES ('delete', old.rowid, old.titre, old.resume);
  INSERT INTO articles_fts (rowid, titre, resume) VALUES (new.rowid, new.titre, new.resume);
END;

CREATE TABLE dossiers (
  id TEXT PRIMARY KEY,
  titre TEXT NOT NULL,
  etat TEXT NOT NULL DEFAULT '',
  mots_cles TEXT NOT NULL DEFAULT '[]',
  actif INTEGER NOT NULL DEFAULT 1,
  cree_le TEXT NOT NULL,
  maj_le TEXT NOT NULL
);

CREATE TABLE pieces (
  id TEXT PRIMARY KEY,
  titre TEXT NOT NULL,
  these TEXT NOT NULL DEFAULT '',
  statut TEXT NOT NULL DEFAULT 'idee',
  article_ids TEXT NOT NULL DEFAULT '[]',
  brouillon TEXT NOT NULL DEFAULT '',
  cree_le TEXT NOT NULL,
  maj_le TEXT NOT NULL
);

CREATE TABLE notes (
  id TEXT PRIMARY KEY,
  texte TEXT NOT NULL,
  article_ids TEXT NOT NULL DEFAULT '[]',
  dossier_id TEXT REFERENCES dossiers (id) ON DELETE SET NULL,
  piece_id TEXT REFERENCES pieces (id) ON DELETE SET NULL,
  origine TEXT NOT NULL DEFAULT 'app',
  cree_le TEXT NOT NULL,
  maj_le TEXT NOT NULL
);
CREATE INDEX notes_par_date ON notes (cree_le DESC);

CREATE TABLE pieces_ia (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  piece_id TEXT NOT NULL REFERENCES pieces (id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  modele TEXT NOT NULL,
  contenu TEXT NOT NULL,
  cree_le TEXT NOT NULL
);
CREATE INDEX pieces_ia_par_piece ON pieces_ia (piece_id, cree_le DESC);

CREATE TABLE briefings (
  date TEXT PRIMARY KEY,
  modele TEXT NOT NULL,
  contenu TEXT NOT NULL,
  nb_articles INTEGER NOT NULL DEFAULT 0,
  cree_le TEXT NOT NULL
);

-- Anti-force brute sur la connexion : compteur d'échecs par IP et par heure.
CREATE TABLE tentatives_connexion (
  cle TEXT PRIMARY KEY,
  nb INTEGER NOT NULL DEFAULT 0
);
