/**
 * Briefing par mail : une adresse par compte, confirmée par un lien avant tout envoi.
 * Le jeton (aléatoire, dans les liens des mails) suffit à confirmer ou à se désinscrire sans session.
 */
import { z } from 'zod';
import { maintenantIso } from './outils.ts';

export const abonnementSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(254)
    .regex(/^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[a-z]{2,}$/i, 'Adresse mail invalide.'),
});

/** Délai avant de pouvoir redemander un mail de confirmation (le quota d'envoi est de 300 par jour). */
export const DELAI_CONFIRMATION_MS = 2 * 60_000;

export interface Abonnement {
  email: string;
  jeton: string;
  demandeLe: string;
  confirmeLe: string | null;
}

const COLONNES = 'email, jeton, demande_le AS demandeLe, confirme_le AS confirmeLe';

export function lireAbonnement(db: D1Database, compteId: string): Promise<Abonnement | null> {
  return db.prepare(`SELECT ${COLONNES} FROM abonnements WHERE compte_id = ?`).bind(compteId).first<Abonnement>();
}

const nouveauJeton = (): string => {
  const octets = crypto.getRandomValues(new Uint8Array(24));
  return btoa(String.fromCharCode(...octets)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

/**
 * Enregistre (ou change) l'adresse, en attente de confirmation. Même adresse déjà confirmée :
 * rien ne change. Rend `trop_tot` si une confirmation vient de partir.
 */
export async function demanderAbonnement(
  db: D1Database,
  compteId: string,
  email: string,
  maintenant = Date.now(),
): Promise<{ abonnement: Abonnement; aConfirmer: boolean } | 'trop_tot'> {
  const existant = await lireAbonnement(db, compteId);
  if (existant?.email === email && existant.confirmeLe) return { abonnement: existant, aConfirmer: false };
  if (existant?.email === email && maintenant - Date.parse(existant.demandeLe) < DELAI_CONFIRMATION_MS) return 'trop_tot';
  const abonnement: Abonnement = { email, jeton: nouveauJeton(), demandeLe: new Date(maintenant).toISOString(), confirmeLe: null };
  await db
    .prepare(
      `INSERT INTO abonnements (compte_id, email, jeton, demande_le, confirme_le) VALUES (?, ?, ?, ?, NULL)
       ON CONFLICT (compte_id) DO UPDATE SET email = excluded.email, jeton = excluded.jeton,
         demande_le = excluded.demande_le, confirme_le = NULL`,
    )
    .bind(compteId, abonnement.email, abonnement.jeton, abonnement.demandeLe)
    .run();
  return { abonnement, aConfirmer: true };
}

/** Confirme l'adresse du jeton. Rend l'adresse, ou null si le jeton est inconnu. */
export async function confirmerAbonnement(db: D1Database, jeton: string): Promise<string | null> {
  const ligne = await db
    .prepare('UPDATE abonnements SET confirme_le = COALESCE(confirme_le, ?) WHERE jeton = ? RETURNING email')
    .bind(maintenantIso(), jeton)
    .first<{ email: string }>();
  return ligne?.email ?? null;
}

/** Désinscription par le lien d'un mail. Rend l'adresse retirée, ou null. */
export async function desinscrireParJeton(db: D1Database, jeton: string): Promise<string | null> {
  const ligne = await db.prepare('DELETE FROM abonnements WHERE jeton = ? RETURNING email').bind(jeton).first<{ email: string }>();
  return ligne?.email ?? null;
}

export async function desinscrire(db: D1Database, compteId: string): Promise<void> {
  await db.prepare('DELETE FROM abonnements WHERE compte_id = ?').bind(compteId).run();
}

export interface Destinataire {
  compteId: string;
  email: string;
  jeton: string;
}

/**
 * Abonnés confirmés à qui le briefing de `date` n'est pas encore parti. Version publique : les
 * visiteurs ; version commune : MOH et les membres (ce que chacun lit dans l'app).
 */
export async function destinataires(db: D1Database, date: string, publique: boolean): Promise<Destinataire[]> {
  const { results } = await db
    .prepare(
      `SELECT a.compte_id AS compteId, a.email, a.jeton
       FROM abonnements a JOIN comptes c ON c.id = a.compte_id
       WHERE a.confirme_le IS NOT NULL AND (c.role = 'visiteur') = ?
         AND NOT EXISTS (SELECT 1 FROM envois_briefing e WHERE e.compte_id = a.compte_id AND e.date = ?)`,
    )
    .bind(publique ? 1 : 0, date)
    .all<Destinataire>();
  return results;
}

export async function noterEnvoi(db: D1Database, compteId: string, date: string): Promise<void> {
  await db
    .prepare('INSERT OR IGNORE INTO envois_briefing (compte_id, date, envoye_le) VALUES (?, ?, ?)')
    .bind(compteId, date, maintenantIso())
    .run();
}
