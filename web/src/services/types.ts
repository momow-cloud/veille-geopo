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
  etat: 'ok' | 'vide' | 'panne' | 'inconnu';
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
  creeLe: string;
  majLe: string;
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
