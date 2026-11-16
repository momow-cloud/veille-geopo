/** Fiches de risque pays (une par pays, remplacée à chaque nouveau dépôt). */
import type { FicheRisque, NoteRisque } from '@veille/shared';
import { jsonListe, maintenantIso } from './outils.ts';

interface Ligne {
  pays: string;
  nom: string;
  organisme: string;
  date_fiche: string;
  notes: string;
  tendance: string;
  points: string;
  lien: string;
  modele: string;
  cree_le: string;
  maj_le: string;
}

export function lireNotesRisque(valeur: string): NoteRisque[] {
  try {
    const v = JSON.parse(valeur) as unknown;
    return Array.isArray(v)
      ? v.filter((n): n is NoteRisque => typeof n?.libelle === 'string' && typeof n?.valeur === 'string')
      : [];
  } catch {
    return [];
  }
}

const versFiche = (l: Ligne): FicheRisque => ({
  pays: l.pays,
  nom: l.nom,
  organisme: l.organisme,
  dateFiche: l.date_fiche,
  notes: lireNotesRisque(l.notes),
  tendance: l.tendance,
  points: jsonListe(l.points),
  lien: l.lien,
  modele: l.modele,
  creeLe: l.cree_le,
  majLe: l.maj_le,
});

/** Toutes les fiches, ou celles des pays demandés (codes ISO alpha-3), par nom de pays. */
export async function listerRisques(db: D1Database, pays?: string[]): Promise<FicheRisque[]> {
  if (pays && pays.length === 0) return [];
  const filtre = pays ? ` WHERE pays IN (${pays.map(() => '?').join(',')})` : '';
  const { results } = await db
    .prepare(`SELECT * FROM risques_pays${filtre} ORDER BY nom COLLATE NOCASE`)
    .bind(...(pays ?? []))
    .all<Ligne>();
  return results.map(versFiche);
}

export async function enregistrerRisque(
  db: D1Database,
  f: Omit<FicheRisque, 'creeLe' | 'majLe'>,
): Promise<FicheRisque> {
  const maintenant = maintenantIso();
  await db
    .prepare(
      `INSERT INTO risques_pays (pays, nom, organisme, date_fiche, notes, tendance, points, lien, modele, cree_le, maj_le)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (pays) DO UPDATE SET nom = excluded.nom, organisme = excluded.organisme, date_fiche = excluded.date_fiche,
         notes = excluded.notes, tendance = excluded.tendance, points = excluded.points,
         lien = CASE WHEN excluded.lien = '' THEN risques_pays.lien ELSE excluded.lien END,
         modele = excluded.modele, maj_le = excluded.maj_le`,
    )
    .bind(f.pays, f.nom, f.organisme, f.dateFiche, JSON.stringify(f.notes), f.tendance, JSON.stringify(f.points), f.lien, f.modele, maintenant, maintenant)
    .run();
  const [fiche] = await listerRisques(db, [f.pays]);
  return fiche!;
}

export async function modifierRisque(db: D1Database, pays: string, maj: { lien?: string | undefined; dateFiche?: string | undefined }): Promise<FicheRisque | null> {
  const champs: string[] = [];
  const valeurs: string[] = [];
  if (maj.lien !== undefined) {
    champs.push('lien = ?');
    valeurs.push(maj.lien);
  }
  if (maj.dateFiche !== undefined) {
    champs.push('date_fiche = ?');
    valeurs.push(maj.dateFiche);
  }
  if (champs.length) {
    await db
      .prepare(`UPDATE risques_pays SET ${champs.join(', ')}, maj_le = ? WHERE pays = ?`)
      .bind(...valeurs, maintenantIso(), pays)
      .run();
  }
  const [fiche] = await listerRisques(db, [pays]);
  return fiche ?? null;
}

export async function supprimerRisque(db: D1Database, pays: string): Promise<boolean> {
  const r = await db.prepare('DELETE FROM risques_pays WHERE pays = ?').bind(pays).run();
  return (r.meta.changes ?? 0) > 0;
}
