/**
 * Traduction à la demande : les écrans demandent des ids, on les regroupe en un seul appel
 * (40 au plus) toutes les 80 ms. Un lot en échec n'est pas redemandé avant qu'on rebascule le mode.
 */
import { useEffect } from 'react';
import { api } from '@/services/api';
import type { Traduction } from '@/services/types';
import { signalerErreur, useTraductions } from '@/stores';

const file = new Set<string>();
const enVol = new Set<string>();
const echecs = new Set<string>();
let minuteur: ReturnType<typeof setTimeout> | null = null;

function planifier() {
  if (!minuteur && file.size) minuteur = setTimeout(vider, 80);
}

async function vider() {
  minuteur = null;
  const lot = [...file].slice(0, 40);
  for (const id of lot) {
    file.delete(id);
    enVol.add(id);
  }
  try {
    const { traductions } = await api.traductions(lot);
    // Un id absent de la réponse (article disparu, sortie du modèle incomplète) ne bloque pas l'attente.
    useTraductions.getState().ajouter({ ...Object.fromEntries(lot.map((id) => [id, null])), ...traductions });
  } catch (e) {
    for (const id of lot) echecs.add(id);
    signalerErreur(e);
  } finally {
    for (const id of lot) enVol.delete(id);
    planifier();
  }
}

function demander(ids: string[]) {
  const { cache } = useTraductions.getState();
  for (const id of ids) if (!(id in cache) && !enVol.has(id) && !echecs.has(id)) file.add(id);
  planifier();
}

/** Mode traduction et traductions des articles donnés (demandées seulement si le mode est actif). */
export function useTraduits(ids: (string | undefined)[]) {
  const actif = useTraductions((s) => s.actif);
  const cache = useTraductions((s) => s.cache);
  const liste = ids.filter((id): id is string => Boolean(id));
  const cle = liste.join(',');

  useEffect(() => {
    if (actif) demander(liste);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actif, cle]);

  return {
    actif,
    /** Traduction de l'article, ou undefined (mode coupé, en attente, déjà en français). */
    de: (id: string | undefined): Traduction | undefined => (actif && id ? (cache[id] ?? undefined) : undefined),
    attente: actif && liste.some((id) => !(id in cache) && !echecs.has(id)),
  };
}

/** Rebascule le mode : les lots en échec seront retentés. */
export function basculerTraduction() {
  echecs.clear();
  useTraductions.getState().basculer();
}

