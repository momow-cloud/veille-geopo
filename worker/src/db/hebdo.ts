/** Lecture de la semaine : une par semaine, en cache, avec ses angles d'analyse. */
import type { AngleHebdo } from '@veille/shared';
import { maintenantIso } from './outils.ts';

export interface AngleVue extends AngleHebdo {
  /** Pièce de l'atelier née de cet angle (null tant qu'il n'a pas servi). */
  pieceId: string | null;
}

export interface LectureHebdo {
  semaine: string;
  debut: string;
  fin: string;
  contenu: string;
  angles: AngleVue[];
  modele: string;
  nbArticles: number;
  creeLe: string;
}

interface Ligne {
  semaine: string;
  debut: string;
  fin: string;
  contenu: string;
  angles: string;
  modele: string;
  nb_articles: number;
  cree_le: string;
}

function lireAngles(json: string): AngleVue[] {
  try {
    const v = JSON.parse(json) as unknown;
    return Array.isArray(v)
      ? (v as AngleVue[]).map((a) => ({
          ...a,
          pieceId: a.pieceId ?? null,
          articleIds: a.articleIds ?? [],
        }))
      : [];
  } catch {
    return [];
  }
}

const versLecture = (l: Ligne): LectureHebdo => ({
  semaine: l.semaine,
  debut: l.debut,
  fin: l.fin,
  contenu: l.contenu,
  angles: lireAngles(l.angles),
  modele: l.modele,
  nbArticles: l.nb_articles,
  creeLe: l.cree_le,
});

/** Lundi (AAAA-MM-JJ) de la semaine d'un jour donné. */
export function lundiDe(jour: string): string {
  const ms = Date.parse(`${jour}T00:00:00Z`);
  const decalage = (new Date(ms).getUTCDay() + 6) % 7;
  return new Date(ms - decalage * 86_400_000).toISOString().slice(0, 10);
}

/**
 * Clé de la synthèse des visiteurs (sans dossiers ni pièces, à la manière de Diploweb).
 * Jusqu'au 05/12/2026 c'était 'public', avec la lecture d'analyste : ces lignes ne sont plus lues.
 */
export const HEBDO_PUBLIC = 'synthese';

export async function lireHebdo(db: D1Database, compte: string, semaine: string): Promise<LectureHebdo | null> {
  const l = await db.prepare('SELECT * FROM hebdos WHERE semaine = ? AND compte_id = ?').bind(semaine, compte).first<Ligne>();
  return l ? versLecture(l) : null;
}

/** Semaines déjà lues, la plus récente d'abord. */
export async function semainesLues(db: D1Database, compte: string, limite = 26): Promise<string[]> {
  const { results } = await db
    .prepare('SELECT semaine FROM hebdos WHERE compte_id = ? ORDER BY semaine DESC LIMIT ?')
    .bind(compte, limite)
    .all<{ semaine: string }>();
  return results.map((r) => r.semaine);
}

export async function enregistrerHebdo(
  db: D1Database,
  compte: string,
  h: {
    semaine: string;
    debut: string;
    fin: string;
    contenu: string;
    angles: AngleHebdo[];
    modele: string;
    nbArticles: number;
  },
): Promise<LectureHebdo> {
  const lecture: LectureHebdo = {
    ...h,
    angles: h.angles.map((a) => ({ ...a, pieceId: null })),
    creeLe: maintenantIso(),
  };
  await db
    .prepare(
      `INSERT INTO hebdos (semaine, debut, fin, contenu, angles, modele, nb_articles, cree_le, compte_id) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
       ON CONFLICT (semaine, compte_id) DO UPDATE SET debut = ?2, fin = ?3, contenu = ?4, angles = ?5, modele = ?6, nb_articles = ?7, cree_le = ?8`,
    )
    .bind(
      lecture.semaine,
      lecture.debut,
      lecture.fin,
      lecture.contenu,
      JSON.stringify(lecture.angles),
      lecture.modele,
      lecture.nbArticles,
      lecture.creeLe,
      compte,
    )
    .run();
  return lecture;
}

export async function lierAngle(db: D1Database, compte: string, semaine: string, angles: AngleVue[]): Promise<void> {
  await db.prepare('UPDATE hebdos SET angles = ? WHERE semaine = ? AND compte_id = ?').bind(JSON.stringify(angles), semaine, compte).run();
}
