/**
 * Création pas à pas d'un dossier : sujet, puis la grille une dimension à la fois, puis thèse et
 * indicateurs. Le texte reste celui de MOH : on ne fait que l'assembler (aucune IA ici).
 */
import { GRILLE_ANALYSE } from '@veille/shared/constantes';

export type DimensionGrille = (typeof GRILLE_ANALYSE)[number]['id'];

export interface BrouillonDossier {
  frontId: string | null;
  titre: string;
  motsCles: string;
  reponses: Partial<Record<DimensionGrille, string>>;
  these: string;
  indicateurs: string;
}

export const BROUILLON_VIDE: BrouillonDossier = { frontId: null, titre: '', motsCles: '', reponses: {}, these: '', indicateurs: '' };

/** État des lieux : une section par dimension remplie, dans l'ordre de la grille ; vide si rien. */
export function composerEtat(reponses: BrouillonDossier['reponses']): string {
  return GRILLE_ANALYSE.flatMap((g) => {
    const texte = reponses[g.id]?.trim();
    return texte ? [`## ${g.libelle}\n${texte}`] : [];
  }).join('\n\n');
}

/** Dimensions déjà remplies, pour la barre de progression. */
export const dimensionsRemplies = (reponses: BrouillonDossier['reponses']) => GRILLE_ANALYSE.filter((g) => reponses[g.id]?.trim()).length;

/** Le brouillon a-t-il du contenu qui mérite d'être gardé ? */
export const brouillonEntame = (b: BrouillonDossier) =>
  Boolean(b.titre.trim() || b.motsCles.trim() || b.these.trim() || b.indicateurs.trim() || dimensionsRemplies(b.reponses));

const CLE = 'veille.brouillon-dossier';

/** Brouillon gardé dans ce navigateur : fermer la feuille par erreur ne perd rien. */
export function lireBrouillon(): BrouillonDossier {
  try {
    const brut = localStorage.getItem(CLE);
    if (!brut) return BROUILLON_VIDE;
    const b = JSON.parse(brut) as Partial<BrouillonDossier>;
    return {
      frontId: typeof b.frontId === 'string' ? b.frontId : null,
      titre: String(b.titre ?? ''),
      motsCles: String(b.motsCles ?? ''),
      reponses: b.reponses && typeof b.reponses === 'object' ? b.reponses : {},
      these: String(b.these ?? ''),
      indicateurs: String(b.indicateurs ?? ''),
    };
  } catch {
    return BROUILLON_VIDE;
  }
}

export function ecrireBrouillon(b: BrouillonDossier | null) {
  try {
    if (!b || !brouillonEntame(b)) localStorage.removeItem(CLE);
    else localStorage.setItem(CLE, JSON.stringify(b));
  } catch {
    /* stockage indisponible : le brouillon vaut pour la session */
  }
}
