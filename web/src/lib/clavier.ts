/** Utilitaires d'interface : détection du grand écran, recherche approximative. */
import { useSyncExternalStore } from 'react';

/** Vrai sur grand écran (≥ 1024 px) : active le mode terminal. */
export function useGrandEcran(): boolean {
  return useSyncExternalStore(
    (rappel) => {
      const mq = window.matchMedia('(min-width: 1024px)');
      mq.addEventListener('change', rappel);
      return () => mq.removeEventListener('change', rappel);
    },
    () => window.matchMedia('(min-width: 1024px)').matches,
    () => false,
  );
}

/** Recherche approximative : tous les caractères de la requête, dans l'ordre. Score plus haut = meilleur. */
export function scoreFlou(requete: string, cible: string): number {
  const q = replier(requete);
  const t = replier(cible);
  if (!q) return 1;
  const direct = t.indexOf(q);
  if (direct === 0) return 100;
  if (direct > 0) return 80 - Math.min(direct, 40) + (/\s/.test(t[direct - 1] ?? '') ? 10 : 0);
  let i = 0;
  let score = 0;
  let precedent = -2;
  for (let j = 0; j < t.length && i < q.length; j++) {
    if (t[j] === q[i]) {
      score += j === precedent + 1 ? 3 : 1;
      precedent = j;
      i++;
    }
  }
  return i === q.length ? score : 0;
}

const replier = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[’'‘\-_.,:;«»"]+/g, ' ')
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .trim();
