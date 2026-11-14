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
