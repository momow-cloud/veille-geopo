/**
 * Comptes : MOH (admin, phrase = secret APP_PASSPHRASE), membres et visiteurs (phrases en base,
 * sous forme d'empreinte HMAC). La phrase seule désigne le compte : deux comptes ne peuvent pas
 * partager une phrase.
 */
import { z } from 'zod';
import { egauxSecurise, empreintePhrase, ID_ADMIN, LONGUEUR_MIN_PHRASE } from '../auth.ts';
import type { Compte, Env } from '../env.ts';
import { maintenantIso, nouvelId } from './outils.ts';

export interface CompteVue extends Compte {
  creeLe: string;
  dossiers: number;
  pieces: number;
  publiees: number;
  /** Adresses confirmées inscrites au briefing par mail depuis ce compte (un nombre : rien des adresses). */
  abonnes: number;
}

const phrase = z.string().min(LONGUEUR_MIN_PHRASE, `La phrase de passe doit faire au moins ${LONGUEUR_MIN_PHRASE} caractères.`).max(200);

export const nouveauCompteSchema = z.object({
  nom: z.string().trim().min(1).max(60),
  role: z.enum(['membre', 'visiteur']),
  phrase,
});

export const majCompteSchema = z.object({
  nom: z.string().trim().min(1).max(60).optional(),
  phrase: phrase.optional(),
});

export async function listerComptes(db: D1Database): Promise<CompteVue[]> {
  const { results } = await db
    .prepare(
      `SELECT c.id, c.nom, c.role, c.cree_le AS creeLe,
         (SELECT COUNT(*) FROM dossiers d WHERE d.compte_id = c.id) AS dossiers,
         (SELECT COUNT(*) FROM pieces p WHERE p.compte_id = c.id) AS pieces,
         (SELECT COUNT(*) FROM pieces p WHERE p.compte_id = c.id AND p.statut = 'publie') AS publiees,
         (SELECT COUNT(*) FROM abonnements a WHERE a.compte_id = c.id AND a.confirme_le IS NOT NULL) AS abonnes
       FROM comptes c
       ORDER BY CASE c.role WHEN 'admin' THEN 0 WHEN 'membre' THEN 1 ELSE 2 END, c.nom COLLATE NOCASE`,
    )
    .all<CompteVue>();
  return results;
}

type Erreur = { erreur: string };

/** Refuse une phrase déjà prise (par un compte ou par MOH). */
async function verifierPhrase(env: Env, valeur: string, sauf?: string): Promise<string | Erreur> {
  if (env.APP_PASSPHRASE && (await egauxSecurise(valeur, env.APP_PASSPHRASE))) return { erreur: 'Cette phrase de passe est déjà utilisée.' };
  const empreinte = await empreintePhrase(env.SESSION_SECRET, valeur);
  const prise = await env.DB.prepare('SELECT id FROM comptes WHERE empreinte = ?').bind(empreinte).first<string>('id');
  if (prise && prise !== sauf) return { erreur: 'Cette phrase de passe est déjà utilisée.' };
  return empreinte;
}

export async function creerCompte(env: Env, d: z.infer<typeof nouveauCompteSchema>): Promise<CompteVue | Erreur> {
  const empreinte = await verifierPhrase(env, d.phrase);
  if (typeof empreinte !== 'string') return empreinte;
  const id = nouvelId();
  await env.DB.prepare('INSERT INTO comptes (id, nom, role, empreinte, cree_le) VALUES (?, ?, ?, ?, ?)')
    .bind(id, d.nom, d.role, empreinte, maintenantIso())
    .run();
  return (await listerComptes(env.DB)).find((c) => c.id === id) as CompteVue;
}

/** Renommer, ou changer la phrase (pas celle de MOH : c'est un secret du Worker). */
export async function modifierCompte(env: Env, id: string, d: z.infer<typeof majCompteSchema>): Promise<CompteVue | Erreur | null> {
  const existant = await env.DB.prepare('SELECT id FROM comptes WHERE id = ?').bind(id).first<string>('id');
  if (!existant) return null;
  if (d.phrase && id === ID_ADMIN)
    return {
      erreur: 'Ta phrase se change par « wrangler secret put APP_PASSPHRASE ».',
    };
  const instructions: D1PreparedStatement[] = [];
  if (d.nom) instructions.push(env.DB.prepare('UPDATE comptes SET nom = ? WHERE id = ?').bind(d.nom, id));
  if (d.phrase) {
    const empreinte = await verifierPhrase(env, d.phrase, id);
    if (typeof empreinte !== 'string') return empreinte;
    instructions.push(env.DB.prepare('UPDATE comptes SET empreinte = ? WHERE id = ?').bind(empreinte, id));
  }
  if (instructions.length) await env.DB.batch(instructions);
  return (await listerComptes(env.DB)).find((c) => c.id === id) ?? null;
}

/** Supprime un compte et tout ce qu'il a écrit (dossiers, notes, pièces, favoris, lectures). Jamais MOH. */
export async function supprimerCompte(db: D1Database, id: string): Promise<boolean> {
  if (id === ID_ADMIN) return false;
  const existe = await db.prepare('SELECT id FROM comptes WHERE id = ?').bind(id).first<string>('id');
  if (!existe) return false;
  await db.batch([
    db.prepare('DELETE FROM pieces_ia WHERE piece_id IN (SELECT id FROM pieces WHERE compte_id = ?)').bind(id),
    db.prepare('DELETE FROM notes WHERE compte_id = ?').bind(id),
    db.prepare('DELETE FROM pieces WHERE compte_id = ?').bind(id),
    db.prepare('DELETE FROM dossiers WHERE compte_id = ?').bind(id),
    db.prepare('DELETE FROM favoris WHERE compte_id = ?').bind(id),
    db.prepare('DELETE FROM hebdos WHERE compte_id = ?').bind(id),
    db.prepare('DELETE FROM envois_briefing WHERE email IN (SELECT email FROM abonnements WHERE compte_id = ?)').bind(id),
    db.prepare('DELETE FROM abonnements WHERE compte_id = ?').bind(id),
    db.prepare('UPDATE articles SET favori = EXISTS (SELECT 1 FROM favoris f WHERE f.article_id = articles.id) WHERE favori = 1'),
    db.prepare('DELETE FROM comptes WHERE id = ?').bind(id),
  ]);
  return true;
}
