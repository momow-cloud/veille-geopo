/**
 * Lecture d'un article dans le panneau : la page est récupérée au clic, jamais en tâche de fond,
 * et rien n'entre dans D1 (décision de MOH du 20/12/2026, qui lève celle du 18/11). Le texte est
 * extrait dans le navigateur (Readability) ; le Worker ne fait que chercher le HTML.
 *
 * Le Worker ne tente que la page elle-même. Si le site bloque les robots, c'est le navigateur qui
 * passe par Jina Reader (web/src/lib/lecture.ts) : Jina et Google répondent 429 aux adresses de
 * Cloudflare. Les liens Google News sont décodés par le collecteur (collector/src/liensGoogle.ts).
 * Les murs payants ne sont pas contournés.
 */

export interface PageLue {
  /** Adresse de l'article après redirections. */
  url: string;
  source: 'directe';
  html: string;
}

const NAVIGATEUR =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';
const TAILLE_MAX = 3_000_000;
/** En dessous, la page n'a sans doute pas d'article (page de blocage, de consentement). */
const TEXTE_MIN = 1_500;

async function chercher(url: string, init: RequestInit = {}, delaiMs = 10_000): Promise<Response> {
  return fetch(url, { redirect: 'follow', ...init, signal: AbortSignal.timeout(delaiMs) });
}

/** Décode le corps selon le jeu de caractères annoncé (en-tête, sinon balise meta), UTF-8 par défaut. */
export function decoder(octets: ArrayBuffer, typeContenu: string | null): string {
  const tete = new TextDecoder('latin1').decode(octets.slice(0, 4096));
  const jeu =
    /charset=["']?([\w-]+)/i.exec(typeContenu ?? '')?.[1] ??
    /<meta[^>]+charset=["']?([\w-]+)/i.exec(tete)?.[1] ??
    'utf-8';
  try {
    return new TextDecoder(jeu.toLowerCase()).decode(octets);
  } catch {
    return new TextDecoder('utf-8').decode(octets);
  }
}

/** Journal du Worker (wrangler tail, observabilité) : pourquoi une page n'a pas pu être lue. */
function trace<T>(valeur: T, message: string): T {
  console.log(`lecture : ${message}`);
  return valeur;
}

/** Longueur grossière du texte visible : de quoi repérer une page de blocage. */
function texteVisible(html: string): number {
  return html
    .replace(/<(script|style|noscript|svg)[\s\S]*?<\/\1>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ').length;
}

async function directe(url: string): Promise<PageLue | null> {
  try {
    const r = await chercher(url, {
      headers: {
        'user-agent': NAVIGATEUR,
        accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
        'accept-language': 'fr-FR,fr;q=0.9,en;q=0.8',
      },
    });
    if (!r.ok || !(r.headers.get('content-type') ?? 'text/html').includes('html')) return trace(null, `directe ${r.status} ${url}`);
    const octets = await r.arrayBuffer();
    if (octets.byteLength > TAILLE_MAX) return null;
    const html = decoder(octets, r.headers.get('content-type'));
    return texteVisible(html) >= TEXTE_MIN ? { url: r.url || url, source: 'directe', html } : trace(null, `directe trop courte ${url}`);
  } catch (e) {
    return trace(null, `directe ${String(e)} ${url}`);
  }
}

export async function lirePage(url: string): Promise<PageLue | null> {
  if (url.includes('news.google.com/')) return trace(null, 'lien Google News pas encore décodé');
  return directe(url);
}
