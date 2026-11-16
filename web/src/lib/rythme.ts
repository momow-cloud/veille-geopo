/**
 * Rythme de publication : à partir des jours de publication (AAAA-MM-JJ), semaines du lundi au
 * dimanche. Fonctions pures, calculées sur des jours civils (aucun fuseau en jeu).
 */

const JOUR = 86_400_000;
const versMs = (jour: string) => Date.parse(`${jour}T00:00:00Z`);
const versJour = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** Lundi de la semaine d'un jour donné. */
export function lundiDe(jour: string): string {
  const ms = versMs(jour);
  const decalage = (new Date(ms).getUTCDay() + 6) % 7; // lundi = 0
  return versJour(ms - decalage * JOUR);
}

export interface Rythme {
  /** Les `nbSemaines` dernières semaines, la plus ancienne d'abord ; la dernière est la semaine en cours. */
  semaines: { lundi: string; nb: number }[];
  derniere: string | null;
  /** Jours écoulés depuis la dernière publication (0 = aujourd'hui). */
  joursDepuis: number | null;
  /** Semaines d'affilée avec au moins une publication. La semaine en cours, pas finie, ne casse pas la série. */
  serie: number;
  /** Publications sur les 30 derniers jours (aujourd'hui compris). */
  sur30j: number;
  /** Publiée cette semaine ? */
  semaineFaite: boolean;
}

export function calculerRythme(publications: (string | null | undefined)[], aujourdhui: string, nbSemaines = 12): Rythme {
  const jours = publications.filter((j): j is string => !!j && /^\d{4}-\d{2}-\d{2}$/.test(j) && j <= aujourdhui).sort();
  const parSemaine = new Map<string, number>();
  for (const j of jours) parSemaine.set(lundiDe(j), (parSemaine.get(lundiDe(j)) ?? 0) + 1);

  const lundiCourant = versMs(lundiDe(aujourdhui));
  const semaines = Array.from({ length: nbSemaines }, (_, i) => {
    const lundi = versJour(lundiCourant - (nbSemaines - 1 - i) * 7 * JOUR);
    return { lundi, nb: parSemaine.get(lundi) ?? 0 };
  });

  const semaineFaite = (parSemaine.get(versJour(lundiCourant)) ?? 0) > 0;
  let serie = 0;
  for (let ms = semaineFaite ? lundiCourant : lundiCourant - 7 * JOUR; parSemaine.has(versJour(ms)); ms -= 7 * JOUR) serie++;

  const derniere = jours.at(-1) ?? null;
  const debut30 = versJour(versMs(aujourdhui) - 29 * JOUR);
  return {
    semaines,
    derniere,
    joursDepuis: derniere ? Math.round((versMs(aujourdhui) - versMs(derniere)) / JOUR) : null,
    serie,
    sur30j: jours.filter((j) => j >= debut30).length,
    semaineFaite,
  };
}
