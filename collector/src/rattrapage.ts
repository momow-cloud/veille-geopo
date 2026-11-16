/**
 * Rattrapage des chronologies : la mémoire de Gemini s'arrête vers fin 2024 et la veille commence
 * en novembre 2026. Pour la période entre les deux, on relève mois par mois les titres de presse
 * d'une recherche RSS Google News datée (`after:` / `before:`), en français et en anglais, et
 * Gemini en tire les jalons (`promptRattrapage`). Titres et liens seulement, jamais d'article.
 */
import { parseFeed } from '@rowanmanning/feed-parser';
import type { TitreRattrapage } from '@veille/shared';
import { enParallele, telecharger } from './collecte.ts';

/** Premier et dernier mois du trou (inclus). */
export const DEBUT_TROU = '2024-11';
export const FIN_TROU = '2026-10';
const TITRES_PAR_MOIS_ET_LANGUE = 20;

/** Requêtes Google News par grand dossier (opérateurs OR et guillemets acceptés). */
export const REQUETES: Record<string, { fr: string; en: string }> = {
  'f-ukraine': { fr: 'guerre Ukraine Russie', en: 'Ukraine war Russia' },
  'f-gaza': { fr: 'Gaza Israël Hamas', en: 'Gaza Israel Hamas' },
  'f-iran': { fr: 'Iran nucléaire OR Houthis OR Ormuz', en: 'Iran nuclear OR Houthis OR Hormuz' },
  'f-chine-usa': { fr: 'Chine États-Unis droits de douane OR semi-conducteurs', en: 'China US tariffs OR chips export controls' },
  'f-taiwan': { fr: 'Taïwan Chine OR "mer de Chine méridionale"', en: 'Taiwan China military OR "South China Sea"' },
  'f-russie-otan': { fr: 'OTAN Russie réarmement OR sabotage', en: 'NATO Russia rearmament OR sabotage' },
  'f-soudan': { fr: 'Soudan guerre FSR', en: 'Sudan war RSF' },
  'f-rdc': { fr: 'RDC M23 Rwanda', en: 'Congo M23 Rwanda' },
  'f-sahel': { fr: 'Sahel junte OR Mali OR Burkina OR Niger djihadistes', en: 'Sahel junta OR Mali OR Burkina Faso OR Niger jihadists' },
  'f-coree-nord': { fr: 'Corée du Nord missile OR nucléaire', en: 'North Korea missile OR nuclear' },
  'f-birmanie': { fr: 'Birmanie junte guerre', en: 'Myanmar junta war' },
};

/** Mois AAAA-MM de `debut` à `fin` inclus. */
export function moisEntre(debut = DEBUT_TROU, fin = FIN_TROU): string[] {
  const sortie: string[] = [];
  let [a, m] = debut.split('-').map(Number) as [number, number];
  const [af, mf] = fin.split('-').map(Number) as [number, number];
  while (a < af || (a === af && m <= mf)) {
    sortie.push(`${a}-${String(m).padStart(2, '0')}`);
    m++;
    if (m > 12) {
      m = 1;
      a++;
    }
  }
  return sortie;
}

function moisSuivant(mois: string): string {
  const [a, m] = mois.split('-').map(Number) as [number, number];
  return m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, '0')}`;
}

export function urlRecherche(requete: string, mois: string, langue: 'fr' | 'en'): string {
  const q = `${requete} after:${mois}-01 before:${moisSuivant(mois)}-01`;
  const region = langue === 'fr' ? 'hl=fr&gl=FR&ceid=FR:fr' : 'hl=en-US&gl=US&ceid=US:en';
  return `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&${region}`;
}

/** Titres d'un flux de recherche, rangés dans le mois demandé (Google déborde parfois de quelques jours). */
export function lireTitres(xml: string, mois: string, max = TITRES_PAR_MOIS_ET_LANGUE): TitreRattrapage[] {
  const sortie: TitreRattrapage[] = [];
  const vus = new Set<string>();
  for (const item of parseFeed(xml).items) {
    const brut = (item.title ?? '').replace(/\s+/g, ' ').trim();
    const date = (item.published ?? item.updated)?.toISOString().slice(0, 10);
    if (!brut || !item.url || !date || !date.startsWith(mois)) continue;
    // « Titre - Éditeur » : on coupe au dernier tiret entouré d'espaces (l'éditeur peut en contenir un : Ouest-France).
    const coupe = brut.match(/^(.+)\s[-–—]\s([^]{2,80})$/);
    const titre = (coupe?.[1] ?? brut).trim().slice(0, 300);
    const source = coupe?.[2]?.trim() ?? 'presse';
    const cle = titre.toLowerCase();
    if (vus.has(cle)) continue;
    vus.add(cle);
    sortie.push({ date, source, titre, lien: item.url });
    if (sortie.length >= max) break;
  }
  return sortie.sort((a, b) => a.date.localeCompare(b.date));
}

/** Titres de tout le trou pour un grand dossier ; un mois en échec reste vide. */
export async function releverTitres(front: string, faireFetch: typeof fetch = fetch): Promise<{ mois: string; titres: TitreRattrapage[] }[]> {
  const requete = REQUETES[front];
  if (!requete) return [];
  const taches = moisEntre().flatMap((mois) => (['fr', 'en'] as const).map((langue) => ({ mois, langue })));
  const resultats = await enParallele(taches, 4, async ({ mois, langue }) => {
    try {
      return { mois, titres: lireTitres(await telecharger(urlRecherche(requete[langue], mois, langue), faireFetch), mois) };
    } catch {
      return { mois, titres: [] };
    }
  });
  return moisEntre().map((mois) => ({ mois, titres: resultats.filter((r) => r.mois === mois).flatMap((r) => r.titres) }));
}
