/** Dossiers suivis, notes et pièces (analyses en préparation). */
import type { DossierEntrant, NoteEntrante, PieceEntrante } from '@veille/shared';
import { jsonListe, maintenantIso, nouvelId } from './outils.ts';

// ── Dossiers ──────────────────────────────────────────────────────────

export interface DossierVue {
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

interface LigneDossier {
  id: string;
  titre: string;
  etat: string;
  mots_cles: string;
  actif: number;
  these: string;
  indicateurs: string;
  front_id: string | null;
  maj_le: string;
}

const versDossier = (l: LigneDossier): DossierVue => ({
  id: l.id,
  titre: l.titre,
  etat: l.etat,
  motsCles: jsonListe(l.mots_cles),
  actif: l.actif === 1,
  these: l.these ?? '',
  indicateurs: jsonListe(l.indicateurs),
  frontId: l.front_id ?? null,
  majLe: l.maj_le,
});

export async function listerDossiers(db: D1Database): Promise<DossierVue[]> {
  const { results } = await db.prepare('SELECT * FROM dossiers ORDER BY actif DESC, titre').all<LigneDossier>();
  return results.map(versDossier);
}

/** Dossiers actifs rattachés à un grand dossier du catalogue. */
export async function dossiersDuFront(db: D1Database, frontIds: string[]): Promise<DossierVue[]> {
  if (frontIds.length === 0) return [];
  const { results } = await db
    .prepare(`SELECT * FROM dossiers WHERE actif = 1 AND front_id IN (${frontIds.map(() => '?').join(',')}) ORDER BY titre`)
    .bind(...frontIds)
    .all<LigneDossier>();
  return results.map(versDossier);
}

export async function lireDossier(db: D1Database, id: string): Promise<DossierVue | null> {
  const l = await db.prepare('SELECT * FROM dossiers WHERE id = ?').bind(id).first<LigneDossier>();
  return l ? versDossier(l) : null;
}

export async function creerDossier(db: D1Database, d: DossierEntrant): Promise<DossierVue> {
  const id = nouvelId();
  const maintenant = maintenantIso();
  await db
    .prepare(
      'INSERT INTO dossiers (id, titre, etat, mots_cles, actif, these, indicateurs, front_id, cree_le, maj_le) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    )
    .bind(id, d.titre, d.etat, JSON.stringify(d.motsCles), d.actif ? 1 : 0, d.these, JSON.stringify(d.indicateurs), d.frontId, maintenant, maintenant)
    .run();
  return (await lireDossier(db, id)) as DossierVue;
}

export async function modifierDossier(db: D1Database, id: string, d: DossierEntrant): Promise<DossierVue | null> {
  const r = await db
    .prepare('UPDATE dossiers SET titre = ?, etat = ?, mots_cles = ?, actif = ?, these = ?, indicateurs = ?, front_id = ?, maj_le = ? WHERE id = ?')
    .bind(d.titre, d.etat, JSON.stringify(d.motsCles), d.actif ? 1 : 0, d.these, JSON.stringify(d.indicateurs), d.frontId, maintenantIso(), id)
    .run();
  return r.meta.changes ? lireDossier(db, id) : null;
}

export async function supprimerDossier(db: D1Database, id: string): Promise<boolean> {
  const [, r] = await db.batch([
    db.prepare('UPDATE notes SET dossier_id = NULL WHERE dossier_id = ?').bind(id),
    db.prepare('DELETE FROM dossiers WHERE id = ?').bind(id),
  ]);
  return (r?.meta.changes ?? 0) > 0;
}

// ── Notes ─────────────────────────────────────────────────────────────

export interface NoteVue {
  id: string;
  texte: string;
  articleIds: string[];
  dossierId: string | null;
  pieceId: string | null;
  origine: string;
  creeLe: string;
  majLe: string;
}

interface LigneNote {
  id: string;
  texte: string;
  article_ids: string;
  dossier_id: string | null;
  piece_id: string | null;
  origine: string;
  cree_le: string;
  maj_le: string;
}

const versNote = (l: LigneNote): NoteVue => ({
  id: l.id,
  texte: l.texte,
  articleIds: jsonListe(l.article_ids),
  dossierId: l.dossier_id,
  pieceId: l.piece_id,
  origine: l.origine,
  creeLe: l.cree_le,
  majLe: l.maj_le,
});

export interface FiltresNotes {
  dossier?: string | undefined;
  piece?: string | undefined;
  article?: string | undefined;
  limite?: number | undefined;
}

export async function listerNotes(db: D1Database, f: FiltresNotes = {}): Promise<NoteVue[]> {
  const conditions: string[] = [];
  const params: unknown[] = [];
  if (f.dossier) {
    conditions.push('dossier_id = ?');
    params.push(f.dossier);
  }
  if (f.piece) {
    conditions.push('piece_id = ?');
    params.push(f.piece);
  }
  if (f.article) {
    conditions.push('EXISTS (SELECT 1 FROM json_each(notes.article_ids) WHERE value = ?)');
    params.push(f.article);
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const { results } = await db
    .prepare(`SELECT * FROM notes ${where} ORDER BY cree_le DESC LIMIT ?`)
    .bind(...params, Math.min(f.limite ?? 200, 500))
    .all<LigneNote>();
  return results.map(versNote);
}

export async function creerNote(db: D1Database, n: NoteEntrante, origine: 'app' | 'mcp' = 'app'): Promise<NoteVue> {
  const id = nouvelId();
  const maintenant = maintenantIso();
  await db
    .prepare('INSERT INTO notes (id, texte, article_ids, dossier_id, piece_id, origine, cree_le, maj_le) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(id, n.texte, JSON.stringify(n.articleIds), n.dossierId, n.pieceId, origine, maintenant, maintenant)
    .run();
  const l = await db.prepare('SELECT * FROM notes WHERE id = ?').bind(id).first<LigneNote>();
  return versNote(l as LigneNote);
}

export async function modifierNote(db: D1Database, id: string, n: NoteEntrante): Promise<NoteVue | null> {
  const r = await db
    .prepare('UPDATE notes SET texte = ?, article_ids = ?, dossier_id = ?, piece_id = ?, maj_le = ? WHERE id = ?')
    .bind(n.texte, JSON.stringify(n.articleIds), n.dossierId, n.pieceId, maintenantIso(), id)
    .run();
  if (!r.meta.changes) return null;
  const l = await db.prepare('SELECT * FROM notes WHERE id = ?').bind(id).first<LigneNote>();
  return l ? versNote(l) : null;
}

export async function supprimerNote(db: D1Database, id: string): Promise<boolean> {
  const r = await db.prepare('DELETE FROM notes WHERE id = ?').bind(id).run();
  return r.meta.changes > 0;
}

// ── Pièces ────────────────────────────────────────────────────────────

export interface PieceVue {
  id: string;
  titre: string;
  these: string;
  statut: string;
  articleIds: string[];
  brouillon: string;
  publieLe: string | null;
  lien: string;
  creeLe: string;
  majLe: string;
}

interface LignePiece {
  id: string;
  titre: string;
  these: string;
  statut: string;
  article_ids: string;
  brouillon: string;
  publie_le: string | null;
  lien: string | null;
  cree_le: string;
  maj_le: string;
}

const versPiece = (l: LignePiece): PieceVue => ({
  id: l.id,
  titre: l.titre,
  these: l.these,
  statut: l.statut,
  articleIds: jsonListe(l.article_ids),
  brouillon: l.brouillon,
  publieLe: l.publie_le ?? null,
  lien: l.lien ?? '',
  creeLe: l.cree_le,
  majLe: l.maj_le,
});

export async function listerPieces(db: D1Database): Promise<PieceVue[]> {
  const { results } = await db.prepare('SELECT * FROM pieces ORDER BY maj_le DESC').all<LignePiece>();
  return results.map(versPiece);
}

export async function lirePiece(db: D1Database, id: string): Promise<PieceVue | null> {
  const l = await db.prepare('SELECT * FROM pieces WHERE id = ?').bind(id).first<LignePiece>();
  return l ? versPiece(l) : null;
}

/** Jour de publication à enregistrer : seulement au statut « publié » ; sinon effacé. */
const jourPublication = (p: PieceEntrante, existant: string | null, maintenant: string): string | null =>
  p.statut === 'publie' ? (p.publieLe ?? existant ?? maintenant.slice(0, 10)) : null;

export async function creerPiece(db: D1Database, p: PieceEntrante): Promise<PieceVue> {
  const id = nouvelId();
  const maintenant = maintenantIso();
  await db
    .prepare(
      'INSERT INTO pieces (id, titre, these, statut, article_ids, brouillon, publie_le, lien, cree_le, maj_le) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    )
    .bind(id, p.titre, p.these, p.statut, JSON.stringify(p.articleIds), p.brouillon, jourPublication(p, null, maintenant), p.lien, maintenant, maintenant)
    .run();
  return (await lirePiece(db, id)) as PieceVue;
}

export async function modifierPiece(db: D1Database, id: string, p: PieceEntrante): Promise<PieceVue | null> {
  const avant = await db.prepare('SELECT publie_le FROM pieces WHERE id = ?').bind(id).first<{ publie_le: string | null }>();
  if (!avant) return null;
  const maintenant = maintenantIso();
  await db
    .prepare('UPDATE pieces SET titre = ?, these = ?, statut = ?, article_ids = ?, brouillon = ?, publie_le = ?, lien = ?, maj_le = ? WHERE id = ?')
    .bind(p.titre, p.these, p.statut, JSON.stringify(p.articleIds), p.brouillon, jourPublication(p, avant.publie_le, maintenant), p.lien, maintenant, id)
    .run();
  return lirePiece(db, id);
}

export async function supprimerPiece(db: D1Database, id: string): Promise<boolean> {
  const [, , r] = await db.batch([
    db.prepare('UPDATE notes SET piece_id = NULL WHERE piece_id = ?').bind(id),
    db.prepare('DELETE FROM pieces_ia WHERE piece_id = ?').bind(id),
    db.prepare('DELETE FROM pieces WHERE id = ?').bind(id),
  ]);
  return (r?.meta.changes ?? 0) > 0;
}

export interface SortieIa {
  id: number;
  action: string;
  modele: string;
  contenu: string;
  creeLe: string;
}

export async function listerSortiesIa(db: D1Database, pieceId: string): Promise<SortieIa[]> {
  const { results } = await db
    .prepare('SELECT id, action, modele, contenu, cree_le AS creeLe FROM pieces_ia WHERE piece_id = ? ORDER BY cree_le DESC LIMIT 30')
    .bind(pieceId)
    .all<SortieIa>();
  return results;
}

export async function enregistrerSortieIa(db: D1Database, pieceId: string, action: string, modele: string, contenu: string): Promise<SortieIa> {
  const creeLe = maintenantIso();
  const r = await db
    .prepare('INSERT INTO pieces_ia (piece_id, action, modele, contenu, cree_le) VALUES (?, ?, ?, ?, ?)')
    .bind(pieceId, action, modele, contenu, creeLe)
    .run();
  return { id: Number(r.meta.last_row_id), action, modele, contenu, creeLe };
}
