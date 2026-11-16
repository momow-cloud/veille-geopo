-- Rattrapage des chronologies entre la mémoire de Gemini (fin 2024) et le début de la veille
-- (novembre 2026), à partir des titres de presse de chaque mois (recherches RSS Google News).
-- origine « presse » : tiré de ces titres, à vérifier. lien : l'article qui l'établit.
ALTER TABLE jalons ADD COLUMN lien TEXT;
