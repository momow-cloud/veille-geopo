/**
 * Authentification :
 * - l'app : phrase de passe → compte (admin, membre ou visiteur) → cookie de session signé
 *   (HMAC), valable 90 jours. La phrase seule désigne le compte : pas de nom d'utilisateur ;
 * - le collecteur : jeton Bearer INGEST_TOKEN ;
 * - les clients MCP : jeton Bearer MCP_TOKEN.
 */
import type { Context, MiddlewareHandler } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import type { Compte, Contexte, Role } from './env.ts';

export const NOM_COOKIE = 'veille_session';
const DUREE_SESSION_MS = 90 * 86_400_000;
const MAX_ECHECS_PAR_HEURE = 10;

const encodeur = new TextEncoder();

function base64url(octets: ArrayBuffer): string {
  return btoa(String.fromCharCode(...new Uint8Array(octets)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

async function hmac(secret: string, message: string): Promise<string> {
  const cle = await crypto.subtle.importKey('raw', encodeur.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return base64url(await crypto.subtle.sign('HMAC', cle, encodeur.encode(message)));
}

/** Comparaison à temps constant : on compare les HMAC des deux valeurs. */
export async function egauxSecurise(a: string, b: string, secret = 'comparaison'): Promise<boolean> {
  const [ha, hb] = await Promise.all([hmac(secret, a), hmac(secret, b)]);
  let difference = ha.length ^ hb.length;
  for (let i = 0; i < Math.min(ha.length, hb.length); i++) difference |= ha.charCodeAt(i) ^ hb.charCodeAt(i);
  return difference === 0;
}

/** Identifiant du compte de MOH : sa phrase est le secret APP_PASSPHRASE. */
export const ID_ADMIN = 'admin';
/** Longueur minimale d'une phrase de passe. */
export const LONGUEUR_MIN_PHRASE = 12;

/** Jeton v2 : « v2.<compte>.<expiration>.<signature> ». */
export async function creerJetonSession(secret: string, compteId = ID_ADMIN, maintenant = Date.now()): Promise<string> {
  const expiration = maintenant + DUREE_SESSION_MS;
  return `v2.${compteId}.${expiration}.${await hmac(secret, `v2.${compteId}.${expiration}`)}`;
}

/** Identifiant du compte du jeton, ou null. Les jetons v1 (avant les comptes) sont ceux de MOH. */
export async function lireJetonSession(secret: string, jeton: string | undefined, maintenant = Date.now()): Promise<string | null> {
  if (!jeton) return null;
  const morceaux = jeton.split('.');
  let compteId: string;
  let expiration: string | undefined;
  let signature: string | undefined;
  let signe: string;
  if (morceaux[0] === 'v2' && morceaux.length === 4) {
    compteId = morceaux[1] ?? '';
    [, , expiration, signature] = morceaux;
    signe = `v2.${compteId}.${expiration}`;
  } else if (morceaux.length === 2) {
    compteId = ID_ADMIN;
    [expiration, signature] = morceaux;
    signe = `v1.${expiration}`;
  } else return null;
  if (!compteId || !expiration || !signature || !/^\d+$/.test(expiration)) return null;
  if (Number(expiration) < maintenant) return null;
  return (await egauxSecurise(signature, await hmac(secret, signe))) ? compteId : null;
}

export async function verifierJetonSession(secret: string, jeton: string | undefined, maintenant = Date.now()): Promise<boolean> {
  return (await lireJetonSession(secret, jeton, maintenant)) !== null;
}

/** Empreinte d'une phrase de passe (déterministe : on retrouve le compte sans nom d'utilisateur). */
export const empreintePhrase = (secret: string, phrase: string): Promise<string> => hmac(secret, `phrase.v1.${phrase}`);

export async function lireCompte(db: D1Database, id: string): Promise<Compte | null> {
  return db.prepare('SELECT id, nom, role FROM comptes WHERE id = ?').bind(id).first<Compte>();
}

async function compteDeLaSession(c: Context<Contexte>): Promise<Compte | null> {
  const id = await lireJetonSession(c.env.SESSION_SECRET, getCookie(c, NOM_COOKIE));
  return id ? lireCompte(c.env.DB, id) : null;
}

function jetonBearer(c: Context): string | undefined {
  const entete = c.req.header('authorization') ?? '';
  return entete.startsWith('Bearer ') ? entete.slice(7).trim() : undefined;
}

export async function bearerValide(c: Context, attendu: string | undefined, fourni = jetonBearer(c)): Promise<boolean> {
  if (!attendu || attendu.length < 16 || !fourni) return false;
  return egauxSecurise(fourni, attendu);
}

/** Exige un cookie de session valide (routes de l'app). */
export const exigerSession: MiddlewareHandler<Contexte> = async (c, suite) => {
  // Un compte supprimé perd sa session à la requête suivante.
  const compte = await compteDeLaSession(c);
  if (!compte) return c.json({ erreur: 'non connecté' }, 401);
  c.set('authentifie', true);
  c.set('compte', compte);
  await suite();
};

/**
 * Ce qu'un visiteur peut appeler : lecture du fil, du briefing (version sans dossiers), du
 * catalogue, de la carte, de la semaine et des grands dossiers. Tout le reste : 403.
 * Chemins sans le préfixe /api.
 */
const PERMIS_VISITEUR: [string, RegExp][] = [
  ['GET', /^\/(articles|articles\/par-ids|jalons\/comptes|hebdo|risques|sources|etat|briefings|briefings\/[^/]+)$/],
  ['GET', /^\/sujets\/[^/]+(\/precedents)?$/],
  ['GET', /^\/articles\/[^/]+\/texte$/],
  ['GET', /^\/fronts\/[^/]+\/(jalons|page)$/],
  ['POST', /^\/(catalogue\/comptes|traductions|hebdo)$/],
  // Briefing par mail : s'inscrire, recevoir celui du jour. Pas de DELETE : le compte est partagé,
  // un visiteur se désinscrit par le lien de ses mails.
  ['GET', /^\/abonnement$/],
  ['PUT', /^\/abonnement$/],
  ['POST', /^\/abonnement\/envoi$/],
];

/** Réservé à MOH : gestion des comptes, avis sur les sorties IA (ils règlent ses prompts). */
const RESERVE_ADMIN = /^\/(comptes|avis)(\/|$)/;

export function permis(role: Role, methode: string, chemin: string): boolean {
  if (role === 'admin') return true;
  if (RESERVE_ADMIN.test(chemin)) return false;
  if (role === 'membre') return true;
  const m = methode === 'HEAD' ? 'GET' : methode;
  return PERMIS_VISITEUR.some(([verbe, motif]) => verbe === m && motif.test(chemin));
}

/** À placer après exigerSession, sur les routes de /api. */
export const exigerDroits: MiddlewareHandler<Contexte> = async (c, suite) => {
  const chemin = c.req.path.replace(/^\/api(?=\/)/, '');
  if (!permis(c.get('compte').role, c.req.method, chemin)) return c.json({ erreur: 'accès réservé' }, 403);
  await suite();
};

/** Exige le jeton du collecteur. */
export const exigerJetonIngestion: MiddlewareHandler<Contexte> = async (c, suite) => {
  if (!(await bearerValide(c, c.env.INGEST_TOKEN))) return c.json({ erreur: 'jeton invalide' }, 401);
  await suite();
};

function cleTentatives(c: Context): string {
  const ip = c.req.header('cf-connecting-ip') ?? 'local';
  return `${ip}:${new Date().toISOString().slice(0, 13)}`;
}

export async function connexion(c: Context<Contexte>): Promise<Response> {
  const corps = (await c.req.json().catch(() => ({}))) as { phrase?: unknown };
  const db = c.env.DB;
  const cle = cleTentatives(c);
  const deja = await db.prepare('SELECT nb FROM tentatives_connexion WHERE cle = ?').bind(cle).first<number>('nb');
  if ((deja ?? 0) >= MAX_ECHECS_PAR_HEURE) {
    return c.json({ erreur: 'Trop de tentatives. Réessaie dans une heure.' }, 429);
  }
  const phrase = typeof corps.phrase === 'string' ? corps.phrase : '';
  const attendue = c.env.APP_PASSPHRASE ?? '';
  let compteId: string | null = null;
  if (attendue.length >= LONGUEUR_MIN_PHRASE && (await egauxSecurise(phrase, attendue))) compteId = ID_ADMIN;
  else if (phrase.length >= LONGUEUR_MIN_PHRASE) {
    compteId =
      (await db
        .prepare('SELECT id FROM comptes WHERE empreinte = ? AND role <> ?')
        .bind(await empreintePhrase(c.env.SESSION_SECRET, phrase), 'admin')
        .first<string>('id')) ?? null;
  }
  if (!compteId) {
    await db
      .prepare('INSERT INTO tentatives_connexion (cle, nb) VALUES (?, 1) ON CONFLICT (cle) DO UPDATE SET nb = nb + 1')
      .bind(cle)
      .run();
    return c.json({ erreur: 'Phrase de passe incorrecte.' }, 401);
  }
  // Ménage des compteurs des heures passées.
  await db.prepare('DELETE FROM tentatives_connexion WHERE cle NOT LIKE ?').bind(`%:${cle.split(':').pop()}`).run();
  setCookie(c, NOM_COOKIE, await creerJetonSession(c.env.SESSION_SECRET, compteId), {
    httpOnly: true,
    secure: new URL(c.req.url).protocol === 'https:',
    sameSite: 'Strict',
    path: '/',
    maxAge: DUREE_SESSION_MS / 1000,
  });
  return c.json({ ok: true });
}

export function deconnexion(c: Context<Contexte>): Response {
  deleteCookie(c, NOM_COOKIE, { path: '/' });
  return c.json({ ok: true });
}

export async function etatSession(c: Context<Contexte>): Promise<Response> {
  const compte = await compteDeLaSession(c);
  return c.json(compte ? { connecte: true, compte } : { connecte: false });
}
