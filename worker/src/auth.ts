/**
 * Authentification mono-utilisateur :
 * - l'app : phrase de passe → cookie de session signé (HMAC), valable 90 jours ;
 * - le collecteur : jeton Bearer INGEST_TOKEN ;
 * - les clients MCP : jeton Bearer MCP_TOKEN.
 */
import type { Context, MiddlewareHandler } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import type { Contexte } from './env.ts';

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

export async function creerJetonSession(secret: string, maintenant = Date.now()): Promise<string> {
  const expiration = maintenant + DUREE_SESSION_MS;
  return `${expiration}.${await hmac(secret, `v1.${expiration}`)}`;
}

export async function verifierJetonSession(secret: string, jeton: string | undefined, maintenant = Date.now()): Promise<boolean> {
  if (!jeton) return false;
  const [expiration, signature] = jeton.split('.');
  if (!expiration || !signature || !/^\d+$/.test(expiration)) return false;
  if (Number(expiration) < maintenant) return false;
  return egauxSecurise(signature, await hmac(secret, `v1.${expiration}`));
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
  if (!(await verifierJetonSession(c.env.SESSION_SECRET, getCookie(c, NOM_COOKIE)))) {
    return c.json({ erreur: 'non connecté' }, 401);
  }
  c.set('authentifie', true);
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
  if (attendue.length < 12 || !(await egauxSecurise(phrase, attendue))) {
    await db
      .prepare('INSERT INTO tentatives_connexion (cle, nb) VALUES (?, 1) ON CONFLICT (cle) DO UPDATE SET nb = nb + 1')
      .bind(cle)
      .run();
    return c.json({ erreur: 'Phrase de passe incorrecte.' }, 401);
  }
  // Ménage des compteurs des heures passées.
  await db.prepare('DELETE FROM tentatives_connexion WHERE cle NOT LIKE ?').bind(`%:${cle.split(':').pop()}`).run();
  setCookie(c, NOM_COOKIE, await creerJetonSession(c.env.SESSION_SECRET), {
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
  return c.json({ connecte: await verifierJetonSession(c.env.SESSION_SECRET, getCookie(c, NOM_COOKIE)) });
}
