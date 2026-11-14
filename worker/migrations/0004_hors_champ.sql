-- Tri géopolitique, fait par le collecteur (Gemini, titre + extrait) :
-- NULL = pas encore trié (affiché), 0 = gardé, 1 = hors champ (faits divers, sport, culture…), masqué du fil.
ALTER TABLE articles ADD COLUMN hors_champ INTEGER;
