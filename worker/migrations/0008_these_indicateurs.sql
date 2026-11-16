-- Dossiers : la thèse de l'utilisateur, ses indicateurs, et le grand dossier qu'ils éclairent.

-- Sa thèse provisoire, en quelques lignes (confrontée à l'actualité par « L'essentiel »).
ALTER TABLE dossiers ADD COLUMN these TEXT NOT NULL DEFAULT '';
-- Signaux qui le feraient changer d'avis (liste JSON) : le briefing dit quand l'un bouge.
ALTER TABLE dossiers ADD COLUMN indicateurs TEXT NOT NULL DEFAULT '[]';
-- Grand dossier du catalogue (FRONTS) que ce dossier éclaire, ou NULL.
ALTER TABLE dossiers ADD COLUMN front_id TEXT;
