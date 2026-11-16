/**
 * Jalons des grands dossiers : quels sujets récents soumettre à Gemini, dossier par dossier.
 * Fonctions pures, testables sans réseau. Le script `chronologie.ts` les enchaîne.
 */
import type { FrontAJuger, JalonContexte, SujetPourJalon } from '@veille/shared';
import { FRONTS, frontsDe, type Cible } from '@veille/shared/catalogue';
import type { ContexteSujets } from './sujets.ts';

/** Deux passages par jour : la chronologie suit l'actualité sans dépenser le quota à chaque collecte. */
export const HEURES_ENTRE_PASSAGES = 11;
/** Historiques remplis par passage (un appel Gemini chacun) : tous les dossiers en une journée. */
export const HISTOIRES_PAR_PASSAGE = 2;
/** Fenêtre maximale relue (si les passages ont sauté plusieurs jours). */
export const HEURES_MAX = 96;
const MAX_SUJETS_PAR_FRONT = 10;
const MAX_ARTICLES_PAR_SUJET = 4;
const MIN_SOURCES = 2;

export interface ContexteJalons {
  /** Date ISO du dernier passage, null s'il n'y en a jamais eu. */
  dernierPassage: string | null;
  /** Derniers jalons de chaque grand dossier (du plus ancien au plus récent). */
  recents: Record<string, JalonContexte[]>;
  /** « front:sujet » déjà jalonnés : jamais reproposés. */
  dejaJalonnes: string[];
  /** Grands dossiers dont l'historique n'a jamais été rempli. */
  sansHistoire?: string[];
  /** Grands dossiers dont la période entre la mémoire de Gemini et la veille n'a pas été rattrapée. */
  sansRattrapage?: string[];
}

/** Raison de ne pas passer, ou null. */
export function raisonDeSauterJalons(dernierPassage: string | null, maintenant = new Date()): string | null {
  if (!dernierPassage) return null;
  const heures = (maintenant.getTime() - new Date(dernierPassage).getTime()) / 3_600_000;
  return heures < HEURES_ENTRE_PASSAGES ? `dernier passage il y a ${Math.floor(heures)} h` : null;
}

/** Début de la fenêtre : le dernier passage, sans remonter au-delà de HEURES_MAX. */
export function debutFenetre(dernierPassage: string | null, maintenant = new Date()): string {
  const plancher = new Date(maintenant.getTime() - HEURES_MAX * 3_600_000).toISOString();
  return dernierPassage && dernierPassage > plancher ? dernierPassage : plancher;
}

/**
 * Sujets repris par au moins deux sources et actifs depuis `depuis`, rangés sous les grands
 * dossiers dont ils parlent (un sujet peut relever de deux dossiers : c'est un croisement).
 */
export function planifierJalons(ctx: ContexteSujets, jalons: ContexteJalons, depuis: string, fronts: Cible[] = FRONTS): FrontAJuger[] {
  const titres = new Map(ctx.sujets.map((s) => [s.id, s.titre]));
  const deja = new Set(jalons.dejaJalonnes);
  const parSujet = new Map<string, ContexteSujets['articles']>();
  for (const a of ctx.articles) {
    if (!a.sujetId || a.horsChamp === 1) continue;
    let liste = parSujet.get(a.sujetId);
    if (!liste) parSujet.set(a.sujetId, (liste = []));
    liste.push(a);
  }

  const candidats: (SujetPourJalon & { fronts: Set<string> })[] = [];
  for (const [id, liste] of parSujet) {
    const nbSources = new Set(liste.map((a) => a.sourceId)).size;
    if (nbSources < MIN_SOURCES || !liste.some((a) => a.publieLe >= depuis)) continue;
    liste.sort((a, b) => a.publieLe.localeCompare(b.publieLe));
    const derniers = liste.slice(-MAX_ARTICLES_PAR_SUJET);
    candidats.push({
      id,
      titre: titres.get(id) ?? (liste.at(-1)?.titre as string),
      nbSources,
      articles: derniers.map((a) => ({ id: a.id, source: a.source, titre: a.titre, resume: '', publieLe: a.publieLe, apport: a.apport })),
      fronts: new Set(frontsDe(liste.map((a) => a.titre), liste.map((a) => a.resume), fronts).map((f) => f.id)),
    });
  }

  const sortie: FrontAJuger[] = [];
  for (const f of fronts) {
    const sujets = candidats
      .filter((s) => s.fronts.has(f.id) && !deja.has(`${f.id}:${s.id}`))
      .sort((a, b) => b.nbSources - a.nbSources)
      .slice(0, MAX_SUJETS_PAR_FRONT)
      .map(({ fronts: _f, ...s }) => s);
    if (sujets.length) sortie.push({ id: f.id, libelle: f.libelle, depuis: f.depuis, recents: jalons.recents[f.id] ?? [], sujets });
  }
  return sortie;
}
