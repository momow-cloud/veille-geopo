import { useCallback, useEffect, useRef, useState } from 'react';
import { signalerErreur } from '@/stores';

/** Charge une ressource, expose { donnees, chargement, erreur, recharger }. */
export function useChargement<T>(charger: () => Promise<T>, dependances: unknown[] = []) {
  const [donnees, setDonnees] = useState<T | null>(null);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState<string | null>(null);
  const version = useRef(0);

  const recharger = useCallback(async () => {
    const v = ++version.current;
    setChargement(true);
    try {
      const r = await charger();
      if (v === version.current) {
        setDonnees(r);
        setErreur(null);
      }
    } catch (e) {
      if (v === version.current) setErreur(e instanceof Error ? e.message : 'Erreur');
    } finally {
      if (v === version.current) setChargement(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, dependances);

  useEffect(() => {
    void recharger();
  }, [recharger]);

  return { donnees, setDonnees, chargement, erreur, recharger };
}

/** Valeur stabilisée après un délai (recherche au fil de la frappe). */
export function useDiffere<T>(valeur: T, delai = 300): T {
  const [v, setV] = useState(valeur);
  useEffect(() => {
    const t = setTimeout(() => setV(valeur), delai);
    return () => clearTimeout(t);
  }, [valeur, delai]);
  return v;
}

/**
 * Enregistrement automatique : appelle `enregistrer` après `delai` ms sans
 * modification, et au démontage s'il reste quelque chose à écrire.
 */
export function useAutoEnregistrement<T>(valeur: T, enregistrer: (v: T) => Promise<unknown>, delai = 900) {
  const [etat, setEtat] = useState<'propre' | 'modifie' | 'enregistrement' | 'erreur'>('propre');
  const initiale = useRef(true);
  const enAttente = useRef<T | null>(null);
  const rappel = useRef(enregistrer);
  rappel.current = enregistrer;

  const vider = useCallback(async () => {
    const v = enAttente.current;
    if (v === null) return;
    enAttente.current = null;
    setEtat('enregistrement');
    try {
      await rappel.current(v);
      setEtat((e) => (e === 'enregistrement' ? 'propre' : e));
    } catch (e) {
      setEtat('erreur');
      signalerErreur(e);
    }
  }, []);

  useEffect(() => {
    if (initiale.current) {
      initiale.current = false;
      return;
    }
    enAttente.current = valeur;
    setEtat('modifie');
    const t = setTimeout(() => void vider(), delai);
    return () => clearTimeout(t);
  }, [valeur, delai, vider]);

  useEffect(() => () => void vider(), [vider]);
  return etat;
}

/** Déclenche `rappel` quand l'élément devient visible (défilement infini). */
export function useVisible(rappel: () => void, actif: boolean) {
  const ref = useRef<HTMLDivElement | null>(null);
  const r = useRef(rappel);
  r.current = rappel;
  useEffect(() => {
    const el = ref.current;
    if (!el || !actif) return;
    const obs = new IntersectionObserver((entrees) => entrees.some((e) => e.isIntersecting) && r.current(), { rootMargin: '600px' });
    obs.observe(el);
    return () => obs.disconnect();
  }, [actif]);
  return ref;
}
