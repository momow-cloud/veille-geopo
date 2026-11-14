import { useCallback, useEffect, useRef, useState } from 'react';
import { api, parametres, type FiltresFil } from '@/services/api';
import type { Article } from '@/services/types';

const cleSujet = (a: Article) => a.sujetId ?? a.id;

/** État d'un fil paginé : chargement initial, suite, mise à jour locale d'un article. */
export function useFil(filtres: FiltresFil) {
  const [articles, setArticles] = useState<Article[]>([]);
  const [suivant, setSuivant] = useState<string | null>(null);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState<string | null>(null);
  const [generation, setGeneration] = useState(0);
  const cle = parametres(filtres);
  const version = useRef(0);

  const charger = useCallback(
    async (avant: string | null) => {
      const v = version.current;
      setChargement(true);
      try {
        const page = await api.articles(filtres, avant);
        if (v !== version.current) return;
        // Fil groupé : un sujet déjà affiché sur une page précédente n'est pas répété.
        setArticles((a) => {
          if (!avant) return page.articles;
          const vus = new Set(a.map(cleSujet));
          return [...a, ...page.articles.filter((n) => !vus.has(cleSujet(n)))];
        });
        setSuivant(page.suivant);
        setErreur(null);
      } catch (e) {
        if (v === version.current) setErreur(e instanceof Error ? e.message : 'Erreur');
      } finally {
        if (v === version.current) setChargement(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cle],
  );

  useEffect(() => {
    version.current++;
    setArticles([]);
    setSuivant(null);
    void charger(null);
  }, [charger, generation]);

  return {
    articles,
    suivant,
    chargement,
    erreur,
    chargerSuite: () => {
      if (suivant && !chargement) void charger(suivant);
    },
    recharger: () => setGeneration((g) => g + 1),
    mettreAJour: (maj: Article) => setArticles((liste) => liste.map((a) => (a.id === maj.id ? maj : a))),
  };
}
