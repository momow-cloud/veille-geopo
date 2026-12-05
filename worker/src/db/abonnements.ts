/**
 * Briefing par mail : un abonnement par adresse (plusieurs personnes partagent le compte visiteur).
 * L'adresse est confirmée par un lien avant tout envoi. Le jeton (aléatoire, dans les liens des
 * mails) suffit à confirmer ou à se désinscrire sans session. Un compte visiteur ne relit jamais
 * les adresses inscrites : il ne voit que le formulaire.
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

/** Délai avant de pouvoir redemander un mail de confirmation pour la même adresse. */
export const DELAI_CONFIRMATION_MS = 2 * 60_000;
/** Au plus tant de demandes par compte sur dix minutes (un compte partagé ne doit pas servir à arroser). */
export const DEMANDES_MAX_10_MIN = 5;

export interface Abonnement {
  email: string;
  jeton: string;
  compteId: string;
  demandeLe: string;
  confirmeLe: string | null;
}

const COLONNES = 'email, jeton, compte_id AS compteId, demande_le AS demandeLe, confirme_le AS confirmeLe';

export async function abonnementsDuCompte(db: D1Database, compteId: string): Promise<Abonnement[]> {
  const { results } = await db.prepare(`SELECT ${COLONNES} FROM abonnements WHERE compte_id = ? ORDER BY email`).bind(compteId).all<Abonnement>();
  return results;
}

export function abonnementParEmail(db: D1Database, email: string): Promise<Abonnement | null> {
  return db.prepare(`SELECT ${COLONNES} FROM abonnements WHERE email = ?`).bind(email).first<Abonnement>();
}

const nouveauJeton = (): string => {
  const octets = crypto.getRandomValues(new Uint8Array(24));
  return btoa(String.fromCharCode(...octets)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

export type ResultatDemande = { aConfirmer: Abonnement } | 'deja_inscrite' | 'trop_tot' | 'trop_de_demandes';

/**
 * Inscrit l'adresse, en attente de confirmation. Déjà confirmée : rien ne change (et l'appelant
 * ne doit pas le dire à un visiteur). Une demande en attente est reprise par le nouveau compte.
 */
export async function demanderAbonnement(db: D1Database, compteId: string, email: string, maintenant = Date.now()): Promise<ResultatDemande> {
  const existant = await abonnementParEmail(db, email);
  if (existant?.confirmeLe) return 'deja_inscrite';
  if (existant && maintenant - Date.parse(existant.demandeLe) < DELAI_CONFIRMATION_MS) return 'trop_tot';
  const recentes = await db
    .prepare('SELECT COUNT(*) AS n FROM abonnements WHERE compte_id = ? AND confirme_le IS NULL AND demande_le > ?')
    .bind(compteId, new Date(maintenant - 10 * 60_000).toISOString())
    .first<number>('n');
  if ((recentes ?? 0) >= DEMANDES_MAX_10_MIN) return 'trop_de_demandes';
  const abonnement: Abonnement = { email, jeton: nouveauJeton(), compteId, demandeLe: new Date(maintenant).toISOString(), confirmeLe: null };
  await db.batch([
    db.prepare('DELETE FROM abonnements WHERE email = ?').bind(email),
    db
      .prepare('INSERT INTO abonnements (jeton, email, compte_id, demande_le, confirme_le) VALUES (?, ?, ?, ?, NULL)')
      .bind(abonnement.jeton, abonnement.email, abonnement.compteId, abonnement.demandeLe),
  ]);
  return { aConfirmer: abonnement };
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

/** Désinscription depuis l'app (comptes personnels seulement) : l'adresse doit être à ce compte. */
export async function desinscrireAdresse(db: D1Database, compteId: string, email: string): Promise<boolean> {
  const r = await db.prepare('DELETE FROM abonnements WHERE compte_id = ? AND email = ?').bind(compteId, email).run();
  return r.meta.changes > 0;
}

export interface Destinataire {
  email: string;
  jeton: string;
}

/**
 * Abonnés confirmés à qui le briefing de `date` n'est pas encore parti. Version publique : les
 * adresses inscrites depuis un compte visiteur ; version commune : depuis le compte de MOH ou d'un membre.
 */
export async function destinataires(db: D1Database, date: string, publique: boolean): Promise<Destinataire[]> {
  const { results } = await db
    .prepare(
      `SELECT a.email, a.jeton
       FROM abonnements a JOIN comptes c ON c.id = a.compte_id
       WHERE a.confirme_le IS NOT NULL AND (c.role = 'visiteur') = ?
         AND NOT EXISTS (SELECT 1 FROM envois_briefing e WHERE e.email = a.email AND e.date = ?)`,
    )
    .bind(publique ? 1 : 0, date)
    .all<Destinataire>();
  return results;
}

/** Le briefing de cette adresse est-il la version publique (inscrite depuis un compte visiteur) ? */
export async function versionPublique(db: D1Database, a: Abonnement): Promise<boolean> {
  const role = await db.prepare('SELECT role FROM comptes WHERE id = ?').bind(a.compteId).first<string>('role');
  return role !== 'admin' && role !== 'membre';
}

/** Réserve l'envoi (adresse, clé) : false s'il a déjà eu lieu. */
export async function reserverEnvoi(db: D1Database, email: string, cle: string): Promise<boolean> {
  const r = await db.prepare('INSERT OR IGNORE INTO envois_briefing (email, date, envoye_le) VALUES (?, ?, ?)').bind(email, cle, maintenantIso()).run();
  return r.meta.changes > 0;
}

export async function annulerEnvoi(db: D1Database, email: string, cle: string): Promise<void> {
  await db.prepare('DELETE FROM envois_briefing WHERE email = ? AND date = ?').bind(email, cle).run();
}
