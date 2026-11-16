/**
 * Découpage d'une chronologie de grand dossier pour l'affichage : les douze derniers mois d'un
 * bloc, puis une rubrique par année plus ancienne. Les dates sont « AAAA », « AAAA-MM » ou
 * « AAAA-MM-JJ » ; les jalons arrivent du plus récent au plus ancien.
 */
import type { Jalon } from '@/services/types';

export interface GroupeJalons {
  cle: string;
  libelle: string;
  jalons: Jalon[];
}

/** `aujourdhui` au format AAAA-MM-JJ. */
export function groupesChronologie(jalons: Jalon[], aujourdhui: string): GroupeJalons[] {
  const annee = Number(aujourdhui.slice(0, 4));
  // Il y a douze mois, au jour près. Un jalon daté du seul mois de la limite (AAAA-MM) passe
  // à son année : on ne sait pas s'il tombe avant ou après.
  const limite = `${annee - 1}${aujourdhui.slice(4)}`;
  const groupes = new Map<string, GroupeJalons>();
  for (const j of jalons) {
    const recent = j.date >= limite;
    const cle = recent ? 'recent' : j.date.slice(0, 4);
    if (!groupes.has(cle)) groupes.set(cle, { cle, libelle: recent ? '12 derniers mois' : cle, jalons: [] });
    groupes.get(cle)!.jalons.push(j);
  }
  return [...groupes.values()].sort((a, b) => (a.cle === 'recent' ? -1 : b.cle === 'recent' ? 1 : b.cle.localeCompare(a.cle)));
}
