import type { FicheRisque } from '@veille/shared/constantes';
/** Formes renvoyées par l'API du Worker. */
import type { ActionAtelier, Region, StatutPiece, Theme } from '@veille/shared';

export interface Article {
  id: string;
  sourceId: string;
  sourceNom: string;
  url: string;
  titre: string;
  resume: string;
  publieLe: string;
  regions: Region[];
  themes: Theme[];
  payant: boolean;
  favori: boolean;
  sujetId: string | null;
  /** Ce que l'article apporte de neuf dans son sujet (rédigé par Gemini). */
  apport: string | null;
  /** Évalué par Gemini : rien de neuf par rapport aux articles précédents du sujet. */
  redondant: boolean;
  /** Fil groupé : l'article est la tête d'un sujet à plusieurs articles. */
  sujet?: ResumeSujet;
}

export interface ResumeSujet {
  id: string;
  titre: string | null;
  nbArticles: number;
  nbSources: number;
  debut: string;
  dernierApport: string | null;
  /** Vue « du moment » : date du dernier article et nombre d'articles des dernières 72 h. */
  fin?: string;
  recents?: number;
}

/** Un sujet voisin : mêmes acteurs, autre épisode ou autre angle. */
export interface SujetLie {
  id: string;
  titre: string;
  nbArticles: number;
  fin: string;
}

export interface DetailSujet {
  sujet: ResumeSujet;
  /** Du plus récent au plus ancien. */
  articles: Article[];
  lies: SujetLie[];
  /** Grands dossiers dont relève le sujet (lien vers leur chronologie). */
  fronts?: { id: string; libelle: string }[];
}

/** Un jalon de la chronologie d'un grand dossier. */
export interface Jalon {
  id: string;
  front: string;
  /** AAAA, AAAA-MM ou AAAA-MM-JJ. */
  date: string;
  texte: string;
  portee: string;
  /**
   * veille : repéré à la collecte ; modele : proposé de mémoire par Gemini ; moh : saisi à la main ;
   * presse : tiré des titres de presse d'une période passée (rattrapage), avec `lien`.
   */
  origine: 'veille' | 'modele' | 'moh' | 'presse';
  aVerifier: boolean;
  /** Grand moment du dossier, montré en tête de sa page. */
  majeur: boolean;
  sujetId: string | null;
  /** Article qui établit le jalon (rattrapage par la presse). */
  lien?: string | null;
  sujetDisponible: boolean;
  creeLe: string;
  majLe: string;
}

/** « L'essentiel » d'un grand dossier : fiche de situation écrite par Gemini. */
export interface Essentiel {
  contenu: string;
  modele: string;
  nbArticles: number;
  creeLe: string;
}

/** Page d'un grand dossier, hors chronologie. */
export interface PageGrandDossier {
  essentiel: Essentiel | null;
  /** « Le fond » : acteurs, enjeux, N.B. historiques (même forme que L'essentiel). */
  fond: Essentiel | null;
  /** Affaires des 7 derniers jours, une par sujet (vue « du moment »). */
  affaires: Article[];
  /** Revues, think tanks et institutions, 90 jours. */
  analyses: Article[];
  favoris: Article[];
  /** Ses dossiers rattachés à ce grand dossier : sa thèse, ses indicateurs. */
  lecture: Dossier[];
  /** Fiches de risque pays du théâtre (absentes d'un Worker antérieur au 16/11/2026). */
  risques?: FicheRisque[];
}

export interface Precedents {
  contenu: string;
  modele: string;
  creeLe: string;
}

export interface PageArticles {
  articles: Article[];
  suivant: string | null;
}

export interface Source {
  id: string;
  nom: string;
  url: string;
  site: string | null;
  langue: string;
  type: string;
  payant: boolean;
  actif: boolean;
  derniereTentative: string | null;
  dernierSucces: string | null;
  derniereErreur: string | null;
  derniereErreurLe: string | null;
  echecsConsecutifs: number;
  dernierNb: number;
  articles7j: number;
  etat: 'ok' | 'vide' | 'limite' | 'panne' | 'inconnu';
}

export interface Briefing {
  date: string;
  modele: string;
  contenu: string;
  nbArticles: number;
  creeLe: string;
}

export interface Dossier {
  id: string;
  titre: string;
  etat: string;
  motsCles: string[];
  actif: boolean;
  these: string;
  indicateurs: string[];
  frontId: string | null;
  majLe: string;
}

export interface Note {
  id: string;
  texte: string;
  articleIds: string[];
  dossierId: string | null;
  pieceId: string | null;
  origine: 'app' | 'mcp' | string;
  creeLe: string;
  majLe: string;
}

export interface Piece {
  id: string;
  titre: string;
  these: string;
  statut: StatutPiece;
  articleIds: string[];
  brouillon: string;
  /** Jour de publication (AAAA-MM-JJ), seulement au statut « publie ». */
  publieLe: string | null;
  /** Où l'analyse a paru ('' si inconnu). */
  lien: string;
  creeLe: string;
  majLe: string;
}

/** Pièce publiée d'un autre membre (« Les autres »). */
export interface Publication extends Piece {
  auteur: string;
}

/** Compte, vu par MOH sur la page « Comptes ». */
export interface CompteVue {
  id: string;
  nom: string;
  role: 'admin' | 'membre' | 'visiteur';
  creeLe: string;
  dossiers: number;
  pieces: number;
  publiees: number;
  /** Adresses confirmées au briefing par mail, inscrites depuis ce compte. */
  abonnes: number;
}

export interface Abonnement {
  /** L'envoi de mails est configuré sur le Worker. */
  disponible: boolean;
  /** Compte partagé (visiteur) : aucune adresse n'est relue. */
  partage: boolean;
  /** Adresses inscrites depuis ce compte (vide pour un visiteur). */
  adresses: { email: string; confirme: boolean }[];
  message?: string;
}

export interface SortieIa {
  id: number;
  action: ActionAtelier;
  modele: string;
  contenu: string;
  creeLe: string;
}

export interface DetailPiece {
  piece: Piece;
  articles: Article[];
  notes: Note[];
  ia: SortieIa[];
}

export interface Traduction {
  titre: string;
  resume: string;
}

/** Un angle d'analyse proposé par la lecture de la semaine. */
export interface AngleHebdo {
  titre: string;
  these: string;
  /** Markdown (liens vers les sources). */
  pourquoi: string;
  contrePied: string;
  articleIds: string[];
  /** Idée de l'atelier née de cet angle. */
  pieceId: string | null;
}

export interface LectureHebdo {
  /** Lundi de la semaine (AAAA-MM-JJ). */
  semaine: string;
  debut: string;
  fin: string;
  contenu: string;
  angles: AngleHebdo[];
  modele: string;
  nbArticles: number;
  creeLe: string;
}

export interface Avis {
  cle: string;
  type: string;
  detail: string;
  verdict: 1 | -1;
  motifs: string[];
  commentaire: string;
  modele: string;
  majLe: string;
}

export interface BilanAvis {
  types: {
    type: string;
    utiles: number;
    inutiles: number;
    motifs: { motif: string; n: number }[];
  }[];
  derniersInutiles: Avis[];
}
