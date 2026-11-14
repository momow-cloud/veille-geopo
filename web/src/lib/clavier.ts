/**
 * Raccourcis clavier façon terminal.
 *
 * - Touches simples : « j », « / », « ? »…
 * - Séquences : « g f » (g puis f en moins d'une seconde).
 * - Modificateur : « mod+k » = Cmd+K sur Mac, Ctrl+K sur Windows.
 *
 * Les raccourcis sont ignorés pendant la saisie dans un champ, sauf ceux
 * déclarés avec `dansLesChamps` (Échap, Cmd+K, Cmd+Entrée).
 */
import { useEffect, useRef, useSyncExternalStore } from 'react';

export interface Raccourci {
  touches: string;
  action: (e: KeyboardEvent) => void;
  dansLesChamps?: boolean;
  /** Désactive temporairement le raccourci. */
  actif?: boolean;
}

export const estMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
export const MOD = estMac ? '⌘' : 'Ctrl';

function enSaisie(cible: EventTarget | null): boolean {
  const el = cible as HTMLElement | null;
  if (!el) return false;
  return el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName);
}

/** Nom normalisé de la touche pressée : « k », « mod+k », « enter », « escape », « ? »… */
export function nomTouche(e: Pick<KeyboardEvent, 'key' | 'metaKey' | 'ctrlKey' | 'altKey'>): string {
  const touche = e.key.length === 1 ? e.key.toLowerCase() : e.key.toLowerCase();
  const mod = estMac ? e.metaKey : e.ctrlKey;
  return mod ? `mod+${touche}` : e.altKey && touche.length === 1 ? `alt+${touche}` : touche;
}

let prefixe: { touche: string; le: number } | null = null;
const PREFIXES = new Set(['g']);

/**
 * Indique si `touches` (ex. « j » ou « g f ») correspond à la touche `nom`,
 * compte tenu du préfixe en cours. Exporté pour les tests.
 */
export function correspond(touches: string, nom: string, enCours = prefixe, maintenant = Date.now()): boolean {
  const actif = enCours && maintenant - enCours.le < 1000 ? enCours.touche : null;
  const parties = touches.split(' ');
  if (parties.length === 2) return actif === parties[0] && parties[1] === nom;
  // Une touche simple ne se déclenche pas si elle termine une séquence (« g f » ≠ « f »).
  return parties[0] === nom && actif === null;
}

/** Un seul écouteur pour toute l'app ; chaque composant y inscrit ses raccourcis. */
const registre: { current: Raccourci[] }[] = [];

function surTouche(e: KeyboardEvent) {
  if (e.isComposing || e.repeat) return;
  const nom = nomTouche(e);
  const saisie = enSaisie(e.target);
  // Les inscriptions les plus récentes (écran affiché, fenêtre ouverte) passent d'abord.
  for (let i = registre.length - 1; i >= 0; i--) {
    for (const r of registre[i]!.current) {
      if (r.actif === false || (saisie && !r.dansLesChamps)) continue;
      if (correspond(r.touches, nom)) {
        e.preventDefault();
        prefixe = null;
        r.action(e);
        return;
      }
    }
  }
  prefixe = !saisie && PREFIXES.has(nom) ? { touche: nom, le: Date.now() } : null;
}

export function useRaccourcis(raccourcis: Raccourci[]) {
  const ref = useRef(raccourcis);
  ref.current = raccourcis;
  useEffect(() => {
    const entree = ref;
    if (registre.length === 0) document.addEventListener('keydown', surTouche);
    registre.push(entree);
    return () => {
      registre.splice(registre.indexOf(entree), 1);
      if (registre.length === 0) document.removeEventListener('keydown', surTouche);
    };
  }, []);
}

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
